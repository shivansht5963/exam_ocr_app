import React, { ReactNode, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import {
  ArrowLeft,
  ChevronRight,
  Users,
  FileText,
  ScanLine,
  Inbox,
  UserRound,
  Layers,
  Eye,
  EyeOff,
  TriangleAlert,
  CheckCircle2,
  LucideIcon,
  RefreshCw,
} from "lucide-react-native";
import { cache } from "./api";
export const teal = "#1F3A3D",
  tint = "#EDF3F3",
  line = "#E4E4DF",
  paper = "#FAFAF8",
  muted = "#63636B",
  ink = "#18181B";
type Kids = { children?: ReactNode };
export function T({
  children,
  size = 14,
  color = ink,
  bold = false,
  mono = false,
  center = false,
}: Kids & {
  size?: number;
  color?: string;
  bold?: boolean;
  mono?: boolean;
  center?: boolean;
}) {
  return (
    <Text
      selectable
      style={{
        fontFamily: mono
          ? Platform.OS === "ios"
            ? "Menlo"
            : "monospace"
          : bold
            ? "Semi"
            : "Regular",
        fontSize: size,
        lineHeight: Math.ceil(size * 1.4),
        letterSpacing: size >= 24 ? -1 : 0,
        color,
        fontVariant: ["tabular-nums"],
        textAlign: center ? "center" : "left",
      }}
    >
      {children}
    </Text>
  );
}
export function Note({ children }: Kids) {
  return (
    <T size={13} color={muted}>
      {children}
    </T>
  );
}
export function H({ children }: Kids) {
  return (
    <T bold size={18}>
      {children}
    </T>
  );
}
export function Row({ children, wrap = false }: Kids & { wrap?: boolean }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: wrap ? "wrap" : "nowrap",
        alignItems: "center",
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}
export function Grow({ children }: Kids) {
  return <View style={{ flex: 1, gap: 4, minWidth: 0 }}>{children}</View>;
}
export function Card({ children }: Kids) {
  return (
    <View
      style={{
        padding: 18,
        gap: 14,
        backgroundColor: "white",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: line,
      }}
    >
      {children}
    </View>
  );
}
export function Badge({ value }: { value: string }) {
  const ok =
    /READY|APPROVED|ACTIVE|PUBLISHED|SUCCEEDED|VALID|ENROL|PRESENT|SAVED/.test(
      value,
    );
  const bad = /FAILED|REJECT|ERROR|MISSING/.test(value);
  const warn = /STALE|INPUT|UNAPPROVED|WARNING|AMBIGUOUS/.test(value);
  const color = bad ? "#B91C1C" : warn ? "#B45309" : ok ? "#2D5A47" : teal;
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingVertical: 5,
        paddingHorizontal: 9,
        borderRadius: 8,
        backgroundColor: bad
          ? "#fef2f2"
          : warn
            ? "#fffbeb"
            : ok
              ? "#ECFDF5"
              : tint,
      }}
    >
      <T bold size={11} color={color}>
        {value.replaceAll("_", " ")}
      </T>
    </View>
  );
}
export function Btn({
  label,
  icon: Icon,
  on,
  primary = false,
  danger = false,
  disabled = false,
  confirm = false,
}: {
  label: string;
  icon?: LucideIcon;
  on: () => any;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  confirm?: boolean;
}) {
  const [busy, set] = useState(false),
    [err, error] = useState(""),
    [ask, prompt] = useState(false);
  const color = primary ? "white" : danger ? "#B91C1C" : teal;
  async function press() {
    if (confirm && !ask) {
      prompt(true);
      return;
    }
    prompt(false);
    set(true);
    error("");
    try {
      await on();
    } catch (e: any) {
      error(e.message || String(e));
    } finally {
      set(false);
    }
  }
  return (
    <View style={{ gap: 5, maxWidth: "100%" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={busy || disabled}
        onPress={press}
        style={({ pressed }) => ({
          minHeight: 46,
          paddingHorizontal: 15,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 8,
          borderRadius: 11,
          borderColor: primary ? teal : line,
          borderWidth: 1,
          backgroundColor: primary ? teal : "white",
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        })}
      >
        {busy ? (
          <ActivityIndicator color={color} />
        ) : Icon ? (
          <Icon color={color} size={18} />
        ) : null}
        <T bold color={color}>
          {ask ? "Confirm · " : ""}
          {label}
        </T>
      </Pressable>
      {ask && (
        <Pressable onPress={() => prompt(false)}>
          <T center>Cancel</T>
        </Pressable>
      )}
      {!!err && (
        <Row>
          <TriangleAlert size={17} color="#B91C1C" />
          <Grow>
            <T color="#B91C1C">{err}</T>
          </Grow>
        </Row>
      )}
    </View>
  );
}
export function Field({
  label,
  value,
  set,
  secret = false,
  icon: Icon,
  ...props
}: TextInputProps & {
  label: string;
  set: (v: string) => void;
  secret?: boolean;
  icon?: LucideIcon;
}) {
  const [show, toggle] = useState(false),
    [focus, focusOn] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <T size={13} bold>
        {label}
      </T>
      <View
        style={{
          backgroundColor: "white",
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 13,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: focus ? ink : "#DADBD6",
          gap: 10,
        }}
      >
        {Icon && <Icon size={18} color={muted} />}
        <TextInput
          accessibilityLabel={label}
          onFocus={() => focusOn(true)}
          onBlur={() => focusOn(false)}
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 15,
            fontFamily: "Regular",
            paddingVertical: 13,
            minHeight: 47,
            ...(props.multiline
              ? { minHeight: 94, textAlignVertical: "top" }
              : {}),
            color: ink,
            outlineWidth: 0,
          }}
          autoCapitalize="none"
          placeholderTextColor="#90938E"
          value={value}
          secureTextEntry={secret && !show}
          onChangeText={set}
          {...props}
        />
        {secret && (
          <Pressable
            hitSlop={10}
            accessibilityLabel="Toggle password visibility"
            onPress={() => toggle(!show)}
          >
            {show ? (
              <EyeOff size={19} color={muted} />
            ) : (
              <Eye size={19} color={muted} />
            )}
          </Pressable>
        )}
      </View>
    </View>
  );
}
export function Pick({
  items,
  value,
  set,
}: {
  items: (string | [string, string])[];
  value: string;
  set: (v: string) => void;
}) {
  return (
    <Row wrap>
      {items.map((i) => {
        const [v, l] = typeof i === "string" ? [i, i.replaceAll("_", " ")] : i;
        return (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityState={{ selected: value === v }}
            onPress={() => set(v)}
            style={{
              paddingVertical: 11,
              paddingHorizontal: 13,
              borderRadius: 10,
              backgroundColor: value === v ? teal : tint,
            }}
          >
            <T size={13} bold color={value === v ? "white" : teal}>
              {l}
            </T>
          </Pressable>
        );
      })}
    </Row>
  );
}
export function Item({
  title,
  sub,
  on,
  icon: Icon = FileText,
  status,
}: {
  title: string;
  sub?: string;
  on: () => void;
  icon?: LucideIcon;
  status?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        backgroundColor: pressed ? tint : "white",
        borderColor: line,
        borderWidth: 1,
        padding: 15,
        borderRadius: 14,
      })}
    >
      <Row>
        <View style={{ backgroundColor: tint, padding: 12, borderRadius: 12 }}>
          <Icon color={teal} size={22} strokeWidth={1.75} />
        </View>
        <Grow>
          <T bold size={16}>
            {title}
          </T>
          {!!sub && <Note>{sub}</Note>}
          {status && <Badge value={status} />}
        </Grow>
        <ChevronRight size={19} color={muted} />
      </Row>
    </Pressable>
  );
}
export function State({ q, empty }: { q: any; empty?: string }) {
  if (q.error)
    return (
      <Card>
        <Note>{q.error.message}</Note>
        <Btn label="Retry" icon={RefreshCw} on={() => q.refetch()} />
      </Card>
    );
  if (q.isPending) return <ActivityIndicator color={teal} />;
  return empty && !q.data?.items?.length ? (
    <Card>
      <Note>{empty}</Note>
    </Card>
  ) : null;
}
export function Logo() {
  return (
    <Row>
      <View style={{ backgroundColor: teal, padding: 8, borderRadius: 11 }}>
        <Layers size={23} color="white" strokeWidth={1.8} />
      </View>
      <T size={24} bold color={teal}>
        Folio
      </T>
    </Row>
  );
}
const tabs: [string, string, LucideIcon][] = [
  ["/", "Classes", Users],
  ["/exams", "Exams", FileText],
  ["/capture", "Capture", ScanLine],
  ["/inbox", "Inbox", Inbox],
  ["/account", "Account", UserRound],
];
export function go(path: string, params: Record<string, string> = {}) {
  router.push({ pathname: path, params });
}
export function Page({
  title,
  sub,
  children,
  wide = false,
}: Kids & { title: string; sub?: string; wide?: boolean }) {
  const path = usePathname(),
    root = tabs.some(([p]) => path === p);
  const [busy, set] = useState(false);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={busy}
              onRefresh={async () => {
                set(true);
                await cache.invalidateQueries();
                set(false);
              }}
            />
          }
          contentContainerStyle={{
            width: "100%",
            maxWidth: wide ? 1140 : 760,
            alignSelf: "center",
            padding: 20,
            gap: 15,
            paddingBottom: 80,
          }}
        >
          <Row>
            <Grow>
              {root ? (
                <Logo />
              ) : (
                <Pressable
                  accessibilityLabel="Back"
                  onPress={() =>
                    router.canGoBack() ? router.back() : router.replace("/")
                  }
                >
                  <Row>
                    <ArrowLeft color={teal} size={20} />
                    <T bold color={teal}>
                      Back
                    </T>
                  </Row>
                </Pressable>
              )}
            </Grow>
            <Pressable
              accessibilityLabel="Reload"
              onPress={() => cache.invalidateQueries()}
              style={{ padding: 10 }}
            >
              <RefreshCw color={muted} size={18} />
            </Pressable>
          </Row>
          <View style={{ gap: 4, paddingVertical: 6 }}>
            <T bold size={30}>
              {title}
            </T>
            {sub && <Note>{sub}</Note>}
          </View>
          {children}
        </ScrollView>
        <View
          style={{
            backgroundColor: "white",
            borderTopWidth: 1,
            borderColor: line,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignSelf: "center",
              width: "100%",
              maxWidth: 680,
              paddingVertical: 8,
            }}
          >
            {tabs.map(([p, l, Icon]) => (
              <Pressable
                key={p}
                accessibilityRole="tab"
                onPress={() => router.navigate(p)}
                style={{ flex: 1, alignItems: "center", gap: 3 }}
              >
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 5,
                    borderRadius: 12,
                    backgroundColor: path === p ? tint : "white",
                  }}
                >
                  <Icon
                    color={path === p ? teal : muted}
                    size={21}
                    strokeWidth={path === p ? 2.25 : 1.7}
                  />
                </View>
                <T bold size={11} color={path === p ? teal : muted}>
                  {l}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function useForm(initial: Record<string, string> = {}) {
  const [v, update] = useState(initial);
  function put(k: string, x: string) {
    update((old) => ({ ...old, [k]: x }));
  }
  function field(k: string, label: string, props: TextInputProps = {}) {
    return (
      <Field
        key={k}
        label={label}
        value={v[k] || ""}
        set={(s) => put(k, s)}
        {...props}
      />
    );
  }
  return { v, field, put, update };
}
