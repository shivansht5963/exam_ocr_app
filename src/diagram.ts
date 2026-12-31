// Compare only explicit arrow notation. Free-form descriptions remain with the teacher.
function edge(text: string) {
  const parts = text
    .trim()
    .toLowerCase()
    .split(/\s*(?:->|→)\s*/);
  if (
    parts.length !== 2 ||
    parts.some((s) => !/^[\p{L}\p{N}][\p{L}\p{N} ]{0,39}$/u.test(s))
  )
    return;
  return parts;
}

export function relationHint(criterion: string, flags: string[]) {
  const expected = edge(criterion);
  const diagrams = flags.filter((s) => /^review:\d+:diagram=/.test(s));
  if (!expected || !diagrams.length) return;
  const [from, to] = expected;
  let same = false;
  let reversed = false;
  for (const item of diagrams) {
    const seen = edge(item.slice(item.indexOf("=") + 1));
    if (!seen) continue;
    if (seen[0] === from && seen[1] === to) same = true;
    if (seen[0] === to && seen[1] === from) reversed = true;
  }
  if (same && reversed)
    return "Both directions detected. Check each part of the scan.";
  if (reversed) return "The arrow may be reversed. Verify the arrowhead.";
  if (same)
    return "Possible direction match. Verify both labels and the arrowhead.";
  return "Connection unverified. Check the original before scoring.";
}
