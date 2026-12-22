import { useLocalSearchParams, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  View,
  AppState,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { getDocumentAsync } from "expo-document-picker";
import { randomUUID } from "expo-crypto";
import NetInfo from "@react-native-community/netinfo";
import {
  CloudUpload,
  Camera,
  ImagePlus,
  ArrowUp,
  Trash2,
  ScanLine,
} from "lucide-react-native";
import { api, cache, host, useData, web } from "../src/api";
import { read, write, remove, pendingKeys } from "../src/storage";
import { prepare, Sheet, upload } from "../src/media";
import { Attendance, Selector } from "../src/roster";
import {
  Page,
  Btn,
  Row,
  H,
  State,
  Note,
  Card,
  T,
  Item,
  Badge,
  Field,
  go,
} from "../src/ui";
type Draft = {
  id: string;
  pages: Sheet[];
  submission?: string;
  attached?: boolean;
  sending?: boolean;
  attempt: number;
};
function Studio({
  exam,
  row,
  owner,
  attempt,
}: {
  exam: any;
  row: any;
  owner: string;
  attempt: number;
}) {
  const [retake, replace] = useState<number>(),
    [zoom, Z] = useState("");
  const width = Math.min(540, useWindowDimensions().width - 126);
  const focused = useIsFocused();
  const key = [host, owner, exam.id, row.id].join(":");
  const [draft, D] = useState<Draft>(),
    [progress, P] = useState(""),
    [error, E] = useState(""),
    [camera, C] = useState(false);
  const ref = useRef<CameraView>(null),
    busy = useRef(false);
  const [permission, request] = useCameraPermissions();
  useEffect(() => {
    read(key)
      .then((v) => D(v || { id: randomUUID(), pages: [], attempt }))
      .catch((e) => E(e.message));
  }, [key]);
  async function save(d: Draft) {
    await write(key, d.pages.length ? d : null);
    D({ ...d });
  }
  async function add(uri: string) {
    const page = await prepare(uri, false, true);
    if (draft!.pages.some((s) => s.hash === page.hash)) {
      remove(page.uri);
      throw Error("This page is already in the draft.");
    }
    const pages = draft!.pages.slice();
    const old = retake == null ? null : pages[retake];
    pages[retake ?? pages.length] = page;
    await save({ ...draft!, pages });
    if (old) remove(old.uri);
    replace(undefined);
    C(false);
  }
  async function send(d: Draft) {
    if (busy.current) return;
    busy.current = true;
    E("");
    P("Connecting to school server…");
    try {
      const checkpoint = () => save(d);
      d.sending = true;
      await checkpoint();
      for (const delay of [0, 5000, 15000, 35000]) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        try {
          const health = await api("/health");
          if (!health.schema_ready) throw Error("School server starting");
          break;
        } catch (e) {
          if (delay === 35000 || !(await NetInfo.fetch()).isConnected) throw e;
        }
      }
      if (!d.submission) {
        const sub = await api(
          "/exams/" + exam.id + "/submissions",
          { exam_roster_id: row.id, attempt_number: d.attempt },
          "POST",
          undefined,
          d.id,
        );
        d.submission = sub.id;
        await checkpoint();
      }
      const path = "/submissions/" + d.submission;
      for (const [i, s] of d.pages.entries()) {
        await upload(
          s,
          "SUBMISSION_PAGE",
          (v) =>
            P(
              "Page " +
                (i + 1) +
                " of " +
                d.pages.length +
                " · " +
                Math.round(v * 100) +
                "%",
            ),
          checkpoint,
          { class_id: exam.class_id, exam_id: exam.id },
        );
      }
      if (!d.attached) {
        await api(
          path + "/pages",
          { media_ids: d.pages.map((s) => s.media) },
          "PUT",
          undefined,
          d.id + "-pages",
        );
        d.attached = true;
        await checkpoint();
      }
      await api(path + "/process", {}, "POST", undefined, d.id + "-process");
      await write(key, null);
      d.pages.forEach((s) => remove(s.uri));
      cache.invalidateQueries();
      router.replace({
        pathname: "/review",
        params: { id: d.submission!, exam: exam.id },
      });
    } catch (e: any) {
      E(e.message + " · Your draft is saved.");
    } finally {
      busy.current = false;
      P("");
    }
  }
  useEffect(() => {
    if (!draft?.sending || !focused) return;
    let offline = false;
    return NetInfo.addEventListener((state) => {
      if (!state.isConnected) offline = true;
      else if (offline && AppState.currentState === "active") {
        offline = false;
        send(draft);
      }
    });
  }, [draft, focused]);
  const template = exam.capture_mode === "TEMPLATE_FIRST";
  if (!draft) return <Note>{error || "Loading draft…"}</Note>;
  return (
    <Card>
      <H>
        Roll {row.roll_number} · Attempt {draft.attempt}
      </H>
      <Note>
        {template
          ? "Fit all four black squares inside the frame."
          : "Keep the page flat, well lit and free of glare."}
      </Note>
      {focused && camera && (
        <>
          <View
            style={{
              width: "100%",
              aspectRatio: 0.707,
              overflow: "hidden",
              borderRadius: 10,
            }}
          >
            <CameraView style={{ flex: 1 }} ref={ref} facing="back" />
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                inset: "5%",
                borderColor: "white",
                borderWidth: 1,
              }}
            >
              {template
                ? [0, 1, 2, 3].map((i) => (
                    <View
                      key={i}
                      style={{
                        position: "absolute",
                        left: i % 2 ? "100%" : 0,
                        top: i > 1 ? "100%" : 0,
                        width: 22,
                        height: 22,
                        margin: -11,
                        borderColor: "white",
                        borderWidth: 3,
                      }}
                    />
                  ))
                : [1, 2].map((i) => (
                    <View
                      key={i}
                      style={{
                        position: "absolute",
                        top: i === 1 ? "33%" : "66%",
                        width: "100%",
                        height: 1,
                        backgroundColor: "white",
                      }}
                    />
                  ))}
            </View>
          </View>
          <Btn
            primary
            label="Take photo"
            icon={Camera}
            on={async () => {
              const pic = await ref.current?.takePictureAsync({ quality: 1 });
              if (pic) await add(pic.uri);
            }}
          />
          <Btn
            label="Close camera"
            on={() => {
              replace(undefined);
              C(false);
            }}
          />
        </>
      )}
      <ScrollView horizontal contentContainerStyle={{ gap: 10 }}>
        {draft.pages.map((s, i) => (
          <View key={s.key} style={{ width }}>
            <Card key={s.key}>
              <Image
                source={{ uri: s.uri }}
                resizeMode="contain"
                style={{ height: zoom === s.key ? width * 1.5 : 180 }}
              />
              <Badge
                value={"Page " + (i + 1) + (s.ready ? " · READY" : " · LOCAL")}
              />
              <Btn
                label={zoom === s.key ? "Fit page" : "Inspect page"}
                on={() => Z(zoom === s.key ? "" : s.key)}
              />
              {!progress && !camera && !draft.attached && (
                <Row wrap>
                  {i > 0 && (
                    <Btn
                      label="Move earlier"
                      icon={ArrowUp}
                      on={() => {
                        const pages = draft.pages.slice();
                        pages.splice(i - 1, 0, ...pages.splice(i, 1));
                        return save({ ...draft, pages });
                      }}
                    />
                  )}
                  <Btn
                    label="Retake"
                    icon={Camera}
                    on={async () => {
                      if (permission?.granted || (await request()).granted) {
                        replace(i);
                        C(true);
                      } else throw Error("Allow camera access in Settings.");
                    }}
                  />
                  <Btn
                    label="Remove"
                    danger
                    icon={Trash2}
                    on={async () => {
                      await save({
                        ...draft,
                        pages: draft.pages.filter((p) => p !== s),
                      });
                      remove(s.uri);
                    }}
                  />
                </Row>
              )}
            </Card>
          </View>
        ))}
      </ScrollView>
      {!progress && !camera && !draft.attached && (
        <Row wrap>
          <Btn
            label="Camera"
            icon={Camera}
            on={async () => {
              if (permission?.granted || (await request()).granted) C(true);
              else throw Error("Allow camera access in Settings.");
            }}
          />
          <Btn
            label="Choose page"
            icon={ImagePlus}
            on={async () => {
              const r = await getDocumentAsync({ type: "image/*" });
              if (!r.canceled) await add(r.assets[0].uri);
            }}
          />
        </Row>
      )}
      {!!error && <T color="#B91C1C">{error}</T>}
      <Btn
        primary
        icon={CloudUpload}
        disabled={!draft.pages.length || !!progress}
        label={progress || (draft.sending ? "Resume upload" : "Submit pages")}
        on={() => send(draft)}
      />
    </Card>
  );
}
export default function Capture() {
  const { id, student } = useLocalSearchParams<{
    id?: string;
    student?: string;
  }>();
  const [keys, K] = useState<string[]>([]);
  const focused = useIsFocused();
  const path = "/exams/" + id,
    exam = useData(id ? path : ""),
    roster = useData(id ? path + "/roster" : ""),
    me = useData("/me"),
    subs = useData(id ? path + "/submissions" : "");
  const names = useData(
    exam.data ? "/classes/" + exam.data.class_id + "/students" : "",
  );
  const [search, S] = useState(""),
    [roll, R] = useState(student || "");
  const prefix = [host, me.data?.teacher.id, ""].join(":");
  useEffect(() => {
    if (focused && me.data) pendingKeys(prefix).then(K);
  }, [focused, me.data, roll, prefix]);
  const row = roster.data?.find((r: any) => r.id === roll);
  return (
    <Page
      title="Capture"
      sub={exam.data?.title || "Choose an exam to scan scripts."}
    >
      {!id ? (
        <>
          {!!keys.length && (
            <Card>
              <H>Offline outbox · {keys.length}</H>
              {keys.map((k) => {
                const [id, student] = k.slice(prefix.length).split(":");
                return <DraftItem key={k} id={id} student={student} />;
              })}
            </Card>
          )}
          <Selector path="/capture" />
        </>
      ) : (
        <>
          <State q={roster} />
          <State q={subs} />
          {row ? (
            <>
              <Btn label="Choose another student" on={() => R("")} />
              <Attendance row={row} />
              {exam.data &&
                me.data &&
                subs.data &&
                row.attendance_status === "PRESENT" && (
                  <Studio
                    key={row.id}
                    row={row}
                    exam={exam.data}
                    owner={me.data.teacher.id}
                    attempt={
                      1 +
                      Math.max(
                        0,
                        ...subs.data.items
                          .filter((s: any) => s.exam_roster_id === row.id)
                          .map((s: any) => s.attempt_number),
                      )
                    }
                  />
                )}
            </>
          ) : (
            <>
              <Field label="Roll number or name" value={search} set={S} />
              {roster.data?.map((r: any) => {
                const title =
                  r.roll_number +
                  "  " +
                  (r.display_name ||
                    names.data?.items.find(
                      (s: any) => s.student_id === r.student_id,
                    )?.display_name ||
                    "");
                return title.toLowerCase().includes(search.toLowerCase()) ? (
                  <Item
                    key={r.id}
                    title={title}
                    icon={ScanLine}
                    status={
                      keys.includes(prefix + id + ":" + r.id)
                        ? "LOCAL DRAFT"
                        : r.attendance_status
                    }
                    on={() => R(r.id)}
                  />
                ) : null;
              })}
            </>
          )}
        </>
      )}
    </Page>
  );
}

function DraftItem({ id, student }: { id: string; student: string }) {
  const exam = useData("/exams/" + id),
    roster = useData("/exams/" + id + "/roster");
  const roll = roster.data?.find((x: any) => x.id === student)?.roll_number;
  return (
    <Item
      title={exam.data?.title || "Saved draft"}
      sub={roll ? "Roll " + roll : "Reconnect to open"}
      icon={CloudUpload}
      on={() => go("/capture", { id, student })}
    />
  );
}
