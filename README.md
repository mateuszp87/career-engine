# career-engine

The data engine for the student recruiting planner. Once a day it reads every company's
public job board and keeps a history of what opened and what closed. That history is what
powers the feed today and predicted openings later.

## What it does

`fetch.py` reads `data/feeds.csv` (one row per company: which job board system it uses and
its board ID), pulls every open posting, and updates the files in `data/`:

| File | What's in it |
|---|---|
| `jobs.csv` | Every posting ever seen, with `first_seen`, `closed_on`, and how many times it came back |
| `tags.csv` | Every open posting tagged with career paths, region (US or not), level, degree, term, class year |
| `student_jobs.csv` | Open intern, new grad, and entry-level roles with those tags, US first, newest first |
| `descriptions/DATE.jsonl.gz` | Full text of each day's new student postings, for AI tagging later |
| `runs.csv` | One line per run: open roles, new, closed, failed feeds |
| `feed_health.csv` | Status of every feed on the latest run. Failed and warning feeds are listed first |

Supported systems: Greenhouse, Lever, Ashby, SmartRecruiters, Rippling, Recruitee, Breezy,
Workable, BambooHR, and Workday. The first nine are public feeds that companies publish for
their own career pages. Workday has no official feed: the fetcher reads the same job list the
public career page loads, 20 postings at a time, once a day.

Federal jobs come from the official USAJOBS search API, in three searches: the student hiring
path, the recent graduates hiring path (Pathways), and open-to-the-public GS-5 to GS-9 roles.
Each job is listed under its agency and keeps its application close date in `closes`. These
searches need two repository secrets, `USAJOBS_API_KEY` (free from developer.usajobs.gov) and
`USAJOBS_EMAIL` (the email the key was issued to). Without them the fetcher skips USAJOBS and
runs everything else.

## Rules it follows

- A posting is marked closed only when its feed loaded fine and the posting is gone. If a
  feed errors, its postings are left alone, so an outage never looks like a wave of closings.
- A posting that disappears and comes back gets `reopened` bumped. Lots of reopens is a
  ghost job signal.
- Workday shows at most 2,000 postings per site. For sites at that cap, the fetcher still
  records new postings but does not mark anything closed, because a posting missing from a
  partial list may still be open. `feed_health.csv` notes which sites these are.
- The `level` column (intern, new_grad, entry) is a keyword guess from the title. It will be
  replaced by AI tagging that reads the full posting.

## Tagging

`tag.py` runs after the fetch. It reads each open posting's title (and department when the
title says nothing) and assigns up to three path IDs from the Career Path Map, plus:

- `region`: US, Non-US, US + Non-US, or Remote. Workday postings listed as "3 Locations" are
  placed using the main location in the posting's link.
- `level`: intern, new_grad, or entry. Senior titles are excluded.
- `degree`: MBA, PhD, Masters, or High school when the title says so, so undergrad roles can
  be shown on their own.
- `term` and `class_year`: from phrases like "Summer 2027" or "Class of 2028".

`eng_other` marks engineering, lab, and technician roles that sit outside the business paths.
It's all rule-based and free. Titles the rules miss are left blank for AI tagging.

## Matching

`match.py` ranks open student roles for one person, using a profile in `profiles/`:

```
python match.py profiles/mateusz.json
```

A profile lists the paths, cities, levels, class year, industries, and companies someone
cares about, plus optional resume text. Each role gets a score and a reason, and lands in one
group:

| Group | What's in it |
|---|---|
| Strong match | A path they picked, in a city they picked |
| Your paths, other cities | A path they picked, elsewhere in the US |
| Worth a look | A path next to theirs on the Career Path Map, or one their resume points to |
| Your companies | Anything else at a company they follow |

Every role also gets a **fit score from 0 to 100%** with its breakdown: path (40), search
words (15), location (15), level and class year (15), eligibility (15), plus up to 5 for a
company or industry you follow. It's fixed rules, so the same role and profile always get the
same number. Eligibility shows partial credit until AI fact extraction reads each posting's
requirements. Add `--query "bizops fintech"` to score against search words.

Roles with the wrong class year drop down the list, repeat postings of the same role are
merged, and each group mixes paths so one kind of job (usually SDR) can't fill it. "Posted
this week" only counts roles that appeared after we started tracking that company.

`data/paths.csv` is the Career Path Map in the form the code reads: path IDs, names,
adjacent paths, and the resume signals for each.

## Planner

The pieces that turn the data into a weekly plan. They run on their own today and plug into
the website once students can connect accounts.

| File | What it does |
|---|---|
| `planner/inbox.py` | Sorts job emails into applied, assessment (HireVue, CodeSignal, and others), interview, rejection, or offer, and pulls out the company, deadline, the sentence the deadline came from, and the link. `gmail_query()` and `graph_search()` build the narrow searches so only job emails are ever fetched. |
| `planner/slots.py` | Finds open time before a deadline from someone's busy times, inside their working hours, with buffers around classes, preferring evenings, never stacking two blocks. |
| `planner/networking.py` | Says when to start networking for each path and company. Uses posting history when there is a past cycle, and `data/seasons.csv` (approximate usual recruiting seasons) until then. It knows the student's class year, so it reports each cycle as upcoming, network now, open now, or passed. |

```
python -m planner.networking profiles/mateusz.json
python tests/test_planner.py
```

## Running it

```
pip install -r requirements.txt
python fetch.py                         # all feeds, today's date
python fetch.py --only "Ramp,Plaid"     # just a few companies
python tag.py                           # tag what's open
```

It runs on its own 3 times a day (about 2:41am, 10:23am, and 5:37pm Pacific) through GitHub Actions
(`.github/workflows/daily-fetch.yml`): fetch, tag, pull job facts, export the website data, load
Supabase, commit. You can also run it by hand from the Actions tab.

| Step | What it does |
|---|---|
| `fetch.py` | Pulls every board. Also reads the years of experience each posting asks for (`data/experience.csv`, lowest number plus the sentence) and saves the text of roles that turn out to be gettable. |
| `tag.py` | Paths, region, level, class year, and a **reach level** per role: `student` (built for students), `open` (no student label, asks 0 to 1 years), `stretch` (2 to 3 years), `reach` (4+ years or MBA/PhD). |
| `tools/extract_facts.py` | Pay and "no sponsorship" by rules, then an overnight Claude Haiku batch for deadline, class year, GPA, work mode, start date, conversion. Every fact keeps its exact sentence; facts whose sentence isn't in the posting are dropped. |
| `tools/export_web.py` | Writes `web/data/*.json` for the website. |
| `tools/load_supabase.py` | Upserts paths, companies, jobs, tags, and facts into Supabase and closes roles that disappeared. |
| `tools/wayback.py` | Weekly (and on demand): reads archived copies of company job boards on the Wayback Machine to see when student roles showed up in past years. Output in `data/history_archive.csv` and `data/history_summary.csv`. |

## Website

`web/` is a Next.js app. Pages: home (this week), setup, feed, search, job, company, path,
tracker, calendar, network. Profiles, tracker, calendar, and contacts are saved in the browser
for the pilot and move to Supabase accounts later.

```
cd web && npm install && npm run dev     # http://localhost:3000
```

Hosted on Vercel with the project's root directory set to `web`. Every push (including the
bot's data commits) redeploys it.

## Adding a company

Add a row to `data/feeds.csv` with the company name, size, industry, path IDs (from the
Career Path Map), the system name exactly as listed above, and the board ID. The board ID is
the last part of the company's job board link, like `ramp` in `jobs.ashbyhq.com/ramp`.

For Workday, the board ID is `host/tenant/site`, taken from the career site's address. For
`https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite` it is
`nvidia.wd5.myworkdayjobs.com/nvidia/NVIDIAExternalCareerSite`.

## Not done yet

- More Workday companies, and custom career sites (Goldman, JPMorgan, McKinsey, Google, and
  others that run their own systems)
- Logins (Supabase auth) so profiles and trackers sync across devices
- Google and Outlook connect: inbox scanning and two-way calendar sync
- Company-specific timing predictions once a full cycle of history exists
