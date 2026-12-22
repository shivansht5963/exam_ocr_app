import { useEffect, useState } from "react";
import { AppState } from "react-native";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import * as Doc from "expo-document-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as Picker from "expo-image-picker";
import { Camera, Paperclip } from "lucide-react-native";
import { absolute, web, api, active, useData, cache } from "./api";
import { keep } from "./storage";
import { Btn, Badge, Note } from "./ui";
export type Sheet = {
  uri: string;
  mime: string;
  size: number;
  hash: string;
  key: string;
  media?: string;
  put?: boolean;
  ready?: boolean;
  expires?: string;
  url?: string;
  headers?: Record<string, string>;
};
export async function prepare(
  uri: string,
  pdf = false,
  persist = false,
): Promise<Sheet> {
  if (!pdf) {
    const first = await manipulateAsync(uri, [], {
      compress: 1,
      format: SaveFormat.JPEG,
    });
    const longest = Math.max(first.width, first.height);
    const resize =
      first.width > first.height ? { width: 2400 } : { height: 2400 };
    uri = (
      await manipulateAsync(first.uri, longest > 2400 ? [{ resize }] : [], {
        compress: 0.88,
        format: SaveFormat.JPEG,
      })
    ).uri;
  }
  const bytes = web
    ? await (await fetch(uri)).arrayBuffer()
    : await new File(uri).arrayBuffer();
  if (bytes.byteLength > (pdf ? 25 : 10) * 1024 * 1024)
    throw Error("File too large. Choose a smaller file.");
  const hash = Array.from(
    new Uint8Array(
      await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  const key = Crypto.randomUUID();
  return {
    uri: persist ? await keep(uri, key + ".jpg") : uri,
    mime: pdf ? "application/pdf" : "image/jpeg",
    size: bytes.byteLength,
    hash,
    key,
  };
}
export async function upload(
  s: Sheet,
  purpose: string,
  progress: (v: number) => void,
  save: () => Promise<void> = async () => {},
  scope: { class_id?: string; exam_id?: string } = {},
) {
  if (s.ready) return s.media!;
  if (!s.put) {
    if (!s.url || Date.parse(s.expires!) <= Date.now() + 5000) {
      if (s.url) s.key = Crypto.randomUUID();
      const r = await api(
        "/uploads/presign",
        {
          purpose,
          mime_type: s.mime,
          size_bytes: s.size,
          class_id: scope.class_id,
        },
        "POST",
        undefined,
        s.key,
      );
      Object.assign(s, {
        media: r.media_id,
        url: r.upload_url,
        expires: r.expires_at,
        headers: r.headers,
      });
      await save();
    }
    const url = absolute(s.url!);
    if (web) {
      const blob = await (await fetch(s.uri)).blob();
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        Object.entries(s.headers!).forEach(([k, v]) =>
          xhr.setRequestHeader(k, v),
        );
        xhr.upload.onprogress = (e) => progress(e.loaded / s.size);
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300
            ? resolve()
            : reject(Error("Upload failed: " + xhr.status));
        xhr.onerror = () => reject(Error("Could not connect to storage"));
        xhr.send(blob);
      });
    } else {
      const task = FS.createUploadTask(
        url,
        s.uri,
        {
          httpMethod: "PUT",
          headers: s.headers,
          uploadType: FS.FileSystemUploadType.BINARY_CONTENT,
        },
        (e) => progress(e.totalBytesSent / s.size),
      );
      const r = await task.uploadAsync();
      if (!r || r.status < 200 || r.status >= 300)
        throw Error("Upload failed. Retry this page.");
    }
    s.put = true;
    delete s.url;
    await save();
  }
  let v = await api(
    "/uploads/" + s.media + "/confirm",
    scope,
    "POST",
    undefined,
    s.key + "-confirm",
  );
  for (let i = 0; active(v.lifecycle_state); i++) {
    if (i > 35)
      throw Error("Still verifying. Retry when the worker is online.");
    await new Promise((r) =>
      setTimeout(r, i < 12 ? 2500 : i < 24 ? 5000 : 12000),
    );
    if (AppState.currentState !== "active") continue;
    v = await api("/uploads/" + s.media);
  }
  if (v.lifecycle_state !== "READY")
    throw Error(v.rejection_code || "Upload rejected. Replace this file.");
  if (v.verified_sha256 && v.verified_sha256 !== s.hash)
    throw Error("File checksum mismatch");
  s.ready = true;
  await save();
  return s.media!;
}
export function Attach({
  purpose,
  on,
  pdf = false,
}: {
  purpose: string;
  on: (id: string) => void;
  pdf?: boolean;
}) {
  const [percent, P] = useState(""),
    [pending, S] = useState<Sheet>();
  const [busy, B] = useState(false);
  async function send(camera: boolean) {
    B(true);
    try {
      let s = pending;
      if (!s) {
        if (camera) {
          if (!(await Picker.requestCameraPermissionsAsync()).granted)
            throw Error("Allow camera access in Settings.");
          const r = await Picker.launchCameraAsync({ quality: 1 });
          if (r.canceled) return;
          s = await prepare(r.assets[0].uri);
        } else {
          const pick = await Doc.getDocumentAsync({
            type: pdf ? ["image/*", "application/pdf"] : "image/*",
          });
          if (pick.canceled) return;
          const asset = pick.assets[0];
          s = await prepare(
            asset.uri,
            asset.mimeType === "application/pdf" || /\.pdf$/i.test(asset.name),
          );
        }
        S(s);
      }
      on(
        await upload(s, purpose, (v) =>
          P(v >= 1 ? "Verifying…" : Math.round(v * 100) + "%"),
        ),
      );
      S(undefined);
    } finally {
      P("");
      B(false);
    }
  }
  return (
    <>
      <Btn
        label={
          percent ||
          (pending
            ? "Retry upload"
            : pdf
              ? "Attach PDF or image"
              : "Attach image")
        }
        icon={Paperclip}
        disabled={busy}
        on={() => send(false)}
      />
      {pending && !busy && (
        <Btn label="Discard attachment" on={() => S(undefined)} />
      )}
      {!pending && !web && (
        <Btn
          label="Take photo"
          icon={Camera}
          disabled={busy}
          on={() => send(true)}
        />
      )}
    </>
  );
}
export function Job({ id }: { id: string }) {
  const q = useData("/jobs/" + id, (v) => active(v.status));
  const status = q.data?.status;
  useEffect(() => {
    if (status && !active(status))
      cache.invalidateQueries({
        predicate: (q) => !String(q.queryKey[0]).startsWith("/jobs/"),
      });
  }, [status]);
  return (
    <>
      <Badge value={status || "QUEUED"} />
      <Note>{q.error?.message || q.data?.error_message}</Note>
    </>
  );
}
