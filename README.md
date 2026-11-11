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
| `student_jobs.csv` | Open intern, new grad, and entry-level roles, newest first |
| `descriptions/DATE.jsonl.gz` | Full text of each day's new student postings, for AI tagging later |
| `runs.csv` | One line per run: open roles, new, closed, failed feeds |
| `feed_health.csv` | Status of every feed on the latest run. Failed and warning feeds are listed first |

Supported systems: Greenhouse, Lever, Ashby, SmartRecruiters, Rippling, Recruitee, Breezy,
Workable, BambooHR. All are public feeds that companies publish for their own career pages.

## Rules it follows

- A posting is marked closed only when its feed loaded fine and the posting is gone. If a
  feed errors, its postings are left alone, so an outage never looks like a wave of closings.
- A posting that disappears and comes back gets `reopened` bumped. Lots of reopens is a
  ghost job signal.
- The `level` column (intern, new_grad, entry) is a keyword guess from the title. It will be
  replaced by AI tagging that reads the full posting.

## Running it

```
pip install -r requirements.txt
python fetch.py                         # all feeds, today's date
python fetch.py --only "Ramp,Plaid"     # just a few companies
```

It runs on its own every morning through GitHub Actions (`.github/workflows/daily-fetch.yml`)
and commits the updated data. You can also run it by hand from the Actions tab.

## Adding a company

Add a row to `data/feeds.csv` with the company name, size, industry, path IDs (from the
Career Path Map), the system name exactly as listed above, and the board ID. The board ID is
the last part of the company's job board link, like `ramp` in `jobs.ashbyhq.com/ramp`.

## Not done yet

- Workday and custom career sites (most banks, consulting firms, and big tech)
- USAJOBS for federal roles
- AI tagging for path, level, term, class year, and sponsorship
- Moving the data into a real database (Supabase) once the app needs it
