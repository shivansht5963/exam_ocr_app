import { useState } from "react";
import { api, cache, useData } from "./api";
import {
  Btn,
  Pick,
  useForm,
  Card,
  H,
  Note,
  State,
  Item,
  go,
  Badge,
} from "./ui";
export function Attendance({ row }: { row: any }) {
  const [status, S] = useState<string>(row.attendance_status),
    f = useForm();
  return (
    <>
      <Pick items={["PRESENT", "ABSENT", "EXCLUDED"]} value={status} set={S} />
      {status === "EXCLUDED" && f.field("reason", "Exclusion reason")}
      {status !== row.attendance_status && (
        <Btn
          label="Save attendance"
          disabled={status === "EXCLUDED" && !f.v.reason}
          on={async () => {
            await api(
              "/exam-roster/" + row.id,
              { attendance_status: status, exclusion_reason: f.v.reason },
              "PATCH",
            );
            await cache.invalidateQueries();
          }}
        />
      )}
    </>
  );
}
export function Selector({ path }: { path: string }) {
  const q = useData("/exams");
  const rows = q.data?.items.filter(
    (x: any) =>
      x.state !== "DRAFT" && (path !== "/capture" || x.state !== "CLOSED"),
  );
  return (
    <>
      <State q={q} />
      {rows?.length === 0 && <Note>No published exams available.</Note>}
      {rows?.map((e: any) => (
        <Item
          key={e.id}
          title={e.title}
          sub={e.exam_date}
          status={e.state}
          on={() => go(path, { id: e.id })}
        />
      ))}
    </>
  );
}
