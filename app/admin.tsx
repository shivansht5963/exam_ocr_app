import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { api, cache, useData } from "../src/api";
import {
  Page,
  H,
  Note,
  T,
  Btn,
  Card,
  Pick,
  Item,
  State,
  useForm,
  Field,
  Badge,
} from "../src/ui";
export default function Admin() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useData("/me");
  return (
    <Page title="Administration">
      <State q={me} />
      {me.data?.teacher.role === "SCHOOL_ADMIN" ? (
        <Tools id={id} />
      ) : (
        <Note>School administrators only.</Note>
      )}
    </Page>
  );
}
function Tools({ id }: { id?: string }) {
  const [mode, M] = useState(id ? "Assignments" : "Teachers");
  const teachers = useData("/admin/teachers"),
    classes = useData("/classes"),
    subjects = useData("/subjects");
  const audit = useData(mode === "Audit" ? "/admin/audit" : "");
  const f = useForm({ class_id: id || "" }),
    [note, N] = useState(""),
    [pairs, P] = useState<any[]>([]);
  const reason = f.field("reason", "Audit reason");
  function done(s: string) {
    N(s);
    cache.invalidateQueries();
    f.update({});
    P([]);
  }
  const teacherList = teachers.data?.items || [];
  const selected = teacherList.find((x: any) => x.id === f.v.teacher);
  return (
    <>
      <Pick
        items={["Teachers", "Assignments", "Subjects", "Audit", "Retention"]}
        value={mode}
        set={(v) => {
          M(v);
          done("");
        }}
      />
      {!!note && <Note>{note}</Note>}
      {mode === "Teachers" && (
        <>
          <Card>
            <H>New teacher</H>
            {f.field("full_name", "Full name")}
            {f.field("email", "Email")}
            <Field
              label="Initial password"
              secret
              value={f.v.password || ""}
              set={(s) => f.put("password", s)}
            />
            {reason}
            <Btn
              label="Create teacher"
              primary
              disabled={!f.v.reason}
              on={async () => {
                const { full_name, email, password, reason } = f.v;
                const t = await api("/admin/teachers", {
                  full_name,
                  email,
                  password,
                  reason,
                });
                done("Created " + t.full_name + " · " + t.id);
              }}
            />
          </Card>
          {teacherList.map((t: any) => (
            <Item
              key={t.id}
              title={t.full_name}
              sub={t.email}
              status={t.is_active ? "ACTIVE" : "INACTIVE"}
              on={() => f.put("teacher", t.id)}
            />
          ))}
          <Card>
            {teachers.error && (
              <Note>Directory unavailable. Use the teacher ID.</Note>
            )}
            {f.field("teacher", "Teacher ID")}
            {reason}
            <Btn
              danger
              confirm
              label={
                selected?.is_active === false
                  ? "Reactivate teacher"
                  : "Deactivate teacher"
              }
              disabled={!f.v.teacher || !f.v.reason}
              on={async () => {
                await api(
                  "/admin/teachers/" + f.v.teacher,
                  {
                    reason: f.v.reason,
                    is_active: selected?.is_active === false,
                  },
                  "PATCH",
                );
                done("Account updated");
              }}
            />
          </Card>
        </>
      )}
      {mode === "Assignments" && (
        <Card>
          <H>Class</H>
          <Pick
            items={classes.data?.items.map((x: any) => [x.id, x.name]) || []}
            value={f.v.class_id}
            set={(v) => {
              f.put("class_id", v);
              P([]);
            }}
          />
          <H>Teacher</H>
          {teacherList.length ? (
            <Pick
              items={teacherList
                .filter((t: any) => t.is_active)
                .map((x: any) => [x.id, x.full_name])}
              value={f.v.teacher}
              set={(v) => f.put("teacher", v)}
            />
          ) : (
            f.field("teacher", "Teacher ID")
          )}
          <H>Subject</H>
          <Pick
            items={subjects.data?.items.map((x: any) => [x.id, x.name]) || []}
            value={f.v.subject}
            set={(v) => f.put("subject", v)}
          />
          <Btn
            label="Add assignment"
            disabled={
              !f.v.subject ||
              !f.v.teacher ||
              pairs.some(
                (x) =>
                  x.teacher_id === f.v.teacher && x.subject_id === f.v.subject,
              )
            }
            on={() =>
              P([
                ...pairs,
                { teacher_id: f.v.teacher, subject_id: f.v.subject },
              ])
            }
          />
          {pairs.map((x, i) => (
            <Item
              key={i}
              title={
                teacherList.find((t: any) => t.id === x.teacher_id)
                  ?.full_name || x.teacher_id
              }
              sub={
                subjects.data?.items.find((s: any) => s.id === x.subject_id)
                  ?.name + " · Tap to remove"
              }
              on={() => P(pairs.filter((y) => x !== y))}
            />
          ))}
          <T color="#B91C1C">
            This replaces all existing assignments for the class. Include every
            teacher and subject you want to keep.
          </T>
          {reason}
          <Btn
            confirm
            label="Replace assignments"
            disabled={!f.v.class_id || !pairs.length || !f.v.reason}
            on={async () => {
              await api(
                "/classes/" + f.v.class_id + "/teachers",
                { assignments: pairs, reason: f.v.reason },
                "PUT",
              );
              done("Assignments updated");
            }}
          />
        </Card>
      )}
      {mode === "Subjects" && (
        <Card>
          {f.field("code", "Code")}
          {f.field("name", "Subject name")}
          <Btn
            label="Create subject"
            primary
            on={async () => {
              await api("/subjects", { code: f.v.code, name: f.v.name });
              done("Subject created");
            }}
          />
          {subjects.data?.items.map((s: any) => (
            <T key={s.id}>
              {s.code} · {s.name}
            </T>
          ))}
        </Card>
      )}
      {mode === "Audit" && (
        <>
          <State q={audit} />
          {audit.data?.items.map((x: any) => (
            <Card key={x.id}>
              <Badge value={x.action} />
              <Note>
                {new Date(x.created_at).toLocaleString()} · {x.actor_type}
              </Note>
              <T>{x.reason || x.resource_type}</T>
              <T mono size={12}>
                {x.request_id}
              </T>
            </Card>
          ))}
        </>
      )}
      {mode === "Retention" && (
        <Card>
          <H>Expired files</H>
          <Note>
            Permanently purge expired uploads and retained objects under the
            school policy.
          </Note>
          {reason}
          <Btn
            confirm
            danger
            label="Purge expired files"
            disabled={!f.v.reason}
            on={async () => {
              const r = await api("/admin/retention/purge", {
                reason: f.v.reason,
              });
              done(r.deleted_storage_objects + " storage objects deleted");
            }}
          />
        </Card>
      )}
    </>
  );
}
