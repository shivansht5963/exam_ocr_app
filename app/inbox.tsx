import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Cpu, PenLine } from "lucide-react-native";
import { active, api, cache, useData } from "../src/api";
import {
  Page,
  Card,
  Row,
  H,
  Note,
  Item,
  State,
  Btn,
  Pick,
  go,
} from "../src/ui";
import { Selector } from "../src/roster";
export default function Inbox() {
  const { id } = useLocalSearchParams<{ id?: string }>(),
    path = "/exams/" + id;
  const [filter, F] = useState("All");
  const q = useData(id ? path + "/submissions" : "/inbox", (v) =>
    v.items?.some((x: any) => active(x.state)),
  );
  const roster = useData(id ? path + "/roster" : ""),
    worker = useData("/ai/status", (v) => v.queue_depth > 0);
  const launchConfigured =
    useData("/health").data?.flags?.kaggle_launch_configured;
  const status = worker.data || q.data?.ai_status;
  const [launch, setLaunch] = useState("");
  const phase = status?.launch_state;
  const waiting = ["requested", "queued", "connecting"].includes(phase);
  const title =
    phase === "requested"
      ? "Requesting a GPU"
      : phase === "queued"
        ? "Waiting for a Kaggle GPU"
        : phase === "connecting"
          ? "Kaggle is starting the worker"
          : phase === "processing"
            ? "Processing scripts"
            : status?.workers_online
              ? "Workers online · " + status.workers_online
              : "Worker offline";
  const rows = q.data?.items.filter(
    (s: any) =>
      filter === "All" ||
      s.state === filter ||
      (filter === "PROCESSING" && active(s.state)),
  );
  return (
    <Page
      title="Inbox"
      sub="Review incoming scripts and resolve flagged answers."
    >
      {status && (
        <Card>
          <Row>
            <Cpu size={21} />
            <H>{title}</H>
          </Row>
          <Note>
            {status.queue_by_status?.QUEUED ?? status.queue_depth} queued ·{" "}
            {(status.queue_by_status?.CLAIMED || 0) +
              (status.queue_by_status?.RUNNING || 0)}{" "}
            active · Cloud text AI{" "}
            {status.cloud_ai_enabled ? "on" : "off"}
          </Note>
          {status.queue_depth > 0 &&
            !status.workers_online &&
            launchConfigured === false && (
              <Note>
                Automatic processing is not configured. Ask the administrator to
                connect Kaggle or grade the script manually.
              </Note>
            )}
          {waiting && (
            <Note>
              {phase === "queued"
                ? "Kaggle has your request. Wait times vary with GPU availability."
                : "Your scripts are saved. You can leave this screen and return later."}
            </Note>
          )}
          {status.queue_depth > 0 &&
            !status.workers_online &&
            !waiting &&
            launchConfigured === true && (
              <>
                <Note>
                  {phase === "failed"
                    ? "The last launch failed. Check Kaggle access and GPU quota before retrying."
                    : "Start once for all queued scripts. New scripts can use the same GPU while it stays online."}
                </Note>
                <Btn
                  primary
                  icon={Cpu}
                  label="Start Processing"
                  on={async () => {
                    setLaunch("");
                    const result = await api("/ai/start", {});
                    setLaunch(result.message);
                    await worker.refetch();
                  }}
                />
                {launch && !phase ? <Note>{launch}</Note> : null}
              </>
            )}
        </Card>
      )}
      {!id && [404, 405].includes((q.error as any)?.status) ? (
        <>
          <Note>Choose a paper to open its inbox.</Note>
          <Selector path="/inbox" />
        </>
      ) : (
        <>
          <Pick
            value={filter}
            set={F}
            items={[
              "All",
              ["NEEDS_INPUT", "Needs input"],
              ["NEEDS_REVIEW", "Needs review"],
              ["PROCESSING", "Processing"],
              ["APPROVED", "Approved"],
            ]}
          />
          <State q={q} />
          {rows?.length === 0 && <Note>No matching submissions.</Note>}
          {rows?.map((s: any) => {
            const sid = s.submission_id || s.id,
              roll =
                s.roll_number ||
                roster.data?.find((r: any) => r.id === s.exam_roster_id)
                  ?.roll_number;
            const open = () => go("/review", { id: sid, exam: s.exam_id });
            return (
              <Card key={sid}>
                <Item
                  title={[
                    "Roll " + (roll || "—"),
                    s.student_display_name,
                    s.exam_title,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  sub={[
                    "Attempt " + s.attempt_number,
                    s.page_count != null ? s.page_count + " pages" : "",
                    s.unresolved_answer_count
                      ? s.unresolved_answer_count + " unresolved"
                      : "",
                    s.total_awarded_marks != null
                      ? s.total_awarded_marks + " marks"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  status={s.state}
                  on={open}
                />
                {active(s.state) && (
                  <Btn
                    label="Grade manually"
                    icon={PenLine}
                    on={async () => {
                      await api("/submissions/" + sid + "/manual", {
                        reason: "Teacher takeover",
                      });
                      cache.invalidateQueries();
                      open();
                    }}
                  />
                )}
              </Card>
            );
          })}
        </>
      )}
    </Page>
  );
}
