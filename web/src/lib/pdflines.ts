// Rebuilds a resume's lines from where the words sit on the page, not the order the PDF happens to store them.
// Handles: two-column templates (sidebar read after the main column... or before, whichever is left),
// dates pushed to the right margin (kept apart by a double space), bullets whose dot is a drawing rather than
// text (found by their indent), lines that wrap, and words split with a hyphen at the end of a line.
export interface Item { str: string; x: number; y: number; w: number; h: number }
interface Line { x: number; right: number; y: number; h: number; text: string }

const GLYPH = /^[•●▪◦■►▸➢✓◆❖·–-]\s*/;

function toLines(items: Item[]): Line[] {
  const rows: Item[][] = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r[0].y - it.y) <= Math.max(2, Math.min(r[0].h, it.h) * 0.45));
    if (row) row.push(it); else rows.push([it]);
  }
  return rows.map((r) => {
    r.sort((a, b) => a.x - b.x);
    let text = "", end = r[0].x;
    const cw = r.reduce((s, i) => s + i.w / Math.max(1, i.str.length), 0) / r.length || 5;
    for (const it of r) {
      const gap = it.x - end;
      if (text) text += gap > cw * 3 ? "  " : gap > cw * 0.25 && !text.endsWith(" ") && !it.str.startsWith(" ") ? " " : "";
      text += it.str;
      end = Math.max(end, it.x + it.w);
    }
    return { x: r[0].x, right: end, y: r[0].y, h: Math.max(...r.map((i) => i.h)), text: text.replace(/\s+$/, "") };
  }).filter((l) => l.text.trim());
}

// A vertical gap that almost nothing crosses, with real text on both sides, means two columns
function gutter(items: Item[], width: number): number | null {
  const words = items.filter((i) => i.str.trim());
  if (words.length < 15) return null;
  let best: { x: number; cross: number } | null = null;
  for (let x = width * 0.22; x <= width * 0.72; x += 2) {
    const left = words.filter((i) => i.x + i.w <= x).length;
    const right = words.filter((i) => i.x >= x).length;
    const cross = words.length - left - right;
    if (left < words.length * 0.1 || right < words.length * 0.1) continue;
    // both sides must run down most of the page, or it's just a right-aligned date column
    const span = (side: Item[]) => side.length ? Math.max(...side.map((i) => i.y)) - Math.min(...side.map((i) => i.y)) : 0;
    const L = words.filter((i) => i.x + i.w <= x), R = words.filter((i) => i.x >= x);
    if (span(L) < span(words) * 0.5 || span(R) < span(words) * 0.5) continue;
    // and the right side must be text, not just dates and places
    const dateish = R.filter((i) => /^(\s*((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z.]*\s*)?((19|20)\d\d|present|current)|[A-Z][a-z]+,\s*[A-Z]{2})/i.test(i.str)).length;
    if (dateish > R.length * 0.4) continue;
    if (cross <= words.length * 0.02 && (!best || cross < best.cross)) best = { x, cross };
  }
  return best?.x ?? null;
}

function linesToText(lines: Line[]): string {
  if (!lines.length) return "";
  const left = Math.min(...lines.map((l) => l.x));
  const maxRight = Math.max(...lines.map((l) => l.right));
  const out: string[] = [];
  let prev: Line | null = null, prevBullet = false;
  for (const l of lines) {
    let t = l.text.trim();
    const glyph = GLYPH.test(t) && !/^[–-]\s*\d/.test(t);
    const indented = l.x > left + 6;
    const lower = /^[a-z(]/.test(t);
    // A wrapped line: same indent as the line above, which ran nearly to the margin
    // A wrapped line: right under the line above, which ran to the margin, and it reads as a continuation
    // (starts lowercase, or the line above broke off mid-phrase). A new bullet starts with a capital verb.
    const close = prev && Math.abs(prev.y - l.y) < prev.h * 1.9;
    const brokeOff = prev && /(-|,|\b(and|or|of|the|a|an|to|in|for|with|by|on|at|from|into|across|as|that|which|while))$/i.test(prev.text.trim());
    const wraps = prev && close && !glyph && !/\s{2}/.test(t) && !/\s{2}/.test(prev.text) && Math.abs(l.x - prev.x) < 3
      && prev.right > maxRight * 0.8 && (lower || /^\d/.test(t) || brokeOff);
    if (prev && (wraps || (prevBullet && close && lower && l.x >= prev.x - 2)) && out.length) {
      const last = out[out.length - 1];
      out[out.length - 1] = last.endsWith("-") && lower ? last.slice(0, -1) + t : `${last} ${t}`;
      prev = l;
      continue;
    }
    if (glyph) { t = "• " + t.replace(GLYPH, ""); prevBullet = true; }
    // No dot in the text, but indented like a list item and reading like a sentence: a bullet drawn as a shape
    else if (indented && /^[A-Z]/.test(t) && t.split(/\s+/).length >= 3 && !/\s{2}/.test(t) && !/\|/.test(t)) { t = "• " + t; prevBullet = true; }
    else prevBullet = false;
    out.push(t);
    prev = { ...l, x: glyph ? l.x + 8 : l.x };
  }
  return out.join("\n");
}

export function pageText(raw: Item[], width: number): string {
  // Spaces come through as their own items, often with a width that spans the page: drop them
  const items = raw.filter((i) => i.str.trim() && i.w > 0).map((i) => ({ ...i, h: i.h || 10 }));
  const g = gutter(items, width);
  if (g === null) return linesToText(toLines(items));
  const L = items.filter((i) => i.x < g), R = items.filter((i) => i.x >= g);
  // The side with the experience in it goes first; a sidebar of contact and skills goes after
  const lt = linesToText(toLines(L)), rt = linesToText(toLines(R));
  const leftIsMain = (lt.match(/•/g) ?? []).length >= (rt.match(/•/g) ?? []).length;
  let [main, side] = leftIsMain ? [lt, rt] : [rt, lt];
  // The name at the top of the page stays first, even when it sits over the sidebar
  const top = items.reduce((a, b) => (b.y > a.y ? b : a));
  const topInSide = leftIsMain ? top.x >= g : top.x < g;
  if (topInSide) {
    const ls = side.split("\n");
    const cut = ls.findIndex((l, i) => i > 0 && /^[A-Z][A-Z &/]{2,30}$/.test(l.trim()));
    const head = cut > 0 ? ls.slice(0, cut) : ls.slice(0, 1);
    side = ls.slice(head.length).join("\n");
    main = `${head.join("\n")}\n${main}`;
  }
  return `${main}\n${side}`;
}
