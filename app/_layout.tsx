import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  View,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Linking,
  Pressable,
} from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  useFonts,
  Inter_400Regular,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import {
  Mail,
  LockKeyhole,
  School,
  ArrowRight,
  Server,
  ChevronDown,
  ChevronUp,
} from "lucide-react-native";
import { cache, session, restore, signedIn, api, login } from "../src/api";
import { Logo, T, Field, Row, Note, Btn, teal, paper, line } from "../src/ui";
function Login() {
  const [email, E] = useState(""),
    [password, P] = useState(""),
    [school, S] = useState(""),
    [open, O] = useState(false);
  const q = useQuery({
    queryKey: ["/health"],
    queryFn: () => api("/health"),
    retry: 3,
    retryDelay: (i) => [5000, 15000, 35000][i],
  });
  const online = q.data?.schema_ready;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 18,
            gap: 26,
          }}
        >
          <Logo />
          <View
            style={{
              width: "100%",
              maxWidth: 420,
              borderColor: line,
              borderWidth: 1,
              borderRadius: 20,
              backgroundColor: "white",
              padding: 26,
              gap: 20,
            }}
          >
            <View style={{ gap: 5, marginBottom: 5 }}>
              <T bold size={29}>
                Sign in
              </T>
              <Note>Use your school account to access your exams.</Note>
            </View>
            <Field
              label="Email address"
              icon={Mail}
              keyboardType="email-address"
              autoComplete="email"
              placeholder="teacher@school.edu"
              value={email}
              set={E}
            />
            <Field
              label="Password"
              icon={LockKeyhole}
              autoComplete="current-password"
              placeholder="Enter your password"
              secret
              value={password}
              set={P}
            />
            <Pressable onPress={() => O(!open)}>
              <Row>
                {open ? (
                  <ChevronUp color={teal} size={16} />
                ) : (
                  <ChevronDown color={teal} size={16} />
                )}
                <T color={teal} bold size={13}>
                  School identifier
                </T>
                <Note>Optional</Note>
              </Row>
            </Pressable>
            {open && (
              <Field label="School slug" icon={School} value={school} set={S} />
            )}
            <Btn
              label="Sign in"
              icon={ArrowRight}
              primary
              disabled={!email.trim() || !password}
              on={async () => {
                try {
                  await login({
                    email: email.trim(),
                    password,
                    school_slug: school.trim() || undefined,
                  });
                } catch (e: any) {
                  if (e.code === "AMBIGUOUS_SCHOOL") O(true);
                  throw e;
                }
              }}
            />
            {Platform.OS === "web" && (
              <Btn label="Download Android APK" on={() => Linking.openURL(
                "https://github.com/shivansht5963/exam_ocr_app/releases/latest/download/Folio.apk"
              )} />
            )}
          </View>
          <Pressable onPress={() => q.refetch()}>
            <Row>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: online ? "#408264" : "#B45309",
                }}
              />
              <Note>
                {online
                  ? "School server online"
                  : q.isFetching
                    ? "Connecting to school server…"
                    : "Server unavailable · Retry"}
              </Note>
            </Row>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export default function Root() {
  const [fonts] = useFonts({
    Regular: Inter_400Regular,
    Semi: Inter_600SemiBold,
  });
  const [ready, R] = useState(false),
    [auth, A] = useState(false);
  useEffect(() => {
    session.changed = () => A(signedIn());
    restore()
      .catch(() => {})
      .finally(() => R(true));
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: paper }}>
      <SafeAreaProvider
        initialMetrics={initialWindowMetrics}
        style={{ flex: 1, backgroundColor: paper }}
      >
        <StatusBar style="dark" />
        <QueryClientProvider client={cache}>
          {ready && fonts ? (
            auth ? (
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: "slide_from_right",
                  contentStyle: { backgroundColor: paper },
                }}
              >
                <Stack.Screen name="index" options={{ animation: "none" }} />
                <Stack.Screen name="exams" options={{ animation: "none" }} />
                <Stack.Screen name="capture" options={{ animation: "none" }} />
                <Stack.Screen name="inbox" options={{ animation: "none" }} />
                <Stack.Screen name="account" options={{ animation: "none" }} />
              </Stack>
            ) : (
              <Login />
            )
          ) : (
            <View
              style={{
                flex: 1,
                backgroundColor: paper,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ActivityIndicator color={teal} />
            </View>
          )}
        </QueryClientProvider>
      </SafeAreaProvider>
    </View>
  );
}
