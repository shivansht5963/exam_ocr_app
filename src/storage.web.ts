import { get, set } from "idb-keyval";
export const read = get,
  write = set;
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
