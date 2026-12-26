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
    [search, filter] = useState(""),
    [job, J] = useState(""),
    [cloud, C] = useState(false);
  const matches = (b?.questions || []).filter((x: any) =>
    [x.label, x.prompt_text, x.topic, x.difficulty]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const selectedIds = (b?.questions || [])
    .map((x: any) => x.question_version_id)
    .filter((v: string) => selected.includes(v));
  const all =
    matches.length > 0 &&
    matches.every((x: any) => selected.includes(x.question_version_id));
  const importButton =
    exam && b?.is_saved ? (
      <Btn
        primary
        disabled={!selectedIds.length}
        label={"Import " + selectedIds.length + " questions"}
        on={async () => {
          await api("/exams/" + exam + "/import-questions", {
            question_version_ids: selectedIds,
          });
          await cache.invalidateQueries();
          router.back();
        }}
      />
    ) : null;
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
          {b.questions.length > 0 && (
            <Card>
              <H>{b.questions.length} questions</H>
              {b.is_saved && (
                <>
                  <Field
                    label="Search questions or topics"
                    value={search}
                    set={filter}
                  />
                  <Note>
                    {matches.length} shown
                    {exam ? " · " + selectedIds.length + " selected" : ""}
                  </Note>
                  {exam && matches.length > 0 && (
                    <Btn
                      label={
                        all
                          ? "Deselect shown"
                          : search.trim()
                            ? "Select shown"
                            : "Select all questions"
                      }
                      on={() => {
                        const ids = matches.map(
                          (x: any) => x.question_version_id,
                        );
                        S(
                          all
                            ? selected.filter((id) => !ids.includes(id))
                            : [...new Set<string>([...selected, ...ids])],
                        );
                      }}
                    />
                  )}
                  {importButton}
                </>
              )}
            </Card>
          )}
          {matches.map((x: any) => {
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
                      accessibilityLabel={"Select " + x.label}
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
                      label={x.label + " " + field.replaceAll("_", " ")}
                      multiline={field === "prompt_text"}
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
          {matches.length > 4 && importButton}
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
    [mode, setMode] = useState("Files"),
    [term, setTerm] = useState(""),
    f = useForm();
  const prompts = (f.v.prompts || "")
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);
  const typed = mode === "Type or paste";
  const duplicate = new Set(prompts).size !== prompts.length;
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
                <Pick
                  items={["Files", "Type or paste"]}
                  value={mode}
                  set={setMode}
                />
                {typed ? (
                  <>
                    {f.field("prompts", "Questions", {
                      multiline: true,
                      placeholder: "Enter one question per line",
                    })}
                    <Note>
                      {prompts.length} of 100 questions · Review and set marks
                      next. No AI required.
                    </Note>
                    {duplicate && (
                      <Note>Remove duplicate questions before continuing.</Note>
                    )}
                  </>
                ) : (
                  <>
                    <Attach
                      purpose="QUESTION_BANK_FILE"
                      pdf
                      on={(v) => F((old) => [...old, v])}
                    />
                    <Note>{files.length} files ready</Note>
                  </>
                )}
                <Btn
                  label="Create bank"
                  primary
                  disabled={
                    !f.v.subject ||
                    !f.v.title?.trim() ||
                    (typed
                      ? !prompts.length || duplicate || prompts.length > 100
                      : !files.length)
                  }
                  on={async () => {
                    const b = await api("/question-banks", {
                      title: f.v.title,
                      subject_id: f.v.subject,
                      ...(typed ? { prompts } : { media_ids: files }),
                    });
                    F([]);
                    f.update({});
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
            {!!list.data?.items.length && (
              <Field label="Search banks" value={term} set={setTerm} />
            )}
            {list.data?.items
              .filter((b: any) =>
                b.title.toLowerCase().includes(term.trim().toLowerCase()),
              )
              .map((b: any) => (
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
