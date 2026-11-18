// Quick look at what search returns:  npx tsx --conditions=react-server tests/q.ts "query" [profile.json]
import fs from "node:fs";
import { POST } from "../src/app/api/search/route";
(async () => {
  const q = process.argv[2] ?? "";
  const profile = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : null;
  const res = await POST(new Request("http://x/api/search", { method: "POST", body: JSON.stringify({ mode: q ? "search" : "feed", q, profile }) }));
  const d = await res.json();
  console.log("total", d.total, "understood", JSON.stringify(d.understood));
  const rows = d.rows?.length ? d.rows : (d.groups ?? []).flatMap((g: { rows: unknown[] }) => g.rows);
  for (const r of rows.slice(0, 12)) console.log(String(r.fit).padStart(3), "|", r.title.slice(0, 70), "|", r.company, "|", r.location.slice(0, 30), "|", r.level, "|", r.firstPosted);
})();
