import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Download } from "lucide-react-native";
import { api, cache, download, useData } from "../src/api";
import { Attendance } from "../src/roster";
import {
  Page,
  H,
  Btn,
  Row,
  State,
  T,
  Badge,
  Card,
  Pick,
  go,
  Note,
} from "../src/ui";
export default function Results() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    path = "/exams/" + id;
  const exam = useData(path),
    q = useData(path + "/roster"),
    subs = useData(path + "/submissions");
  const [rev, R] = useState("");
  const latest = useData(exam.data?.latest_release_id ? path + "/results" : "");
  const prior = useData(rev ? path + "/results?release_revision=" + rev : "");
  const release = rev ? prior.data : latest.data;
  const rows = (q.data || []).map((r: any) => {
    const s = subs.data?.items
      .filter((x: any) => x.exam_roster_id === r.id)
      .sort(
        (a: any, b: any) =>
          b.attempt_number - a.attempt_number || b.revision - a.revision,
      )[0];
    return {
      r,
      s,
      state:
        r.attendance_status === "PRESENT"
          ? s?.state === "APPROVED"
            ? "APPROVED"
            : "PENDING"
          : r.attendance_status,
    };
  });
  const count = (v: string) => rows.filter((x: any) => x.state === v).length;
  return (
    <Page title="Results" sub={exam.data?.title}>
      <State q={q} />
      <State q={subs} />
      <Row wrap>
        {["APPROVED", "ABSENT", "EXCLUDED", "PENDING"].map((k) => (
          <Badge key={k} value={count(k) + " " + k} />
        ))}
      </Row>
      {rows.map(({ r, s, state }: any) => (
        <Card key={r.id}>
          <Row>
            <H>Roll {r.roll_number}</H>
            <Badge value={state} />
          </Row>
          {s ? (
            <Btn
              label={s.state === "APPROVED" ? "View script" : "Review script"}
              on={() => go("/review", { id: s.id, exam: id })}
            />
          ) : (
            <>
              <Attendance row={r} />
              {state === "PENDING" && (
                <Btn label="Capture script" on={() => go("/capture", { id })} />
              )}
            </>
          )}
        </Card>
      ))}
      {exam.data?.state !== "CLOSED" && (
        <Btn
          label="Publish results"
          confirm
          primary
          disabled={!rows.length || !!count("PENDING") || !subs.data}
          on={async () => {
            await api(path + "/results/publish", {}, "POST", exam.data.etag);
            R("");
            await cache.invalidateQueries();
          }}
        />
      )}
      {latest.data && (
        <Pick
          items={Array.from(
            { length: latest.data.release_revision },
            (_, i) =>
              [String(i + 1), "Revision " + (i + 1)] as [string, string],
          )}
          value={rev || String(latest.data.release_revision)}
          set={R}
        />
      )}
      {latest.error && <State q={latest} />}
      {prior.error && <State q={prior} />}
      {release && (
        <Card>
          <H>Release {release.release_revision}</H>
          {release.items.map((i: any) => (
            <Card key={i.id}>
              <T bold>
                {i.roll_number} · {i.total_marks ?? i.attendance_status} /{" "}
                {i.max_marks}
              </T>
              {Object.entries(i.per_question_marks || {}).map(([k, v]) => (
                <Note key={k}>
                  {k} · {typeof v === "object" ? JSON.stringify(v) : String(v)}
                </Note>
              ))}
            </Card>
          ))}
          <Btn
            label="Export CSV"
            icon={Download}
            on={() =>
              download(
                path +
                  "/results.csv?release_revision=" +
                  release.release_revision,
                "results-" + release.release_revision + ".csv",
              )
            }
          />
        </Card>
      )}
    </Page>
  );
}
