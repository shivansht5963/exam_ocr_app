import { useState } from "react";
import { Image, Linking, View, Pressable } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Printer, PenTool } from "lucide-react-native";
import { api, cache, useData, absolute, download } from "../src/api";
import {
  Page,
  T,
  Card,
  H,
  Btn,
  State,
  Pick,
  Row,
  Note,
  Badge,
  Field,
  useForm,
  teal,
  tint,
  line,
} from "../src/ui";
import { Job, Attach } from "../src/media";
function Photo({ media, url }: { media: string; url?: string }) {
  const q = useData(media && !url ? "/media/" + media + "/access" : "");
  const uri = url || q.data?.access_url;
  return uri ? (
    <Image
      source={{ uri: absolute(uri) }}
      resizeMode="contain"
      style={{ height: 200 }}
    />
  ) : q.error ? (
    <State q={q} />
  ) : null;
}
function Writing({ sample }: { sample: any }) {
  const [s, S] = useState(sample),
    [text, V] = useState<string>(s.verified_text || s.ocr_text || "");
  return (
    <Card>
      <H>{s.prompt_text}</H>
      <Photo media={s.source_media_id} url={s.access_url} />
      {s.job_id && !s.is_verified && <Job id={s.job_id} />}
      <Note>OCR · {s.ocr_text || "Waiting for transcription"}</Note>
      <Field label="Verified transcript" multiline value={text} set={V} />
      {s.is_verified && (
        <>
          <Note>
            {s.word_count} words · {s.line_count} lines · CER{" "}
            {s.cer == null ? "—" : (s.cer * 100).toFixed(1) + "%"}
          </Note>
          {s.confusion_pairs?.map((p: any, i: number) => (
            <Note key={i}>
              {p.ocr} → {p.actual} · {p.count}
            </Note>
          ))}
        </>
      )}
      <Btn
        label="Verify transcript"
        disabled={!text}
        on={async () => {
          S(
            await api(
              "/writing-samples/" + s.id,
              { verified_text: text },
              "PATCH",
            ),
          );
          cache.invalidateQueries();
        }}
      />
    </Card>
  );
}
function Glyph({ s }: { s: any }) {
  const f = useForm({ label: s.char_label });
  async function save(accept: boolean) {
    await api(
      "/samples/" + s.id,
      {
        is_accepted: accept,
        char_label: f.v.label,
        rejection_reason: accept ? null : f.v.reason,
      },
      "PATCH",
    );
    await cache.invalidateQueries();
  }
  return (
    <Card>
      <Photo media={s.crop_media_id} />
      <Note>{s.flags?.join(" · ") || "No quality flags"}</Note>
      {f.field("label", "Character", { maxLength: 1 })}
      {f.field("reason", "Reason if rejecting")}
      <Row>
        <Btn label="Accept" primary on={() => save(true)} />
        <Btn
          danger
          disabled={!f.v.reason}
          label="Reject"
          on={() => save(false)}
        />
      </Row>
    </Card>
  );
}
function Profile({ path }: { path: string }) {
  const profile = useData(path + "/profile"),
    p = profile.data,
    f = useForm();
  const [mode, M] = useState("Coverage"),
    [sheet, S] = useState(""),
    [selected, G] = useState(""),
    [job, J] = useState(""),
    [created, C] = useState<any>();
  const samples = useData(
      sheet ? path + "/samples?capture_sheet_id=" + sheet : "",
    ),
    glyph = samples.data?.find((s: any) => s.id === selected);
  const writing = useData(mode === "Writing" ? path + "/writing-samples" : "");
  return (
    <>
      <H>Handwriting profile</H>
      <Pick items={["Coverage", "Grid", "Writing"]} value={mode} set={M} />
      <State q={profile} />
      {mode === "Coverage" && p && (
        <Card>
          <H>{p.label_coverage.covered_unique_labels || 0} / 62 characters</H>
          <View style={{ backgroundColor: tint, height: 8, borderRadius: 4 }}>
            <View
              style={{
                height: 8,
                backgroundColor: teal,
                borderRadius: 4,
                width: (100 * (p.label_coverage.coverage_ratio || 0) +
                  "%") as any,
              }}
            />
          </View>
          <Note>
            {p.accepted_character_count} accepted · {p.character_sample_count}{" "}
            samples · Mean CER{" "}
            {p.mean_ocr_cer == null
              ? "—"
              : (p.mean_ocr_cer * 100).toFixed(1) + "%"}
          </Note>
          <T>
            {p.writing_style_summary ||
              "Add a calibration sheet to measure writing style."}
          </T>
          {p.common_confusions.map((x: any, i: number) => (
            <Note key={i}>
              {x.ocr} → {x.actual} · {x.count}
            </Note>
          ))}
        </Card>
      )}
      {mode === "Grid" && (
        <>
          <Card>
            <H>Calibration · 186 boxes</H>
            <Btn
              label="Print blank grid"
              icon={Printer}
              on={() => download(path + "/grid-template", "grid.pdf")}
            />
            {f.field("code", "Printed sheet code", { placeholder: "CS-…" })}
            <Attach purpose="CAPTURE_SHEET" on={(v) => f.put("grid", v)} />
            {!!f.v.grid && <Badge value="READY" />}
            <Btn
              primary
              label="Submit grid"
              disabled={!f.v.grid || !f.v.code}
              on={async () => {
                const r = await api(path + "/capture-sheets", {
                  sheet_code: f.v.code,
                  media_id: f.v.grid,
                });
                S(r.id);
                J(r.job_id);
                cache.invalidateQueries();
              }}
            />
            {job && <Job id={job} />}
            <Pick
              items={
                p?.capture_sheets.map((s: any) => [
                  s.id,
                  s.sheet_code + " · " + s.status,
                ]) || []
              }
              value={sheet}
              set={S}
            />
          </Card>
          {!!sheet && (
            <>
              <State q={samples} />
              <Row wrap>
                {samples.data?.map((s: any) => (
                  <Pressable
                    key={s.id}
                    accessibilityLabel={
                      s.char_label + " sample " + s.sample_index
                    }
                    onPress={() => G(s.id)}
                    style={{
                      backgroundColor:
                        s.id === selected
                          ? tint
                          : s.flags?.length
                            ? "#FFFBEB"
                            : "white",
                      borderWidth: 1,
                      borderColor: s.id === selected ? teal : line,
                      padding: 12,
                      borderRadius: 9,
                    }}
                  >
                    <T mono>
                      {s.char_label}
                      {s.sample_index}
                    </T>
                  </Pressable>
                ))}
              </Row>
              {glyph && <Glyph key={glyph.id} s={glyph} />}
              <Card>
                <H>Add a cropped character</H>
                {f.field("char", "Character", { maxLength: 1 })}
                {f.field("slot", "Slot (1–3)")}
                <Attach
                  purpose="CHARACTER_SAMPLE"
                  on={(v) => f.put("crop", v)}
                />
                <Btn
                  label="Save sample"
                  disabled={
                    !f.v.crop ||
                    !f.v.char ||
                    !["1", "2", "3"].includes(f.v.slot)
                  }
                  on={async () => {
                    const c = f.v.char;
                    await api(path + "/samples", {
                      capture_sheet_id: sheet,
                      char_label: c,
                      char_category: /\d/.test(c)
                        ? "DIGIT"
                        : /[A-Z]/.test(c)
                          ? "UPPER"
                          : "LOWER",
                      sample_index: Number(f.v.slot),
                      crop_media_id: f.v.crop,
                    });
                    cache.invalidateQueries();
                    f.put("crop", "");
                  }}
                />
              </Card>
            </>
          )}
        </>
      )}
      {mode === "Writing" && (
        <>
          <Card>
            {f.field("prompt", "Writing prompt", { multiline: true })}
            <Attach purpose="WRITING_SAMPLE" on={(v) => f.put("writing", v)} />
            {!!f.v.writing && <Badge value="READY" />}
            <Btn
              label="Submit paragraph"
              primary
              disabled={!f.v.prompt || !f.v.writing}
              on={async () => {
                C(
                  await api(path + "/writing-samples", {
                    prompt_text: f.v.prompt,
                    media_id: f.v.writing,
                  }),
                );
                f.put("writing", "");
                cache.invalidateQueries();
              }}
            />
          </Card>
          {writing.error && (
            <Note>Writing history unavailable on this server.</Note>
          )}
          {created && !writing.data?.some((x: any) => x.id === created.id) && (
            <Writing key={created.id} sample={created} />
          )}
          {writing.data?.map((s: any) => (
            <Writing key={s.id + s.ocr_text} sample={s} />
          ))}
        </>
      )}
    </>
  );
}
export default function Student() {
  const { classId, enrol } = useLocalSearchParams<{
    classId: string;
    enrol: string;
  }>();
  const q = useData("/classes/" + classId + "/students");
  const row = q.data?.items.find((r: any) => r.id === enrol);
  if (!row)
    return (
      <Page title="Student">
        <State q={q} />
        {q.data && <Note>Student unavailable.</Note>}
      </Page>
    );
  return <StudentDetails key={row.id} row={row} />;
}
function StudentDetails({
  row,
}: {
  row: import("../src/api").Schema["EnrolmentResponse"];
}) {
  const {
    student_id: id,
    display_name: name,
    roll_number: roll,
    id: enrol,
    status,
  } = row;
  const path = "/students/" + id,
    q = useData(path + "/consents"),
    f = useForm({ roll_number: roll, status }),
    [saved, S] = useState(false);
  const enabled = useData("/health").data?.flags.handwriting_profiles;
  const [link, L] = useState("");
  const grant = (purpose: string) =>
    q.data?.find(
      (x: any) =>
        x.purpose === purpose &&
        !x.withdrawn_at &&
        (!x.expires_at || Date.parse(x.expires_at) > Date.now()),
    );
  return (
    <Page title={name || "Student"}>
      <Card>
        <H>Enrolment</H>
        {f.field("roll_number", "Roll number")}
        <Pick
          items={["ACTIVE", "WITHDRAWN", "ARCHIVED"]}
          value={f.v.status}
          set={(v) => f.put("status", v)}
        />
        <Btn
          label="Update enrolment"
          confirm
          on={async () => {
            await api(
              "/enrolments/" + enrol,
              { roll_number: f.v.roll_number, status: f.v.status },
              "PATCH",
            );
            S(true);
            cache.invalidateQueries();
          }}
        />
        {saved && <Badge value="SAVED" />}
      </Card>
      <Card>
        <H>Consent records</H>
        <State q={q} />
        <Note>
          Only record consent after obtaining permission under school policy.
        </Note>
        {f.field("evidence_ref", "Evidence reference (optional)")}
        {q.data &&
          ["EXAM_MARKING", "HANDWRITING_PROFILE", "RESEARCH_EXPORT"].map(
            (purpose) => {
              const c = grant(purpose);
              return (
                <View key={purpose} style={{ gap: 6 }}>
                  <T bold>{purpose.replaceAll("_", " ")}</T>
                  <Btn
                    confirm
                    danger={!!c}
                    label={c ? "Withdraw consent" : "Record consent"}
                    on={async () => {
                      await api(
                        c
                          ? "/consents/" + c.id + "/withdraw"
                          : path + "/consents",
                        c
                          ? {}
                          : { purpose, evidence_ref: f.v.evidence_ref || null },
                      );
                      L("");
                      await cache.invalidateQueries();
                    }}
                  />
                </View>
              );
            },
          )}
        {enabled && grant("RESEARCH_EXPORT") && (
          <Btn
            label="Export anonymized dataset"
            on={async () => {
              const r = await api("/research/exports", { student_ids: [id] });
              L(r.download_url);
            }}
          />
        )}
        {!!link && (
          <Btn
            label="Download dataset"
            on={() =>
              Linking.openURL(
                new URL(
                  absolute(link),
                  typeof window !== "undefined"
                    ? window.location?.origin
                    : undefined,
                ).href,
              )
            }
          />
        )}
      </Card>
      {enabled && <Profile path={path} />}
    </Page>
  );
}
