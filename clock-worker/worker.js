// GradRise's on-time clock: starts the GitHub job fetch at its scheduled time, because GitHub's own timer often
// starts it hours late. Needs one secret, GH_DISPATCH_TOKEN: a GitHub fine-grained token for
// mateuszp87/career-engine with "Actions: Read and write" and nothing else. If this ever stops, GitHub's own
// timer still runs the fetch, just later. The fetch skips itself if one already ran in the last 5 hours.
const REPO = "mateuszp87/career-engine";

async function start(full) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/daily-fetch.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${globalThis.TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "gradrise-clock", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ ref: "main", inputs: { full: full ? "1" : "0", from_clock: "1" } }),
  });
  return r.status; // 204 means GitHub accepted it
}

export default {
  async scheduled(event, env) {
    if (!env.GH_DISPATCH_TOKEN) { console.log("GH_DISPATCH_TOKEN isn't set, so GitHub's own timer runs the fetch"); return; }
    globalThis.TOKEN = env.GH_DISPATCH_TOKEN;
    const full = event.cron === "7 15 * * *";
    console.log(`starting the ${full ? "full" : "quick"} job fetch: GitHub answered ${await start(full)}`);
  },
  async fetch() {
    return new Response("GradRise clock: starts the job fetch on time. Nothing to see here.\n", { headers: { "content-type": "text/plain" } });
  },
};
