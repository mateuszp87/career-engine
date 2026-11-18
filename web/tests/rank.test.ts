// Search and feed quality on the real exported data. Fails if ranking drifts back to the old problems:
// flat scores, wrong-field results, wrong levels, stale postings, or junk names and places.
//   npx tsx --conditions=react-server tests/rank.test.ts
import assert from "node:assert/strict";
import { POST } from "../src/app/api/search/route";
import type { Profile, Scored } from "../src/lib/types";

type Res = { total: number; rows: Scored[]; groups: { name: string; rows: Scored[] }[] | null };
async function run(body: Record<string, unknown>): Promise<Res> {
  const res = await POST(new Request("http://x/api/search", { method: "POST", body: JSON.stringify(body) }));
  return res.json();
}
const search = async (q: string) => (await run({ mode: "search", q })).rows;
const share = (rows: Scored[], rx: RegExp) => rows.filter((r) => rx.test(r.title)).length / Math.max(1, rows.length);
let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n     ", (e as Error).message); }
}

(async () => {
  await check("banking search returns banking titles", async () => {
    const top = (await search("investment banking summer analyst 2027")).slice(0, 10);
    assert.ok(top.length >= 5, `only ${top.length} results`);
    assert.ok(top.every((r) => r.paths.includes("ib")), "a non-banking role in the top 10");
    assert.ok(share(top, /bank|m&a|capital|advisory|summer analyst|summer associate|corporate finance/i) >= 0.7, "titles don't say banking");
  });

  await check("finance intern in SF: interns, near SF, finance titles first", async () => {
    const top = (await search("finance intern san francisco")).slice(0, 10);
    assert.ok(top.every((r) => r.level === "intern"), "a non-intern in the top 10");
    assert.ok(share(top, /financ|bank|capital|invest|fp&a|accounting|treasury|m&a/i) >= 0.7, "titles don't say finance");
  });

  await check("marketing search returns marketing titles", async () => {
    const top = (await search("marketing internship")).slice(0, 10);
    assert.ok(share(top, /market|brand|social|content|communicat|advertis|growth|pr\b/i) >= 0.8, "titles don't say marketing");
  });

  await check("product search returns product titles", async () => {
    const top = (await search("product manager new grad")).slice(0, 5);
    assert.ok(share(top, /product/i) >= 0.8, "titles don't say product");
  });

  await check("scores spread out instead of all tying", async () => {
    const rows = (await search("consulting intern")).slice(0, 40);
    assert.ok(new Set(rows.map((r) => r.fit)).size >= 3, `only ${new Set(rows.map((r) => r.fit)).size} distinct scores in the top 40`);
  });

  const profile = { name: "T", school: "", classYear: "2027", levels: ["new_grad", "entry"], paths: ["corp_strategy", "bizops", "mgmt_consulting", "strat_fin", "corp_dev"],
    showAdjacent: true, cities: ["SF Bay Area", "New York", "Seattle"], remoteOk: true, industries: [], companies: [], needsSponsorship: false, usOnly: true, majors: ["Finance"] } as unknown as Profile;

  await check("feed keeps to the levels and class year picked", async () => {
    const d = await run({ mode: "feed", profile });
    const rows = (d.groups ?? []).flatMap((g) => g.rows);
    assert.ok(rows.length >= 10, `only ${rows.length} feed roles`);
    assert.ok(rows.every((r) => r.level !== "intern"), "an internship in a new grad / entry feed");
    assert.ok(rows.every((r) => !r.classYear || r.classYear === "2027"), "a role for another class year");
  });

  await check("strong matches are in the cities picked", async () => {
    const d = await run({ mode: "feed", profile });
    const strong = d.groups?.find((g) => g.name === "Strong match")?.rows ?? [];
    assert.ok(strong.every((r) => r.region === "Remote" || /san francisco|bay area|palo alto|menlo|mountain view|san jose|sunnyvale|redwood|san mateo|oakland|berkeley|santa clara|cupertino|foster city|burlingame|fremont|milpitas|los gatos|san carlos|emeryville|pleasanton|san bruno|new york|nyc|manhattan|brooklyn|jersey city|hoboken|seattle|bellevue|redmond|kirkland/i.test(`${r.location} ${(r.places ?? []).join(" ")} ${r.url}`)),
      "a strong match outside SF, NYC and Seattle");
    assert.ok(strong.every((r) => !/brooklyn park|brooklyn center/i.test(r.location)), "Brooklyn Park, MN counted as New York");
  });

  await check("year-old postings don't lead", async () => {
    const rows = (await search("strategy")).slice(0, 30);
    const old = rows.filter((r) => (Date.now() - Date.parse((r.firstPosted || r.firstSeen).slice(0, 10))) / 86400000 > 365);
    assert.ok(old.length === 0, `${old.length} roles over a year old in the top 30: ${old.map((r) => r.title).join("; ")}`);
  });

  await check("no junk company names or map coordinates", async () => {
    const rows = (await run({ mode: "search", q: "intern" })).rows.slice(0, 30);
    for (const r of rows) {
      assert.ok(r.company === r.company.trim() && !/career'?s? page|campus recruiting/i.test(r.company), `bad name "${r.company}"`);
      assert.ok(!/-?\d+\.\d{4,}/.test(r.location) && r.location.length <= 80, `bad place "${r.location}"`);
    }
  });

  if (failed) { console.log(`\n${failed} ranking check(s) failed`); process.exit(1); }
  console.log("\nall ranking checks passed");
})();
