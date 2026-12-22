import { openDatabaseSync } from "expo-sqlite";
import { File, Paths } from "expo-file-system";
const db = openDatabaseSync("folio.db");
db.execSync(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY, data TEXT NOT NULL)",
);
export async function read(key: string) {
  return JSON.parse(
    db.getFirstSync<{ data: string }>("SELECT data FROM drafts WHERE id=?", key)
      ?.data || "null",
  );
}
export async function write(key: string, data: unknown) {
  db.runSync(
    "INSERT OR REPLACE INTO drafts VALUES (?,?)",
    key,
    JSON.stringify(data),
  );
}
export async function keep(uri: string, id: string) {
  const f = new File(Paths.document, id);
  new File(uri).copy(f);
  return f.uri;
}
export function remove(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}
