import { Shield, LogOut, BookOpen } from "lucide-react-native";
import { useData, logout, host } from "../src/api";
import { Page, H, Card, Badge, Note, Btn, Item, State, go } from "../src/ui";
export default function Account() {
  const me = useData("/me"),
    health = useData("/health"),
    t = me.data?.teacher;
  return (
    <Page title="Account">
      <State q={me} />
      {t && (
        <Card>
          <H>{t.full_name}</H>
          <Note>{t.email}</Note>
          <Badge value={t.role} />
          <Note>
            {host || "School server"} ·{" "}
            {health.data?.schema_ready ? "Online" : "Checking connection"}
          </Note>
        </Card>
      )}
      {health.data?.flags.question_banks && (
        <Item title="Question banks" icon={BookOpen} on={() => go("/banks")} />
      )}
      {t?.role === "SCHOOL_ADMIN" && (
        <Item title="Administration" icon={Shield} on={() => go("/admin")} />
      )}
      <Btn label="Sign out" icon={LogOut} on={logout} />
    </Page>
  );
}
