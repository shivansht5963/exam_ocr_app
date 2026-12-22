import { useLocalSearchParams, router } from "expo-router";
import { useState } from "react";
import { Switch } from "react-native";
import { BookOpen } from "lucide-react-native";
import {
  Page,
  Card,
  Row,
  H,
  Item,
  T,
  Note,
  Btn,
  Pick,
  Badge,
  State,
  useForm,
  Field,
  Grow,
} from "../src/ui";
import { api, cache, useData } from "../src/api";
import { Attach, Job } from "../src/media";
function Bank({ id, exam }: { id: string; exam?: string }) {
  const path = "/question-banks/" + id,
    q = useData(path, (v) => v.status === "PROCESSING"),
    b = q.data;
  const [edits, E] = useState<Record<string, any>>({}),
    [selected, S] = useState<string[]>([]),
    [job, J] = useState(""),
    [cloud, C] = useState(false);
  return (
    <>
      <State q={q} />
      {b && (
        <>
          <Card>
            <H>{b.title}</H>
            <Badge value={b.status} />
            <T mono size={12}>
              {id}
            </T>
            {(b.status === "UPLOADED" || b.status === "FAILED") && (
              <>
                <Row>
                  <Grow>
                    <Note>Use cloud AI for analysis</Note>
                  </Grow>
                  <Switch value={cloud} onValueChange={C} />
                </Row>
                <Btn
                  primary
                  label="Analyze files"
                  on={async () => {
                    await api(path + "/analyze", { use_cloud_ai: cloud });
                    await q.refetch();
                  }}
                />
              </>
            )}
            {b.analysis_summary?.duplicate_warnings?.map(
              (v: any, i: number) => (
                <Note key={i}>
                  {typeof v === "string" ? v : JSON.stringify(v)}
                </Note>
              ),
            )}
          </Card>
          {job && <Job id={job} />}
          {b.questions.map((x: any) => {
            const k = x.question_id,
              v = x.question_version_id;
            return (
              <Card key={k}>
                <Row>
                  <Grow>
                    <H>{x.label}</H>
                  </Grow>
                  {exam && b.is_saved && (
                    <Switch
                      value={selected.includes(v)}
                      onValueChange={(yes) =>
                        S(
                          yes
                            ? [...selected, v]
                            : selected.filter((y) => y !== v),
                        )
                      }
                    />
                  )}
                </Row>
                {b.is_saved ? (
                  <>
                    <T>{x.prompt_text}</T>
                    <Note>
                      {[
                        x.topic,
                        x.difficulty,
                        x.bloom_level,
                        x.max_marks + " marks",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Note>
                  </>
                ) : (
                  [
                    "prompt_text",
                    "topic",
                    "difficulty",
                    "bloom_level",
                    "max_marks",
                    "mark_step",
                  ].map((field) => (
                    <Field
                      key={field}
                      label={field.replaceAll("_", " ")}
                      value={String(edits[k]?.[field] ?? x[field] ?? "")}
                      set={(s) =>
                        E({ ...edits, [k]: { ...edits[k], [field]: s } })
                      }
                    />
                  ))
                )}
                {x.latest_answer_key_id && (
                  <Badge
                    value={
                      x.latest_answer_key_approved
                        ? "APPROVED"
                        : "AI DRAFT · UNAPPROVED"
                    }
                  />
                )}
                <Btn
                  label="Generate AI key draft"
                  on={async () => {
                    const r = await api("/questions/" + k + "/generate-key", {
                      use_cloud_ai: true,
                    });
                    if (r.job_id) J(r.job_id);
                    else await cache.invalidateQueries();
                    await q.refetch();
                  }}
                />
              </Card>
            );
          })}
          {b.status === "REVIEW" && (
            <Btn
              primary
              label="Save question bank"
              on={async () => {
                await api(path + "/save", {
                  questions: b.questions.map((x: any) => ({
                    question_id: x.question_id,
                    ...edits[x.question_id],
                  })),
                });
                await cache.invalidateQueries();
              }}
            />
          )}
          {exam && b.is_saved && (
            <Btn
              primary
              disabled={!selected.length}
              label={"Import " + selected.length + " questions"}
              on={async () => {
                await api("/exams/" + exam + "/import-questions", {
                  question_version_ids: selected,
                });
                await cache.invalidateQueries();
                router.back();
              }}
            />
          )}
        </>
      )}
    </>
  );
}
export default function Banks() {
  const { exam, subject } = useLocalSearchParams<{
    exam?: string;
    subject?: string;
  }>();
  const enabled = useData("/health").data?.flags.question_banks;
  const list = useData(
    enabled
      ? "/question-banks" +
          (subject ? "?subject_id=" + subject + "&is_saved=true" : "")
      : "",
  );
  const subjects = useData(enabled ? "/subjects" : ""),
    [id, I] = useState(""),
    [files, F] = useState<string[]>([]),
    f = useForm();
  return (
    <Page title="Question banks">
      {enabled &&
        (id ? (
          <>
            <Btn label="All banks" on={() => I("")} />
            <Bank key={id} id={id} exam={exam} />
          </>
        ) : (
          <>
            {!exam && (
              <Card>
                <H>Create bank</H>
                {f.field("title", "Bank title")}
                <Pick
                  items={
                    subjects.data?.items.map((s: any) => [s.id, s.name]) || []
                  }
                  value={f.v.subject}
                  set={(v) => f.put("subject", v)}
                />
                <Attach
                  purpose="QUESTION_BANK_FILE"
                  pdf
                  on={(v) => F([...files, v])}
                />
                <Note>{files.length} files ready</Note>
                <Btn
                  label="Create bank"
                  primary
                  disabled={!files.length || !f.v.subject || !f.v.title}
                  on={async () => {
                    const b = await api("/question-banks", {
                      title: f.v.title,
                      subject_id: f.v.subject,
                      media_ids: files,
                    });
                    F([]);
                    I(b.id);
                    cache.invalidateQueries();
                  }}
                />
              </Card>
            )}
            {list.error ? (
              <Card>
                <Note>Bank list unavailable. Open a bank by ID.</Note>
                {f.field("id", "Bank ID")}
                <Btn label="Open" on={() => I(f.v.id)} />
              </Card>
            ) : (
              <State q={list} empty="No saved banks yet." />
            )}
            {list.data?.items.map((b: any) => (
              <Item
                key={b.id}
                title={b.title}
                icon={BookOpen}
                status={b.status}
                sub={b.question_count + " questions"}
                on={() => I(b.id)}
              />
            ))}
          </>
        ))}
    </Page>
  );
}
