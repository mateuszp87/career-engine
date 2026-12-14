import { companies, jobs, paths, playbooks, seasons } from "@/lib/data";
import { firmTimings } from "@/lib/calitems";
import CalendarView from "./CalendarView";

export const metadata = { title: "Calendar · GradRise" };

// Open US roles a student could get right now, per recruiting field (its paths, at its level), for "214 open roles now"
function openByPlaybook() {
  const books = playbooks().playbooks;
  const byPath = new Map<string, string[]>();
  for (const b of books) for (const p of b.paths) byPath.set(p, [...(byPath.get(p) ?? []), b.id]);
  const lvl = new Map(books.map((b) => [b.id, b.level]));
  const out: Record<string, number> = {};
  for (const j of jobs()) {
    if (j.reach === "reach" || !["US", "US + Non-US", "Remote"].includes(j.region) || !j.level) continue;
    const want = j.level === "intern" ? "intern" : "new_grad";
    const hit = new Set<string>();
    for (const p of j.paths) for (const id of byPath.get(p) ?? []) if (lvl.get(id) === want) hit.add(id);
    for (const id of hit) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

export default function Page() {
  return <CalendarView seasons={seasons()} firms={firmTimings(companies())} books={playbooks().playbooks} checked={playbooks().checked} counts={openByPlaybook()}
    pathNames={Object.fromEntries(paths().map((p) => [p.id, p.name]))} />;
}
