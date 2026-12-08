// Runs before every build. The site's job files live in the repo's "data" GitHub Release (not in git history),
// and web/data-version.txt names the current copy. Download and unpack it into web/data.
// Before the first copy exists (no pointer file), the files already in the checkout are used.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const pointer = new URL("../data-version.txt", import.meta.url);
if (!existsSync(pointer)) { console.log("get-data: no pointer yet, using the checked-in files"); process.exit(0); }
const name = readFileSync(pointer, "utf8").trim();
const have = new URL("../data/.version", import.meta.url);
if (existsSync(have) && readFileSync(have, "utf8").trim() === name && existsSync(new URL("../data/jobs.json.gz", import.meta.url))) {
  console.log(`get-data: already have ${name}`); process.exit(0);
}
const repo = process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : "mateuszp87/career-engine";
const url = `https://github.com/${repo}/releases/download/data/${name}`;
const dir = new URL("..", import.meta.url).pathname;
for (let i = 1; i <= 4; i++) {
  try {
    execSync(`curl -fsSL --retry 3 "${url}" | tar -xzf - -C "${dir}"`, { stdio: "inherit", shell: "/bin/bash" });
    writeFileSync(have, name);
    console.log(`get-data: unpacked ${name}`);
    process.exit(0);
  } catch { console.log(`get-data: try ${i} failed`); execSync("sleep 5"); }
}
console.error(`get-data: couldn't download ${url}. The build stops here so the live site keeps its current data.`);
process.exit(1);
