// Resume reader. Fixed rules, runs in the browser, never invents: every field points at a line of the resume.
//
// The rule that keeps it honest: paths come from YOUR titles and YOUR bullets, never from company names,
// clients, or industries you happened to work near. "Ops intern at a firm with a construction client"
// says Operations, not Construction. Paths found only in bullets are "maybe", never added on their own.
import { pageText } from "./pdflines";
import SKILLS from "./skills.json";
import type { Path } from "./types";

export interface Evidence { line: string; kind: "title" | "bullet" }
export interface PathHit { id: string; strength: number; evidence: Evidence[]; sure: boolean }
export interface Role { title: string; company: string; line: string; dates: string; section: "experience" | "activities" }
export interface ResumeData {
  school: string; gradYear: string; major: string; gpa: string;
  roles: Role[];
  skills: { name: string; line: string }[];
  paths: PathHit[];
  employers: string[];
  readOn: string;
}

const MON = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
export const DATE_RANGE = new RegExp(`((?:${MON}\\s+)?(?:19|20)\\d\\d|\\d{1,2}/(?:19|20)\\d\\d|(?:summer|fall|spring|winter)\\s+(?:19|20)\\d\\d)\\s*(?:-|–|—|to)\\s*((?:${MON}\\s+)?(?:19|20)\\d\\d|\\d{1,2}/(?:19|20)\\d\\d|present|current|now)|\\b(?:summer|fall|spring|winter)\\s+(?:19|20)\\d\\d\\b`, "i");
const TITLE_WORDS = /\b(intern(ship)?|analyst|associate|consultant|manager|assistant|representative|coordinator|director|president|vice president|founder|co-?founder|lead|specialist|engineer|developer|researcher|fellow|officer|chair|treasurer|secretary|member|tutor|ambassador|advisor|strategist|trader|accountant|auditor|scholar|captain|editor|organizer)\b/i;
export const HEADER = /^(?:(?:campus|student|university|selected|relevant|personal|academic|additional|other|community)\s+)?(education|(work |professional |relevant )?experience|employment|leadership|activities|involvement|extracurricular|projects?|skills|technical skills|interests|additional|awards|honors|certifications|languages|volunteer)\b/i;
export const LOCATION = /^(remote|hybrid|[a-z .'-]+,\s*[a-z]{2}\b|[a-z .'-]+,\s*(usa|united states|canada|uk))$/i;
// Phrases about who you worked FOR or WITH, removed before any path matching
const CLIENT_CONTEXT = /\b(for|with|serving|supporting|across|including)\s+(a|an|the|our|\d+|several|multiple|various)?\s*[\w&,'-]+(\s+[\w&,'-]+){0,4}\s+(clients?|customers?|accounts?|companies|firms|industr(y|ies)|sectors?|portfolio companies)\b/gi;

export function clean(t: string) {
  // Keep wide gaps as a double space: on resumes they separate title, company, and location
  return t.replace(/\r/g, "").replace(/[•●▪◦■]/g, "\n• ").split("\n").map((l) => l.replace(/\t+|[ ]{2,}/g, "  ").replace(/[ ]?  [ ]?/g, "  ").trim()).filter(Boolean);
}
const titleCase = (s: string) => s.replace(/\s+/g, " ").replace(/[\s,;|/-]+$/, "").replace(/,\s*\d{0,2}\/?$/, "").trim();

export function sections(lines: string[]) {
  const out: Record<string, string[]> = { top: [] };
  let cur = "top";
  for (const l of lines) {
    // A heading is a short line of its own ("Leadership & Activities"), not a role that starts with the same word ("Project Lead, 2025")
    const bare = l.replace(/[:|]+$/, "").trim();
    const h = l.length < 40 && !/\d/.test(l) && !/,/.test(l) && bare.split(/\s+/).length <= 4 && !TITLE_WORDS.test(bare.replace(HEADER, "")) ? bare.match(HEADER) : null;
    if (h) {
      const k = h[1].toLowerCase();
      cur = /experience|employment/.test(l.toLowerCase()) ? "experience" : /education/.test(k) ? "education" : /skill|language|certif/.test(k) ? "skills" : /leader|activit|involv|extracurr|volunteer|project/.test(k) ? "activities" : "other";
      out[cur] = out[cur] ?? [];
      continue;
    }
    (out[cur] = out[cur] ?? []).push(l);
  }
  return out;
}

const GLYPH = /^(•|-\s|–\s|\*\s|▸|➢|·|○|§|\uF0B7|\uF0A7|o\s)\s*/;
const VERBISH = /^([A-Z][a-z]+(ed|ing)|Led|Built|Ran|Drove|Grew|Won|Wrote|Cut|Sold|Made|Set|Taught|Oversaw|Spoke|Began|Held|Kept|Brought|Responsible|Worked|Helped|Duties|Tasked|Manage|Lead|Build|Run|Create|Analyze|Support|Develop|Conduct|Prepare|Research|Coordinate|Assist|Present|Design|Write|Track|Serve)\b/;
// A resume's bullets. Some PDFs drop the bullet mark itself, so when there are none we fall back to
// lines under a role that read like a bullet: they start with a verb, or run long.
export function bulletsOf(lines: string[]): string[] {
  const out: string[] = [];
  let open = false;
  for (const l of lines) {
    if (GLYPH.test(l)) { out.push(l.replace(GLYPH, "").trim()); open = true; continue; }
    const head = l.length < 40 && HEADER.test(l.replace(/[:|]+$/, ""));
    if (open && !head && !DATE_RANGE.test(l) && /^[a-z(]/.test(l)) { out[out.length - 1] += " " + l; continue; }
    open = false;
  }
  const real = out.filter((b) => b.split(/\s+/).length >= 2);
  if (real.length >= 2) return real;
  const sec = sections(lines);
  const body = sec.experience || sec.activities ? [...(sec.experience ?? []), ...(sec.activities ?? [])] : lines;
  const guess: string[] = [];
  for (const l of body) {
    const n = l.split(/\s+/).length;
    if (DATE_RANGE.test(l) || EMAILISH.test(l)) continue;
    if ((n >= 4 && VERBISH.test(l)) || n >= 9) guess.push(l);
    else if (guess.length && /^[a-z(]/.test(l)) guess[guess.length - 1] += " " + l;
  }
  return guess.length > real.length ? guess : real;
}
const EMAILISH = /@|linkedin\.com|https?:/i;

function splitHeader(lines: string[]): { title: string; company: string } {
  const frags = lines.flatMap((l) => l.replace(DATE_RANGE, " ").split(/\s+[|•·–—-]\s+|\s{2,}|,\s(?=[A-Z])|\sat\s/)).map((f) => f.trim()).filter((f) => f && f.length > 1 && !LOCATION.test(f) && !/^\d/.test(f));
  const title = frags.find((f) => TITLE_WORDS.test(f) && f.length < 70) ?? "";
  const company = frags.find((f) => f !== title && !TITLE_WORDS.test(f) && f.length < 60 && /[A-Za-z]/.test(f)) ?? "";
  return { title: titleCase(title), company: titleCase(company) };
}

function roles(lines: string[], section: Role["section"]): Role[] {
  const out: Role[] = [];
  const bl = new Set(bulletsOf(lines));
  const isBullet = (x: string) => x.startsWith("•") || bl.has(x);
  lines.forEach((l, i) => {
    if (isBullet(l) || !DATE_RANGE.test(l)) return;
    const near = [lines[i - 1], l, lines[i + 1]].filter((x): x is string => !!x && !isBullet(x));
    const { title, company } = splitHeader(near);
    if (title || company) out.push({ title, company, line: near.join(" | "), dates: l.match(DATE_RANGE)?.[0] ?? "", section });
  });
  return out;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function phraseRx(p: string) {
  return new RegExp(`(^|[^a-z0-9])${esc(p.toLowerCase())}(?=$|[^a-z0-9])`, "i");
}

export function parseResume(text: string, paths: Path[]): ResumeData {
  const lines = clean(text);
  const sec = sections(lines);
  const all = lines.join("\n");
  const edu = (sec.education ?? []).concat(sec.top ?? []);

  const schoolLine = edu.find((l) => /(university|college|institute|polytechnic)/i.test(l) && !/high school/i.test(l)) ?? "";
  const school = schoolLine.match(/((?:the\s+)?(?:university|college) of [a-z][\w&.' -]*?(?=\s*[,|–—-]|\s{2}|\s+(?:19|20)\d\d|$)|[A-Z][\w&.' -]*? (?:university|college|institute of technology|polytechnic institute))/i)?.[1]?.trim() ?? "";
  const eduText = edu.join("\n");
  const gradYear = (eduText.match(/(?:expected|anticipated|graduat\w*|class of|grad)\b[^\n]{0,25}?((?:19|20)\d\d)/i)?.[1])
    ?? (eduText.match(new RegExp(`${MON}\\s+(20\\d\\d)`, "i"))?.[1]) ?? "";
  const gpa = all.match(/\bGPA\b[^0-9\n]{0,12}([0-4]\.\d{1,2})|([0-4]\.\d{1,2})\s*\/\s*4\.0/i)?.slice(1).find(Boolean) ?? "";
  const major = eduText.match(/(?:B\.?S\.?|B\.?A\.?|B\.?B\.?A\.?|Bachelor(?:'s)?(?: of [A-Za-z]+)?)\s*(?:in|of|,)?\s+([A-Z][A-Za-z&, ]+?)(?=\s*(?:[;|(]|\s{2}|,\s*(?:[Mm]inor|GPA|[Ee]xpected|[Cc]oncentration)|\s+[Mm]inor|\s+[Ee]xpected|\s+(?:19|20)\d\d|$))/m)?.[1]?.trim()
    ?? eduText.match(/\bmajors?\s*(?:in|:)\s*([A-Z][A-Za-z&, ]+?)(?=[;|(\n]|$)/im)?.[1]?.trim() ?? "";

  const rs = [...roles(sec.experience ?? lines, "experience"), ...roles(sec.activities ?? [], "activities")];
  const bullets = bulletsOf(lines);

  // Skills: same list the job postings are tagged with, each tied to the line it was found on
  // Only your bullets and skills list count: never a company name, title line, or school line
  const skillLines = [...bullets, ...(sec.skills ?? [])];
  const skills: ResumeData["skills"] = [];
  for (const [name, src] of Object.entries(SKILLS as Record<string, string>)) {
    const rx = new RegExp(src, "i");
    const line = skillLines.find((l) => rx.test(l.replace(CLIENT_CONTEXT, " ")));
    if (line) skills.push({ name, line: line.replace(/^[•-]\s*/, "").slice(0, 200) });
  }

  // Paths: titles are strong evidence, bullets are weak, client and industry mentions are ignored
  const hits = new Map<string, PathHit>();
  const add = (id: string, line: string, kind: Evidence["kind"], w: number) => {
    const h = hits.get(id) ?? { id, strength: 0, evidence: [], sure: false };
    if (h.evidence.some((e) => e.line === line)) return;
    h.strength += w;
    h.evidence.push({ line, kind });
    if (kind === "title") h.sure = true;
    hits.set(id, h);
  };
  for (const p of paths) {
    const titleTerms = [p.name.replace(/ \/ .*$/, ""), ...p.searchTerms].filter((t) => t.length > 2);
    for (const r of rs) {
      if (r.title && titleTerms.some((t) => phraseRx(t).test(r.title))) add(p.id, `${r.title}${r.company ? `, ${r.company}` : ""}`, r.section === "experience" ? "title" : "bullet", r.section === "experience" ? 3 : 1);
    }
    const signals = (p.resumeSignals ?? []).filter((t) => t.length > 3);
    for (const b of bullets) {
      const stripped = b.replace(CLIENT_CONTEXT, " ");
      if (signals.some((t) => phraseRx(t).test(stripped))) add(p.id, b.slice(0, 200), "bullet", 1);
    }
  }
  const pathHits = [...hits.values()]
    .map((h) => ({ ...h, sure: h.sure || h.evidence.filter((e) => e.kind === "bullet").length >= 3 }))
    .filter((h) => h.strength >= 2)
    .sort((a, b) => Number(b.sure) - Number(a.sure) || b.strength - a.strength)
    .slice(0, 10);

  return {
    school, gradYear, major, gpa, roles: rs, skills, paths: pathHits,
    employers: [...new Set(rs.filter((r) => r.section === "experience" && r.company).map((r) => r.company))],
    readOn: new Date().toLocaleDateString("en-CA"),
  };
}

// Pull text from a PDF in the browser (nothing is uploaded anywhere)
export async function pdfText(file: File): Promise<string> {
  return (await pdfRead(file)).text;
}
export async function pdfRead(file: File): Promise<{ text: string; pages: number }> {
  // The "legacy" build runs on older Safari and iPhones; the standard one needs very recent browsers
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.legacy.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    const items = (c.items as { str: string; transform: number[]; width: number; height: number }[])
      .filter((it) => typeof it.str === "string" && it.str.length)
      .map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) || 10 }));
    pages.push(pageText(items, page.view[2] - page.view[0]));
  }
  return { text: pages.join("\n"), pages: doc.numPages };
}

// Pull text from a Word file (.docx) in the browser. A .docx is a zip; the text lives in word/document.xml.
export async function docxText(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  // Find the end-of-central-directory record, then walk the file list
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a Word file");
  let at = dv.getUint32(eocd + 16, true);
  const count = dv.getUint16(eocd + 10, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count && dv.getUint32(at, true) === 0x02014b50; n++) {
    const method = dv.getUint16(at + 10, true), size = dv.getUint32(at + 20, true);
    const nameLen = dv.getUint16(at + 28, true), extraLen = dv.getUint16(at + 30, true), commentLen = dv.getUint16(at + 32, true);
    const local = dv.getUint32(at + 42, true);
    const name = dec.decode(buf.subarray(at + 46, at + 46 + nameLen));
    if (name === "word/document.xml") {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const raw = buf.subarray(start, start + size);
      const xml = method === 0 ? dec.decode(raw)
        : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      return xml
        .replace(/<w:numPr>[\s\S]*?<\/w:numPr>/g, "\u0001")           // a numbered or bulleted paragraph
        .replace(/<w:p[ >][\s\S]*?<\/w:p>/g, (p) => `${p.includes("\u0001") ? "• " : ""}${p.replace(/<w:tab\/>/g, "  ").replace(/<w:br\/>/g, "\n").replace(/<[^>]+>|\u0001/g, "")}\n`)
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    }
    at += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("no text found in that Word file");
}

// Any resume file a student is likely to have: PDF, Word (.docx), or plain text
export async function readResumeFile(f: File): Promise<{ text: string; pages: number }> {
  const name = f.name.toLowerCase();
  if (f.type === "application/pdf" || name.endsWith(".pdf")) return pdfRead(f);
  if (name.endsWith(".docx") || f.type.includes("wordprocessingml")) return { text: await docxText(f), pages: 0 };
  if (name.endsWith(".doc") || name.endsWith(".pages")) throw new Error("old-format");
  return { text: await f.text(), pages: 0 };
}
