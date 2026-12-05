import "server-only";

export function serialStart(): number {
  const n = parseInt(process.env.SERIAL_START || "1", 10);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

// SERIAL_START only decides the FIRST product's code (empty catalog). Once products exist, numbering
// follows the codes already in use — so it keeps continuing the existing sequence even if SERIAL_START
// is set higher. e.g. products 1..213 → next is 214, not SERIAL_START.
function effectiveStart(used: number[], start: number): number {
  return used.length ? Math.min(start, ...used) : start;
}

// Next `count` free serial numbers. Gaps left by deleted products are filled first (lowest first),
// then numbering continues after the highest code in use.
export function nextFreeCodes(used: number[], count: number, start = serialStart()): number[] {
  const set = new Set(used);
  const out: number[] = [];
  for (let c = effectiveStart(used, start); out.length < count; c++) if (!set.has(c)) out.push(c);
  return out;
}

// Codes between the effective start and the highest code in use that are currently free (deleted codes
// available to reuse).
export function idleCodes(used: number[], start = serialStart()): number[] {
  if (!used.length) return [];
  const eff = effectiveStart(used, start);
  const inRange = used.filter((c) => c >= eff);
  if (!inRange.length) return [];
  const set = new Set(inRange);
  const max = Math.max(...inRange);
  const idle: number[] = [];
  for (let c = eff; c < max; c++) if (!set.has(c)) idle.push(c);
  return idle;
}
