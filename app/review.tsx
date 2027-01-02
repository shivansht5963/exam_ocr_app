import { relationHint } from "../src/diagram";
import { useState, useRef } from "react";
import {
  View,
  Image,
  ScrollView,
  Switch,
  useWindowDimensions,
  Text,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Plus,
  Minus,
  CheckCircle2,
  ZoomIn,
  SquareDashed,
  PenLine,
  ArrowUp,
} from "lucide-react-native";
import { absolute, active, api, cache, useData } from "../src/api";
import { box, cents } from "../src/core";
import {
  Page,
  State,
  Card,
  H,
  T,
  Row,
  Note,
  Grow,
  Badge,
  Pick,
  Btn,
  Field,
  useForm,
  go,
  teal,
} from "../src/ui";
import { Processing } from "../src/processing";
import { Job } from "../src/media";
function Scan({ pages, a, locked }: { pages: any[]; a: any; locked: boolean }) {
  const [page, P] = useState(a?.spans[0]?.page_id || pages[0]?.id),
    [raw, R] = useState(
      !!a?.visual_review?.length || a?.mapping_status === "AMBIGUOUS",
    ),
    [draw, D] = useState(false),
    [zoom, Z] = useState(false);
  const [spans, S] = useState<any[]>(a?.spans || []),
    [preview, B] = useState<any>(),
    [ratio, A] = useState(0.707),
    [width, W] = useState(260);
  const start = useRef([0, 0]);
  const screen = useWindowDimensions();
  const narrow = screen.width < 860;
  const [height, resize] = useState(Math.round(screen.height * 0.42));
  const grip = useRef([0, 0]);
  const frameHeight = narrow ? height : screen.height * 0.68;
  const p = pages.find((x) => x.id === page) || pages[0];
  if (!p) return <Note>No pages attached.</Note>;
  const uri = raw ? p.access_url : p.clean_access_url || p.access_url;
  const w = width * (zoom ? 2 : 1),
    h = w / ratio;
  async function save(blank = false) {
    await api(
      "/answers/" + a.id + "/spans",
      {
        mapping_status: blank ? "CONFIRMED_BLANK" : "MAPPED",
        spans: blank
          ? []
          : spans.map((s, i) => ({
              page_id: s.page_id,
              page_revision: s.page_revision,
              span_order: i + 1,
              norm_bbox: s.norm_bbox,
              is_confirmed: true,
            })),
      },
      "PATCH",
      a.etag,
    );
    await cache.invalidateQueries();
    D(false);
  }
  return (
    <Card>
      {a?.mapping_status === "AMBIGUOUS" && (
        <Note>
          Check for a continuation or a second attempt. Use Map answer to keep
          the correct parts in reading order, then save the mapping.
        </Note>
      )}
      {a?.spans?.length > 1 && (
        <Note>
          One answer ·{" "}
          {a.spans
            .map(
              (span: any) =>
                "Page " + pages.find((p) => p.id === span.page_id)?.page_number,
            )
            .join(" → ")}
        </Note>
      )}
      <Pick
        value={page}
        set={P}
        items={pages.map((x) => [x.id, "Page " + x.page_number])}
      />
      <Row wrap>
        <Btn label={zoom ? "Fit" : "Zoom"} icon={ZoomIn} on={() => Z(!zoom)} />
        {p.clean_access_url && (
          <Btn label={raw ? "Clean" : "Original"} on={() => R(!raw)} />
        )}
      </Row>
      <View onLayout={(e) => W(e.nativeEvent.layout.width)}>
        <ScrollView
          nestedScrollEnabled
          style={{ height: Math.min(frameHeight, h) }}
          keyboardShouldPersistTaps="handled"
        >
          <ScrollView horizontal scrollEnabled={!draw}>
            <View
              style={{ width: w, height: h, backgroundColor: "#F4F4F1" }}
              testID="scan-region"
              onResponderTerminationRequest={() => !draw}
              onStartShouldSetResponder={() => draw}
              onResponderGrant={(e) => {
                start.current = [
                  e.nativeEvent.locationX / w,
                  e.nativeEvent.locationY / h,
                ];
              }}
              onResponderMove={(e) =>
                B(
                  box(
                    start.current[0],
                    start.current[1],
                    e.nativeEvent.locationX / w,
                    e.nativeEvent.locationY / h,
                  ),
                )
              }
              onResponderRelease={() => {
                if (preview?.w > 0.005 && preview?.h > 0.005)
                  S([
                    ...spans,
                    {
                      page_id: p.id,
                      page_revision: p.page_revision,
                      norm_bbox: preview,
                    },
                  ]);
                B(null);
              }}
            >
              <View pointerEvents="none" style={{ flex: 1 }}>
                {uri && (
                  <Image
                    source={{ uri: absolute(uri) }}
                    onLoad={() =>
                      Image.getSize(absolute(uri), (w, h) => A(w / h))
                    }
                    style={{ width: w, height: h }}
                  />
                )}
                {[
                  ...spans,
                  ...(preview ? [{ page_id: p.id, norm_bbox: preview }] : []),
                ].map((s, i) => {
                  const b = s.norm_bbox;
                  return (
                    s.page_id === p.id && (
                      <View
                        key={i}
                        style={{
                          position: "absolute",
                          left: b.x * w,
                          top: b.y * h,
                          width: b.w * w,
                          height: b.h * h,
                          borderColor: teal,
                          borderWidth: 2,
                          backgroundColor: "#1F3A3D12",
                        }}
                      >
                        <Badge value={a.question_label + " · " + (i + 1)} />
                      </View>
                    )
                  );
                })}
              </View>
            </View>
          </ScrollView>
        </ScrollView>
        {narrow && (
          <View
            accessibilityLabel="Resize scan"
            accessibilityRole="adjustable"
            style={{ alignItems: "center", paddingVertical: 13 }}
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => {
              grip.current = [e.nativeEvent.pageY, height];
            }}
            onResponderMove={(e) =>
              resize(
                Math.min(
                  screen.height * 0.8,
                  Math.max(
                    150,
                    grip.current[1] + e.nativeEvent.pageY - grip.current[0],
                  ),
                ),
              )
            }
          >
            <View
              pointerEvents="none"
              style={{
                height: 5,
                width: 54,
                borderRadius: 3,
                backgroundColor: "#BCC9C8",
              }}
            />
          </View>
        )}
      </View>
      {a && !locked && (
        <>
          <Btn
            label={draw ? "Cancel mapping" : "Map answer"}
            icon={SquareDashed}
            on={() => {
              D(!draw);
              S(a.spans);
              Z(false);
            }}
          />
          {draw && (
            <>
              <Note>
                Drag across the answer on each page, in reading order.
              </Note>
              {spans.map((s, i) => (
                <Row key={i}>
                  <Grow>
                    <Note>
                      {i + 1} · Page{" "}
                      {pages.find((x) => x.id === s.page_id)?.page_number}
                    </Note>
                  </Grow>
                  {i > 0 && (
                    <Btn
                      icon={ArrowUp}
                      label="Up"
                      on={() => {
                        const n = spans.slice();
                        n.splice(i - 1, 0, ...n.splice(i, 1));
                        S(n);
                      }}
                    />
                  )}
                  <Btn
                    label="Remove"
                    on={() => S(spans.filter((x) => x !== s))}
                  />
                </Row>
              ))}
              <Btn
                label="Save mapping"
                primary
                disabled={!spans.length}
                on={() => save()}
              />
              <Btn label="Confirm blank" confirm on={() => save(true)} />
            </>
          )}
        </>
      )}
    </Card>
  );
}
function Mark({
  a,
  q,
  locked,
  next,
}: {
  a: any;
  q: any;
  locked: boolean;
  next: () => void;
}) {
  const path = "/answers/" + a.id,
    original = a.revisions.at(-1)?.transcript_text || "";
  const draft =
    a.drafts.find((d: any) => d.id === a.current_draft_id) || a.drafts.at(-1);
  const valid =
    draft &&
    draft.id === a.current_draft_id &&
    !draft.is_stale &&
    draft.validation_status === "VALID";
  const decision = a.decisions.find((d: any) => d.id === a.current_decision_id);
  const criteria = q.criteria || q.latest_answer_key?.criteria || [];
  const flags: string[] = a.visual_review || [];
  const diagram =
    flags.some((v) => v.includes(":diagram=")) ||
    /\b(?:diagram[s]?|sketch|draw|plot|illustrate|graph[s]?|flowchart)\b/i.test(
      [q.prompt_text, ...criteria.map((c: any) => c.description)].join(" "),
    );
  const manual =
    diagram || flags.length > 0 || a.mapping_status === "AMBIGUOUS";
  const [marks, M] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      criteria.map((c: any) => [
        c.id,
        cents(
          decision?.criterion_marks.find((m: any) => m.id === c.id)?.marks || 0,
        ),
      ]),
    ),
  );
  const [count, C] = useState(decision?.is_counted ?? true),
    [quote, Q] = useState(""),
    [job, J] = useState("");
  const f = useForm({ text: original }),
    dirty = f.v.text !== original;
  const override =
    valid && draft.criteria.some((m: any) => marks[m.id] !== cents(m.marks));
  const idx = quote ? original.indexOf(quote) : -1;
  return (
    <Card>
      <H>
        {a.question_label} · {q.prompt_text}
      </H>
      <Badge value={a.mapping_status} />
      {manual && <Badge value="Check original · Manual scoring" />}
      {flags.map((flag, i) => {
        const [, part, ...rest] = flag.split(":");
        const detail = rest.join(":");
        const pageId = a.spans[Number(part) - 1]?.page_id;
        return (
          <Note key={i}>
            {pageId ? "Part " + part + " · " : ""}
            {detail.startsWith("diagram=")
              ? "Possible diagram · " + detail.slice(8)
              : detail === "crossed"
                ? "Check the cancellation and any replacement against the scan."
                : "Verify the original writing before awarding marks."}
          </Note>
        );
      })}
      {diagram && (
        <Note>
          Check the required parts, labels, connections and arrow directions on
          the scan. Score only the criteria in the rubric.
        </Note>
      )}
      <Note>Reference answer</Note>
      <T>{q.latest_answer_key?.reference_text}</T>
      {f.field("text", "Transcript · Revision " + a.current_revision_num, {
        multiline: true,
        editable: !locked,
      })}
      {dirty && (
        <>
          {f.field("edit_reason", "Edit reason (optional)")}
          <Btn
            label="Save transcript"
            on={async () => {
              await api(
                path + "/text",
                { transcript_text: f.v.text, edit_reason: f.v.edit_reason },
                "PATCH",
                a.etag,
              );
              await cache.invalidateQueries();
            }}
          />
        </>
      )}
      {!locked && !manual && (
        <Btn
          label="Suggest marks (AI)"
          disabled={dirty}
          on={async () => {
            const r = await api(path + "/grade", {});
            if (r.job_id) J(r.job_id);
            else await cache.invalidateQueries();
          }}
        />
      )}
      {job && <Job id={job} />}
      {draft && (
        <>
          <Badge
            value={
              draft.is_stale
                ? "STALE DRAFT · Re-grade or score manually"
                : "AI DRAFT · " + draft.validation_status
            }
          />
          <Note>
            {[...draft.warnings, ...draft.rejection_reasons].join(" · ")}
          </Note>
          {valid && !locked && (
            <Btn
              label="Use suggested marks"
              on={() =>
                M(
                  Object.fromEntries(
                    draft.criteria.map((m: any) => [m.id, cents(m.marks)]),
                  ),
                )
              }
            />
          )}
          {draft.criteria.map((m: any) => (
            <View key={m.id} style={{ opacity: draft.is_stale ? 0.5 : 1 }}>
              <T>
                {m.id} · {m.marks}
              </T>
              {!!m.evidence && (
                <Text
                  onPress={() => Q(m.evidence)}
                  style={{ color: teal, fontSize: 15, paddingVertical: 8 }}
                >
                  “{m.evidence}”
                </Text>
              )}
            </View>
          ))}
          {quote && (
            <Text>
              {idx < 0 ? (
                "Unverified quote"
              ) : (
                <>
                  {original.slice(0, idx)}
                  <Text style={{ backgroundColor: "#FFE499" }}>{quote}</Text>
                  {original.slice(idx + quote.length)}
                </>
              )}
            </Text>
          )}
        </>
      )}
      <H>
        Rubric · {Object.values(marks).reduce((n, x) => n + x, 0) / 100} /{" "}
        {a.max_marks}
      </H>
      {criteria.map((c: any) => {
        const hint = relationHint(c.description, flags);
        const n = marks[c.id],
          max = cents(c.max_marks),
          step = cents(a.mark_step);
        const change = (value: number) => M({ ...marks, [c.id]: value });
        return (
          <Card key={c.id}>
            <T bold>{c.description}</T>
            {hint && <Note>{hint}</Note>}
            {locked ? (
              <T>
                {n / 100} / {max / 100}
              </T>
            ) : c.allowed_scores?.length ? (
              <Pick
                items={c.allowed_scores.map((s: any) => String(+s))}
                value={String(n / 100)}
                set={(s) => change(cents(s))}
              />
            ) : (
              <Row wrap>
                <Btn
                  icon={Minus}
                  label="Less"
                  disabled={n < step}
                  on={() => change(n - step)}
                />
                <T bold>
                  {n / 100} / {max / 100}
                </T>
                <Btn
                  icon={Plus}
                  label="More"
                  disabled={n + step > max}
                  on={() => change(n + step)}
                />
                <Btn label="Full marks" on={() => change(max)} />
              </Row>
            )}
          </Card>
        );
      })}
      {a.choice_group_id && (
        <Row>
          <Grow>
            <T>Count in final total</T>
          </Grow>
          <Switch disabled={locked} value={count} onValueChange={C} />
        </Row>
      )}
      {!locked && (
        <>
          {override && f.field("reason", "Override reason (required)")}
          <Btn
            primary
            disabled={dirty || !!(override && !f.v.reason?.trim())}
            label="Save & next question"
            on={async () => {
              await api(
                path + "/decision",
                {
                  criterion_marks: criteria.map((c: any) => ({
                    id: c.id,
                    marks: (marks[c.id] / 100).toFixed(2),
                  })),
                  is_counted: count,
                  override_reason: f.v.reason || null,
                  optional_draft_id: valid ? draft.id : null,
                },
                "PUT",
                a.etag,
              );
              await cache.invalidateQueries();
              next();
            }}
          />
        </>
      )}
    </Card>
  );
}
export default function Review() {
  const { id, exam } = useLocalSearchParams<{ id: string; exam: string }>(),
    path = "/submissions/" + id;
  const sub = useData(path, (v) => active(v.state)),
    e = useData("/exams/" + exam),
    s = sub.data;
  const [index, I] = useState("0"),
    f = useForm(),
    wide = useWindowDimensions().width >= 860;
  const a = s?.answers[+index],
    q = e.data?.questions.find((x: any) => x.id === a?.exam_question_id),
    locked = s?.state === "APPROVED";
  const counted = (x: any) =>
    x?.decisions.some(
      (d: any) => d.id === x.current_decision_id && d.is_counted,
    );
  const ready =
    s &&
    s.state === "NEEDS_REVIEW" &&
    e.data?.questions.every(
      (x: any) =>
        !x.is_required ||
        counted(s.answers.find((y: any) => y.exam_question_id === x.id)),
    ) &&
    e.data.choice_groups.every(
      (g: any) =>
        s.answers.filter((x: any) => x.choice_group_id === g.id && counted(x))
          .length === g.required_count,
    );
  return (
    <Page wide title="Review script" sub={e.data?.title}>
      <State q={sub} />
      <State q={e} />
      {s && (
        <>
          <Badge value={s.state} />
          {s.warnings?.map((v: string) => (
            <Note key={v}>{v}</Note>
          ))}
          {active(s.state) && <Processing examId={exam} />}
          {active(s.state) && (
            <Btn
              label="Grade manually"
              icon={PenLine}
              on={async () => {
                await api(path + "/manual", { reason: "Teacher takeover" });
                await cache.invalidateQueries();
              }}
            />
          )}
          <Pick
            items={s.answers.map((x: any, i: number) => [
              String(i),
              x.question_label + (x.current_decision_id ? " · Saved" : ""),
            ])}
            value={index}
            set={I}
          />
          <View style={{ flexDirection: wide ? "row" : "column", gap: 16 }}>
            <View style={wide ? { flex: 1 } : null}>
              <Scan
                key={a?.id + a?.etag}
                pages={s.pages}
                a={a}
                locked={locked || active(s.state)}
              />
            </View>
            {a && q && !active(s.state) && (
              <View style={wide ? { flex: 1 } : null}>
                <Mark
                  key={a.id + a.etag}
                  a={a}
                  q={q}
                  locked={locked}
                  next={() =>
                    I(String(Math.min(+index + 1, s.answers.length - 1)))
                  }
                />
              </View>
            )}
          </View>
          {locked ? (
            <Card>
              <H>Approved · {s.total_awarded_marks} marks</H>
              <Btn
                label="Results"
                primary
                on={() => go("/results", { id: exam })}
              />
              {f.field("reason", "Reason for reopening")}
              <Btn
                label="Reopen script"
                confirm
                disabled={!f.v.reason?.trim()}
                on={async () => {
                  const n = await api(path + "/reopen", f.v, "POST", s.etag);
                  cache.invalidateQueries();
                  router.replace({
                    pathname: "/review",
                    params: { id: n.id, exam },
                  });
                }}
              />
            </Card>
          ) : (
            <Btn
              icon={CheckCircle2}
              disabled={!ready}
              primary
              label="Approve script"
              on={async () => {
                await api(path + "/approve", {}, "POST", s.etag);
                await cache.invalidateQueries();
              }}
            />
          )}
        </>
      )}
    </Page>
  );
}
