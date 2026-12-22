import { useState } from "react";
import { View } from "react-native";
import { Users, Search, Shield, Plus } from "lucide-react-native";
import { useData, api, cache, Schema } from "../src/api";
import {
  Page,
  Item,
  State,
  Field,
  go,
  Card,
  H,
  Btn,
  useForm,
  Note,
  Badge,
} from "../src/ui";
export default function Classes() {
  const q = useData("/classes"),
    me = useData<Schema["MeResponse"]>("/me");
  const [term, set] = useState(""),
    f = useForm(),
    [show, toggle] = useState(false);
  const admin = me.data?.teacher.role === "SCHOOL_ADMIN";
  const rows = q.data?.items.filter((x: any) =>
    (x.term + " " + x.name).toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <Page title="Classes" sub={me.data?.teacher.full_name}>
      {admin && (
        <>
          <Badge value="ADMIN VIEW" />
          <Btn label="New class" icon={Plus} on={() => toggle(!show)} />
          {show && (
            <Card>
              {f.field("name", "Name")}
              {f.field("division", "Division")}
              {f.field("term", "Term")}
              {f.field("academic_year", "Academic year")}
              <Btn
                label="Create class"
                primary
                on={async () => {
                  await api("/classes", f.v);
                  toggle(false);
                  cache.invalidateQueries();
                }}
              />
            </Card>
          )}
        </>
      )}
      <Field
        icon={Search}
        label="Find a class"
        placeholder="Class name or term"
        value={term}
        set={set}
      />
      <State q={q} />
      {rows?.length === 0 && <Note>No classes found.</Note>}
      {rows?.map((x: any) => (
        <Item
          key={x.id}
          title={x.name}
          icon={Users}
          sub={[
            x.term,
            ...(me.data?.classes || [])
              .filter((p) => p.class_id === x.id)
              .map((p) => p.subject_name),
          ].join("  ·  ")}
          on={() =>
            go(admin ? "/admin" : "/roster", { id: x.id, name: x.name })
          }
        />
      ))}
    </Page>
  );
}
