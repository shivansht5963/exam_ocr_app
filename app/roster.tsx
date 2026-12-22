import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { UserPlus, FileUp, UserRound } from "lucide-react-native";
import { File } from "expo-file-system";
import { getDocumentAsync } from "expo-document-picker";
import { api, cache, useData, web } from "../src/api";
import {
  Page,
  Row,
  Card,
  Item,
  Btn,
  Note,
  State,
  go,
  useForm,
  Badge,
  T,
} from "../src/ui";
export default function Roster() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>(),
    base = "/classes/" + id;
  const q = useData(base + "/students"),
    f = useForm(),
    [mode, M] = useState(""),
    [preview, P] = useState<any>();
  function reset() {
    M("");
    f.update({});
    P(null);
    cache.invalidateQueries();
  }
  async function csv(mode: string) {
    const r = await api(base + "/imports", { mode, csv_text: f.v.csv });
    if (mode === "preview") P(r);
    else reset();
  }
  return (
    <Page title={name} sub={(q.data?.items.length ?? 0) + " enrolments"}>
      <Row wrap>
        <Btn label="Add student" primary icon={UserPlus} on={() => M("add")} />
        <Btn label="Import CSV" icon={FileUp} on={() => M("csv")} />
      </Row>
      {mode && (
        <Card>
          {mode === "add" ? (
            <>
              {f.field("roll_number", "Roll number")}
              {f.field("display_name", "Student name")}
              {f.field("school_record_id", "School record ID")}
              <Btn
                label="Enrol student"
                primary
                on={async () => {
                  await api(base + "/students", f.v);
                  reset();
                }}
              />
            </>
          ) : (
            <>
              {!preview && (
                <Btn
                  label="Choose CSV"
                  icon={FileUp}
                  on={async () => {
                    const r = await getDocumentAsync({
                      type: [
                        "text/csv",
                        "text/plain",
                        "application/vnd.ms-excel",
                      ],
                    });
                    if (!r.canceled) {
                      const uri = r.assets[0].uri;
                      f.put(
                        "csv",
                        web
                          ? await (await fetch(uri)).text()
                          : await new File(uri).text(),
                      );
                    }
                  }}
                />
              )}
              {f.field("csv", "Paste CSV", {
                multiline: true,
                editable: !preview,
                placeholder: "roll_number,display_name,school_record_id",
              })}
              {preview ? (
                <>
                  {preview.rows.map((r: any) => (
                    <Row key={r.row_number}>
                      <Badge value={r.action} />
                      <Note>
                        {r.roll_number} {r.display_name} {r.error}
                      </Note>
                    </Row>
                  ))}
                  <Btn
                    primary
                    disabled={!preview.valid_count}
                    label={"Commit " + preview.valid_count + " valid rows"}
                    on={() => csv("commit")}
                  />
                </>
              ) : (
                <Btn label="Preview import" on={() => csv("preview")} />
              )}
            </>
          )}
          <Btn label="Cancel" on={reset} />
        </Card>
      )}
      <State q={q} empty="Add the first student to get started." />
      {q.data?.items.map((x: any) => (
        <Item
          key={x.id}
          icon={UserRound}
          title={x.roll_number + "   " + x.display_name}
          status={x.status}
          sub={x.school_record_id}
          on={() =>
            go("/student", {
              classId: id,
              enrol: x.id,
            })
          }
        />
      ))}
    </Page>
  );
}
