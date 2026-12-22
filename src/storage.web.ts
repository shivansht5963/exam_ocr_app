import { get, set, keys, del } from "idb-keyval";
export const read = get,
  write = (key: string, value: unknown) =>
    value === null ? del(key) : set(key, value);
export async function keep(uri: string, id: string) {
  const blob = await (await fetch(uri)).blob();
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
export function remove(uri: string) {}
export async function pendingKeys(prefix: string) {
  return (await keys()).map(String).filter((x) => x.startsWith(prefix));
}
