import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Printer,
  ScanLine,
  Inbox,
  ChartColumn,
  Plus,
  BookOpen,
  CheckCircle2,
  Pencil,
  Trash2,
  Lock,
} from "lucide-react-native";
import { api, cache, download, useData } from "../src/api";
import {
  Page,
  Card,
  H,
  Row,
  Btn,
  State,
  Badge,
  Note,
  T,
  go,
  useForm,
  Pick,
  Field,
  Grow,
} from "../src/ui";
import { cents } from "../src/core";
import { Attach, Job } from "../src/media";
function QuestionForm({
  exam,
  q,
  close,
}: {
  exam: any;
  q?: any;
  close: () => void;
}) {
  const f = useForm({
    label: q?.label || "Q" + (exam.questions.length + 1),
    prompt_text: q?.prompt_text || "",
    max_marks: String(q?.max_marks || ""),
    subpart: q?.subpart || "",
  });
  const [policy, P] = useState("BEST_K");
  return (
    <Card>
      <H>{q ? "Edit question" : "New question"}</H>
      <Row>
        <Grow>{f.field("label", "Label")}</Grow>
        <Grow>{f.field("subpart", "Subpart")}</Grow>
      </Row>
      {f.field("prompt_text", "Question prompt", { multiline: true })}
      {f.field("max_marks", "Maximum marks", { keyboardType: "decimal-pad" })}
      {!q && (
        <>
          {f.field("choice_group_code", "Choice group code (optional)")}
          {!!f.v.choice_group_code && (
            <>
              {f.field("choice_group_title", "Group title")}
              {f.field("choice_group_required_count", "Required answers", {
                keyboardType: "number-pad",
              })}
              <Pick
                items={["BEST_K", "TEACHER_SELECT"]}
                value={policy}
                set={P}
              />
            </>
          )}
        </>
      )}
      <Btn
        label="Save question"
        primary
        disabled={
          !f.v.prompt_text ||
          !(cents(f.v.max_marks) > 0) ||
          cents(f.v.max_marks) % 50 !== 0
        }
        on={async () => {
          const {
            label,
            subpart,
            prompt_text,
            max_marks,
            choice_group_code,
            choice_group_title,
            choice_group_required_count,
          } = f.v;
          const body = {
            label,
            subpart: subpart || null,
            prompt_text,
            max_marks,
            mark_step: String(q?.mark_step || "0.50"),
          };
          if (q)
            await api(
              "/questions/" + q.source_question_id,
              { ...body, exam_id: exam.id },
              "PATCH",
            );
          else
            await api(
              "/exams/" + exam.id + "/questions",
              {
                ...body,
                ...(choice_group_code
                  ? {
                      choice_group_code,
                      choice_group_title,
                      choice_group_required_count: Number(
                        choice_group_required_count,
                      ),
                      choice_group_selection_policy: policy,
                    }
                  : {}),
              },
              "POST",
              exam.etag,
            );
          await cache.invalidateQueries();
          close();
        }}
      />
      <Btn label="Cancel" on={close} />
    </Card>
  );
}
function KeyForm({
  q,
  banks,
  close,
}: {
  q: any;
  banks: boolean;
  close: () => void;
}) {
  const k = q.latest_answer_key,
    path = "/questions/" + q.source_question_id;
  const [ref, R] = useState<string>(k?.reference_text || ""),
    [media, M] = useState<string>(k?.supporting_media_id || ""),
    [job, J] = useState("");
  const [rows, S] = useState<any[]>(
    k?.criteria?.map((c: any) => ({
      ...c,
      max_marks: String(c.max_marks),
      allowed_scores: c.allowed_scores?.join(", "),
      alternatives: c.alternatives?.join(", "),
    })) || [{ id: "C1", description: "", max_marks: String(q.max_marks) }],
  );
  const sum = rows.reduce((n, c) => n + cents(c.max_marks), 0);
  const valid =
    sum === cents(q.max_marks) &&
    rows.every(
      (c) =>
        c.id &&
        c.description &&
        cents(c.max_marks) > 0 &&
        cents(c.max_marks) % cents(q.mark_step) === 0,
    );
  const split = (s: string) =>
    s
      ? s
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
      : undefined;
  return (
    <Card>
      <H>Answer key · {q.label}</H>
      <Field label="Reference answer" value={ref} set={R} multiline />
      <Attach purpose="ANSWER_KEY_MEDIA" on={M} pdf />
      {!!media && <Btn label="Remove attachment" on={() => M("")} />}
      {rows.map((c, i) => (
        <Card key={i}>
          {[
            ["id", "Criterion ID"],
            ["description", "Description"],
            ["max_marks", "Marks"],
            ["allowed_scores", "Allowed scores (comma separated)"],
            ["alternatives", "Alternatives (comma separated)"],
          ].map(([key, label]) => (
            <Field
              key={key}
              label={label}
              value={c[key] || ""}
              set={(v) =>
                S(rows.map((x, j) => (j === i ? { ...x, [key]: v } : x)))
              }
            />
          ))}
          {rows.length > 1 && (
            <Btn
              label="Remove criterion"
              on={() => S(rows.filter((x) => x !== c))}
            />
          )}
        </Card>
      ))}
      <Btn
        label="Add criterion"
        icon={Plus}
        on={() => S([...rows, { id: "C" + (rows.length + 1) }])}
      />
      <T bold>
        Sum · {Number.isFinite(sum) ? sum / 100 : "—"} / {q.max_marks}
      </T>
      <Btn
        label="Save key"
        primary
        disabled={!valid || !ref}
        on={async () => {
          await api(
            path + "/answer-key",
            {
              reference_text: ref,
              source: media ? "TEACHER_UPLOAD" : "TEACHER_TYPED",
              supporting_media_id: media || null,
              criteria: rows.map((c) => ({
                ...c,
                allowed_scores: split(c.allowed_scores),
                alternatives: split(c.alternatives),
              })),
            },
            "PUT",
          );
          await cache.invalidateQueries();
          close();
        }}
      />
      {banks && (
        <Btn
          label="Generate AI key draft"
          on={async () => {
            const r = await api(path + "/generate-key", { use_cloud_ai: true });
            if (r.job_id) J(r.job_id);
            else {
              await cache.invalidateQueries();
              close();
            }
          }}
        />
      )}
      {job && <Job id={job} />}
      <Btn label="Close" on={close} />
    </Card>
  );
}
export default function Exam() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    path = "/exams/" + id,
    q = useData(path),
    e = q.data;
  const banks = useData("/health").data?.flags.question_banks;
  const [mode, S] = useState(""),
    close = () => S(""),
    f = useForm();
  return (
    <Page
      title={e?.title || "Exam"}
      sub={
        e &&
        e.total_marks +
          " marks  ·  Revision " +
          e.etag +
          "  ·  " +
          (e.exam_date || "Undated")
      }
    >
      <State q={q} />
      {e && (
        <>
          <Row wrap>
            <Badge value={e.state} />
            <Note>
              {e.capture_mode.replaceAll("_", " ")} · {e.roster_count} students
            </Note>
          </Row>
          {e.state === "DRAFT" ? (
            <>
              <Row wrap>
                <Btn
                  label="Add question"
                  icon={Plus}
                  primary
                  on={() => S("new")}
                />
                <Btn
                  icon={Pencil}
                  label="Edit exam"
                  on={() => {
                    f.update({
                      title: e.title,
                      total_marks: String(e.total_marks),
                      exam_date: e.exam_date || "",
                    });
                    S("edit");
                  }}
                />
                {banks && (
                  <Btn
                    icon={BookOpen}
                    label="Import from bank"
                    on={() => go("/banks", { exam: id, subject: e.subject_id })}
                  />
                )}
              </Row>
              {mode === "edit" && (
                <Card>
                  {f.field("title", "Title")}
                  {f.field("total_marks", "Total marks")}
                  {f.field("exam_date", "Exam date")}
                  <Btn
                    label="Save details"
                    on={async () => {
                      await api(
                        path,
                        { ...f.v, exam_date: f.v.exam_date || null },
                        "PATCH",
                        e.etag,
                      );
                      cache.invalidateQueries();
                      close();
                    }}
                  />
                </Card>
              )}
              {mode === "new" && <QuestionForm exam={e} close={close} />}
            </>
          ) : (
            <>
              <Row wrap>
                <Btn
                  label="Capture"
                  primary
                  icon={ScanLine}
                  on={() => go("/capture", { id })}
                />
                <Btn
                  label="Inbox"
                  icon={Inbox}
                  on={() => go("/inbox", { id })}
                />
                <Btn
                  label="Results"
                  icon={ChartColumn}
                  on={() => go("/results", { id })}
                />
              </Row>
              <Card>
                <H>Print centre</H>
                <Note>
                  Paper version{" "}
                  {e.current_version?.template_layout_json?.paper_version ||
                    e.current_version?.paper_revision}{" "}
                  · Keep all four corner markers visible.
                </Note>
                <Row wrap>
                  {["student", "teacher_key"].map((v) => (
                    <Btn
                      key={v}
                      label={
                        v === "student" ? "Student PDF" : "Confidential key"
                      }
                      icon={Printer}
                      on={() =>
                        download(
                          path + "/print?variant=" + v + "&format=pdf",
                          v + ".pdf",
                        )
                      }
                    />
                  ))}
                </Row>
              </Card>
            </>
          )}
          {e.choice_groups.map((g: any) => (
            <Note key={g.id}>
              {g.group_code} · Attempt {g.required_count} of {g.total_options} ·{" "}
              {g.selection_policy}
            </Note>
          ))}
          {e.questions.map((x: any) => {
            const k = x.latest_answer_key;
            return (
              <Card key={x.id}>
                <Row>
                  <Grow>
                    <H>
                      {x.label} {x.subpart} {x.choice_group_code}
                    </H>
                  </Grow>
                  <T bold>{x.max_marks} marks</T>
                </Row>
                <T>{x.prompt_text}</T>
                <Badge
                  value={
                    k?.is_approved || x.pinned_answer_key_id
                      ? "APPROVED"
                      : !k
                        ? "MISSING KEY"
                        : k.source === "AI_DRAFT"
                          ? "AI DRAFT · UNAPPROVED"
                          : "UNAPPROVED"
                  }
                />
                {k && (
                  <>
                    <T>{k.reference_text}</T>
                    {k.criteria.map((c: any) => (
                      <Note key={c.id}>
                        {c.description} · {c.max_marks}
                      </Note>
                    ))}
                  </>
                )}
                {e.state === "DRAFT" && (
                  <>
                    <Row wrap>
                      <Btn label="Answer key" on={() => S(x.id)} />
                      <Btn
                        label="Edit"
                        icon={Pencil}
                        on={() => S("q" + x.id)}
                      />
                      <Btn
                        label="Delete"
                        confirm
                        danger
                        icon={Trash2}
                        on={async () => {
                          await api(
                            path + "/questions/" + x.id,
                            undefined,
                            "DELETE",
                            e.etag,
                          );
                          cache.invalidateQueries();
                        }}
                      />
                    </Row>
                    {mode === x.id && (
                      <KeyForm q={x} banks={banks} close={close} />
                    )}
                    {mode === "q" + x.id && (
                      <QuestionForm q={x} exam={e} close={close} />
                    )}
                    {k && !k.is_approved && (
                      <Btn
                        label="Approve key"
                        primary
                        icon={CheckCircle2}
                        on={async () => {
                          await api("/answer-keys/" + k.id + "/approve", {});
                          await cache.invalidateQueries();
                        }}
                      />
                    )}
                  </>
                )}
              </Card>
            );
          })}
          {e.state === "DRAFT" && (
            <>
              <Note>
                Publishing freezes the paper, approved keys and current class
                roster.
              </Note>
              <Btn
                primary
                icon={Lock}
                confirm
                label="Publish exam"
                disabled={
                  !e.questions.length ||
                  e.questions.some(
                    (x: any) => !x.latest_answer_key?.is_approved,
                  )
                }
                on={async () => {
                  await api(path + "/publish", {}, "POST", e.etag);
                  await cache.invalidateQueries();
                }}
              />
            </>
          )}
        </>
      )}
    </Page>
  );
}
