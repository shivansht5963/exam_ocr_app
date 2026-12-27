import { AppState, Platform } from "react-native";
import {
  QueryClient,
  focusManager,
  onlineManager,
  useQuery,
} from "@tanstack/react-query";
import NetInfo from "@react-native-community/netinfo";
import { useIsFocused } from "expo-router";
import * as Secure from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { singleFlight } from "./core";
import type { components } from "./api.generated";
import { useEffect, useRef, useState } from "react";
export type Schema = components["schemas"];
export const web = Platform.OS === "web";
// Production web shares its origin with the API proxy. Native builds use
// the public Railway URL, with emulator defaults reserved for development.
const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
export const host = web
  ? __DEV__ && typeof window !== "undefined" && window.location.port !== "4173"
    ? configured ||
      `${window.location.protocol}//${window.location.hostname}:8000`
    : ""
  : configured ||
    (__DEV__
      ? Platform.OS === "android"
        ? "http://10.0.2.2:8000"
        : "http://127.0.0.1:8000"
      : "https://folio-api-production-7aed2c0c.up.railway.app");
export const absolute = (url: string) =>
  url.startsWith("/") ? host + url : url;
export const cache = new QueryClient({
  defaultOptions: { queries: { staleTime: 20000, retry: false } },
});
if (!web)
  onlineManager.setEventListener((set) =>
    NetInfo.addEventListener((s) => set(s.isConnected !== false)),
  );
const key = "folio.refresh." + host.replace(/[^a-z0-9]/gi, "_");
let access = "",
  refresh = "",
  generation = 0;
export const session = { changed: () => {} };
async function store(token?: Schema["TokenResponse"]) {
  refresh = token?.refresh_token || "";
  access = token?.access_token || "";
  if (web) sessionStorage.setItem(key, refresh);
  else if (refresh) await Secure.setItemAsync(key, refresh);
  else await Secure.deleteItemAsync(key);
  session.changed();
}
export async function logout() {
  const old = refresh;
  if (old) await api("/auth/logout", { refresh_token: old }).catch(() => {});
  generation++;
  cache.clear();
  await store();
}
const renew = singleFlight(async () => {
  const g = generation;
  try {
    const token = await api("/auth/refresh", { refresh_token: refresh });
    if (g !== generation) throw Error("Session changed");
    await store(token);
  } catch (e: any) {
    if (g === generation && e.status === 401) {
      cache.clear();
      await store();
    }
    throw e;
  }
});
export async function restore() {
  refresh =
    (web ? sessionStorage.getItem(key) : await Secure.getItemAsync(key)) || "";
  if (refresh) await renew();
}
export async function login(body: Schema["LoginRequest"]) {
  generation++;
  await store(await api("/auth/login", body));
}
export function signedIn() {
  return !!access;
}
export async function api<T = any>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  etag?: number,
  id: string = randomUUID(),
  binary = false,
): Promise<T> {
  if (!web && !__DEV__ && !host.startsWith("https://"))
    throw Error("This build needs the school’s HTTPS server address.");
  const gen = generation;
  for (let i = 0; ; i++) {
    const bearer = access;
    const headers: Record<string, string> = { "X-Request-Id": randomUUID() };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["Idempotency-Key"] = id;
    if (etag != null) headers["If-Match"] = '"' + etag + '"';
    if (bearer && (!path.startsWith("/auth/") || path === "/auth/logout"))
      headers.Authorization = "Bearer " + bearer;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 65000);
    const r = await fetch(host + "/v1" + path, {
      method,
      body: JSON.stringify(body),
      headers,
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
    if (gen !== generation) throw Error("Session changed");
    if (r.ok)
      return (
        binary
          ? await r.arrayBuffer()
          : r.status === 204
            ? null
            : await r.json()
      ) as T;
    const e = await r.json().catch(() => ({}));
    if (
      i === 0 &&
      bearer &&
      e.error_code === "TOKEN_EXPIRED" &&
      !path.startsWith("/auth/")
    ) {
      if (access === bearer) await renew();
      continue;
    }
    throw Object.assign(
      Error(
        r.status === 412
          ? "This record changed. Reload before editing."
          : e.message || "Server unavailable (" + r.status + ")",
      ),
      { status: r.status, code: e.error_code },
    );
  }
}
export async function download(path: string, name: string) {
  const bytes = await api<ArrayBuffer>(
    path,
    undefined,
    "GET",
    undefined,
    undefined,
    true,
  );
  if (web) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes]));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } else {
    const file = new File(Paths.cache, name);
    await file.write(new Uint8Array(bytes));
    await shareAsync(file.uri);
  }
}
export const active = (s: string) =>
  [
    "UPLOADED",
    "PROCESSING",
    "VERIFYING",
    "QUEUED",
    "CLAIMED",
    "RUNNING",
    "PENDING",
    "ANALYZING",
  ].includes(s);
export function useData<T = any>(path: string, watch?: (v: T) => boolean) {
  const focused = useIsFocused();
  const [front, set] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      set(s === "active");
      focusManager.setFocused(s === "active");
    });
    return () => sub.remove();
  }, []);
  const start = useRef(0);
  return useQuery<T>({
    queryKey: [path],
    enabled: !!path && focused,
    // On a phone, a queued batch may have finished while the app was backgrounded.
    refetchOnWindowFocus: watch ? "always" : true,
    staleTime: watch ? 0 : 20000,
    queryFn: async () => {
      let v = await api(path);
      while (v?.next_cursor) {
        const n = await api(
          path +
            (path.includes("?") ? "&" : "?") +
            "cursor=" +
            encodeURIComponent(v.next_cursor),
        );
        v = { ...n, items: v.items.concat(n.items) };
      }
      return v;
    },
    refetchInterval: (q) => {
      if (!front || !focused || !q.state.data || !watch?.(q.state.data)) {
        start.current = 0;
        return false;
      }
      start.current ||= Date.now();
      const elapsed = Date.now() - start.current;
      return elapsed < 30000 ? 2500 : elapsed < 90000 ? 5000 : 12000;
    },
  });
}
