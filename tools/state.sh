#!/usr/bin/env bash
# Big job files live in a GitHub Release ("data"), not in git history, so the repo stops growing with every fetch
# and no file ever hits GitHub's 100 MB limit. Git only keeps two tiny pointer files naming the current copies:
#   data/state-version.txt  -> the crawl state (all roles, tags, descriptions, facts)
#   web/data-version.txt    -> what the website serves (jobs, companies, descriptions)
#
#   tools/state.sh restore   download the current copies into the working tree (does nothing before the first save)
#   tools/state.sh save      pack and upload fresh copies, write the pointers, stop tracking the big files in git
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="${GITHUB_REPOSITORY:-mateuszp87/career-engine}"
TAG=data
BASE="https://github.com/$REPO/releases/download/$TAG"

# What moves out of git. Anything else in data/ stays committed (hand-edited lists, crawl progress, settings).
STATE_PATHS=(data/jobs data/tags.csv data/descriptions data/job_facts.csv data/student_jobs.csv data/experience.csv data/facts_state.json data/feed_health.csv data/experience_version.txt)
SITE_PATHS=(jobs.json.gz desc companies.json stats.json)   # inside web/data

fetch() { # url dest: three tries, then fail loudly
  for i in 1 2 3; do curl -fsSL --retry 3 -o "$2" "$1" && return 0; sleep 5; done
  echo "Couldn't download $1" >&2; return 1
}

restore() {
  if [ -s data/state-version.txt ]; then
    name=$(cat data/state-version.txt)
    echo "Restoring crawl state $name"
    fetch "$BASE/$name" /tmp/state.tgz && tar -xzf /tmp/state.tgz && rm -f /tmp/state.tgz
  else echo "No crawl state pointer yet: using the files in the checkout"; fi
  if [ -s web/data-version.txt ]; then
    name=$(cat web/data-version.txt)
    echo "Restoring site data $name"
    fetch "$BASE/$name" /tmp/site.tgz && tar -xzf /tmp/site.tgz -C web && rm -f /tmp/site.tgz
  fi
}

save() {
  stamp="$(date -u +%Y%m%d-%H%M)-${GITHUB_RUN_ID:-local}"
  existing=(); for p in "${STATE_PATHS[@]}"; do [ -e "$p" ] && existing+=("$p"); done
  site=(); for p in "${SITE_PATHS[@]}"; do [ -e "web/data/$p" ] && site+=("$p"); done
  tar -czf "/tmp/state-$stamp.tgz" "${existing[@]}"
  # The site copy unpacks into web/ (as data/...), so the Vercel build can fetch it the same way
  (cd web && tar -czf "/tmp/site-$stamp.tgz" $(printf 'data/%s ' "${site[@]}"))
  gh api "repos/$REPO/releases/tags/$TAG" >/dev/null 2>&1 || gh release create "$TAG" --repo "$REPO" --title "Data storage (automatic)" \
    --notes "Job data the daily fetch keeps here instead of in git history. Updated automatically; nothing to do here." --prerelease --latest=false
  gh release upload "$TAG" "/tmp/state-$stamp.tgz" "/tmp/site-$stamp.tgz" --repo "$REPO"
  echo "state-$stamp.tgz" > data/state-version.txt
  echo "site-$stamp.tgz" > web/data-version.txt
  ls -la "/tmp/state-$stamp.tgz" "/tmp/site-$stamp.tgz" | awk '{printf "uploaded %s (%.0f MB)\n", $9, $5/1048576}'
  # Keep the newest 6 of each so a deploy that's still building can finish; delete older ones
  gh api "repos/$REPO/releases/tags/$TAG" --jq '.assets[] | [.id, .name, .created_at] | @tsv' | sort -t$'\t' -k3 -r |
    awk -F'\t' '{split($2, a, "-"); k=a[1]; n[k]++; if (n[k] > 6) print $1}' |
    while read -r id; do gh api -X DELETE "repos/$REPO/releases/assets/$id" >/dev/null && echo "removed old copy $id"; done
  # Stop tracking the big files (first save only), and keep git ignoring them
  for p in "${STATE_PATHS[@]}" $(printf 'web/data/%s ' "${SITE_PATHS[@]}"); do
    grep -qxF "/$p" .gitignore || echo "/$p" >> .gitignore
    git rm -r -q --cached --ignore-unmatch "$p"
  done
  rm -f /tmp/state-*.tgz /tmp/site-*.tgz
}

case "${1:-}" in restore) restore ;; save) save ;; *) echo "usage: tools/state.sh restore|save"; exit 2 ;; esac
