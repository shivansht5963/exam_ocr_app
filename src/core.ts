export function singleFlight<T>(work: () => Promise<T>) {
  let active: Promise<T> | undefined;
  return () =>
    (active ??= work().finally(() => {
      active = undefined;
    }));
}
export function cents(n: string | number) {
  const s = String(n);
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const [a, b = ""] = s.split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
}
export function box(x: number, y: number, endX: number, endY: number) {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const left = clamp(Math.min(x, endX)),
    top = clamp(Math.min(y, endY));
  return {
    x: left,
    y: top,
    w: clamp(Math.max(x, endX)) - left,
    h: clamp(Math.max(y, endY)) - top,
  };
}
