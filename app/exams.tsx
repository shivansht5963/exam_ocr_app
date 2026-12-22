import { useState } from "react";
import { Plus, BookOpen } from "lucide-react-native";
import {
  Page,
  Item,
  Card,
  Pick,
  State,
  Btn,
  useForm,
  go,
  H,
  Note,
  Row,
} from "../src/ui";
import { api, cache, useData, Schema } from "../src/api";
export default function Exams() {
  const exams = useData("/exams"),
    me = useData<Schema["MeResponse"]>("/me"),
    health = useData("/health");
  const [show, S] = useState(false),
    f = useForm({ capture_mode: "TEMPLATE_FIRST" });
  const pairs = me.data?.classes || [];
  const p = pairs[Number(f.v.pair || 0)];
  return (
    <Page title="Exams" sub="Prepare papers, review scripts and release marks.">
      <Row wrap>
        <Btn label="New exam" primary icon={Plus} on={() => S(!show)} />
        {health.data?.flags.question_banks && (
          <Btn label="Question banks" icon={BookOpen} on={() => go("/banks")} />
        )}
      </Row>
      {show && (
        <Card>
          <H>Exam details</H>
          {pairs.length ? (
            <Pick
              items={pairs.map((v, i) => [
                String(i),
                v.class_name + " · " + v.subject_name,
              ])}
              value={f.v.pair || "0"}
              set={(s) => f.put("pair", s)}
            />
          ) : (
            <Note>Your administrator needs to assign a class and subject.</Note>
          )}
          {f.field("title", "Exam title")}
          {f.field("exam_date", "Exam date", { placeholder: "YYYY-MM-DD" })}
          {f.field("total_marks", "Total marks", {
            keyboardType: "decimal-pad",
          })}
          <Pick
            items={[
              ["TEMPLATE_FIRST", "Printed boxes"],
              ["ORDINARY_PAPER", "Ordinary paper"],
            ]}
            value={f.v.capture_mode}
            set={(s) => f.put("capture_mode", s)}
          />
          <Btn
            label="Create draft"
            primary
            disabled={!p || !f.v.title || !(Number(f.v.total_marks) > 0)}
            on={async () => {
              const { title, exam_date, total_marks, capture_mode } = f.v;
              const e = await api("/exams", {
                title,
                exam_date: exam_date || null,
                total_marks,
                capture_mode,
                class_id: p.class_id,
                subject_id: p.subject_id,
              });
              S(false);
              cache.invalidateQueries();
              go("/exam", { id: e.id });
            }}
          />
        </Card>
      )}
      <State q={exams} empty="No exams yet. Create a paper to begin." />
      {exams.data?.items.map((e: any) => (
        <Item
          key={e.id}
          title={e.title}
          sub={[
            e.exam_date,
            e.total_marks + " marks",
            e.capture_mode === "ORDINARY_PAPER"
              ? "Ordinary paper"
              : "Printed boxes",
          ]
            .filter(Boolean)
            .join(" · ")}
          status={e.state}
          on={() => go("/exam", { id: e.id })}
        />
      ))}
    </Page>
  );
}
