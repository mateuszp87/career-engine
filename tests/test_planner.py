"""Tests for the inbox scanner, slot finder, and networking windows.

    python -m pytest tests -q        (or: python tests/test_planner.py)

Sample emails are written in the style job systems use, with made-up names.
"""
import os, sys
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from planner.inbox import classify, find_deadline, gmail_query
from planner.slots import find_slot
from planner.networking import windows

R = date(2026, 11, 11)  # day the emails "arrived"
CO = ["Ramp", "Adyen", "Plaid", "Whatnot", "Bain & Company", "Goldman Sachs"]


def test_hirevue_with_date():
    e = classify(sender="noreply@hirevue.com", sender_name="Adyen Recruiting",
                 subject="Adyen: Your video interview invitation",
                 body="Hi Sam,\nThanks for your interest in Adyen. Please complete your HireVue interview by "
                      "Friday, November 14, 2026 at 11:59 PM PT.\nStart here: https://app.hirevue.com/i/abc123\n",
                 received=R, known_companies=CO)
    assert e["type"] == "assessment" and e["company"] == "Adyen"
    assert e["deadline"] == "2026-11-14" and "November 14" in e["evidence"]
    assert e["link"].startswith("https://app.hirevue.com") and e["tracker_status"] == "Online assessment"


def test_assessment_within_days():
    e = classify(sender="no-reply@codesignal.com", subject="Ramp invited you to a coding assessment",
                 body="You have been invited to complete the General Coding Assessment. "
                      "Please complete it within 5 days of receiving this email.", received=R, known_companies=CO)
    assert e["type"] == "assessment" and e["company"] == "Ramp" and e["deadline"] == "2026-11-16"


def test_interview_invite():
    e = classify(sender="ashby@ashbyhq.com", sender_name="Whatnot", subject="Next steps with Whatnot",
                 body="We'd love to schedule a 30 minute phone screen. Please share your availability here: "
                      "https://calendly.com/whatnot-recruiting/30min", received=R, known_companies=CO)
    assert e["type"] == "interview" and e["company"] == "Whatnot" and "calendly" in e["link"]


def test_application_received():
    e = classify(sender="no-reply@us.greenhouse-mail.io", sender_name="Plaid",
                 subject="Thank you for applying to Plaid",
                 body="We have received your application for New Business Associate.", received=R, known_companies=CO)
    assert e["type"] == "applied" and e["company"] == "Plaid" and e["tracker_status"] == "Applied"


def test_rejection_beats_interview_words():
    e = classify(sender="noreply@myworkday.com", sender_name="Goldman Sachs Careers",
                 subject="Update on your application",
                 body="Thank you for taking the time to interview. Unfortunately, we have decided to move forward "
                      "with other candidates.", received=R, known_companies=CO)
    assert e["type"] == "rejection" and e["company"] == "Goldman Sachs"


def test_offer():
    e = classify(sender="recruiting@bain.com", sender_name="Bain & Company", subject="Your offer from Bain",
                 body="We are delighted to extend you an offer to join as an Associate Consultant. "
                      "Please respond by December 1.", received=R, known_companies=CO)
    assert e["type"] == "offer" and e["company"] == "Bain & Company" and e["deadline"] == "2026-12-01"


def test_ignores_non_job_email():
    assert classify(sender="deals@store.com", subject="50% off this weekend", body="Shop now") is None
    assert classify(sender="friend@gmail.com", subject="dinner friday?", body="are you free") is None


def test_year_rollover():
    d, _ = find_deadline("Please complete this by January 5.", date(2026, 12, 20))
    assert d == date(2027, 1, 5)


def test_gmail_query_is_narrow():
    q = gmail_query()
    assert "from:hirevue.com" in q and "newer_than:30d" in q and "-category:promotions" in q


PT = timezone(timedelta(hours=-8))


def dt(day, h, m=0):
    return datetime(2026, 11, day, h, m, tzinfo=PT)


def classes():
    """Mon to Thu classes 10-11:50 and 14-15:20, Wed 18-21 work shift, Fri busy afternoon."""
    busy = []
    for d in (16, 17, 18, 19):  # Mon Nov 16 to Thu Nov 19
        busy += [(dt(d, 10), dt(d, 11, 50)), (dt(d, 14), dt(d, 15, 20))]
    busy.append((dt(18, 18), dt(18, 21)))
    busy.append((dt(20, 12), dt(20, 17)))
    return busy


def test_slot_avoids_classes_and_prefers_evening():
    now = dt(16, 8)
    s, e = find_slot(classes(), 45, not_after=dt(20, 23), now=now, lead_days=2)
    assert e - s == timedelta(minutes=45)
    for bs, be in classes():
        assert e <= bs - timedelta(minutes=10) or s >= be + timedelta(minutes=10)
    assert s.date() <= date(2026, 11, 18) and s.hour >= 17  # 2 days before the deadline, in the evening


def test_slot_skips_busy_evening():
    now = dt(18, 16)  # Wednesday afternoon; Wednesday evening is a work shift
    s, e = find_slot(classes(), 60, not_after=dt(19, 23), now=now)
    assert not (s < dt(18, 21, 10) and e > dt(18, 17, 50))


def test_two_blocks_dont_stack():
    now = dt(16, 8)
    a = find_slot(classes(), 45, not_after=dt(20, 23), now=now)
    b = find_slot(classes(), 45, not_after=dt(20, 23), now=now, taken=[a])
    assert b[0] >= a[1] or b[1] <= a[0]


def test_no_room_returns_none():
    now = dt(16, 21, 50)
    assert find_slot(classes(), 120, not_after=dt(16, 23), now=now) is None


def test_networking_windows_from_seasons():
    prof = {"paths": ["mgmt_consulting", "ib", "sales_dev"], "levels": ["intern"], "companies": []}
    ws = windows(prof, today=date(2026, 7, 1), history={})
    who = {w["who"]: w for w in ws}
    assert "mgmt_consulting roles" in who and who["mgmt_consulting roles"]["opens"] == "2026-09-01"
    assert who["mgmt_consulting roles"]["network_from"] == "2026-07-21"
    assert "sales_dev roles" not in who  # year-round paths get no window


def test_networking_history_beats_season():
    prof = {"paths": ["bizops"], "levels": ["new_grad"], "companies": ["Ramp"]}
    ws = windows(prof, today=date(2026, 7, 1), history={("Ramp", "bizops", "new_grad"): (8, 15)})
    ramp = next(w for w in ws if w["who"] == "Ramp")
    assert ramp["opens"] == "2026-08-15" and ramp["source"] == "posting history"
    assert ramp["network_from"] == "2026-07-04"
    season = next(w for w in ws if w["who"] == "bizops roles")
    assert season["network_from"] == "2026-07-01" and season.get("starts_now")  # window already open


def test_class_year_picks_the_right_cycle():
    prof = {"paths": ["bizops", "mgmt_consulting", "ib"], "levels": ["new_grad"], "class_year": "2027", "companies": []}
    ws = {w["who"]: w for w in windows(prof, today=date(2026, 11, 11), history={})}
    assert ws["bizops roles"]["opens"] == "2026-08-01" and ws["bizops roles"]["status"] == "open now"
    assert ws["mgmt_consulting roles"]["status"] == "passed"  # Jul to Sep 2026 cycle is over
    prof["levels"] = ["intern"]
    prof["class_year"] = "2029"
    ws = {w["who"]: w for w in windows(prof, today=date(2026, 11, 11), history={})}
    assert ws["ib roles"]["opens"] == "2027-01-01" and ws["ib roles"]["status"] == "upcoming"
    # class of 2029 interns for summer 2028; consulting recruits that in fall 2027
    assert ws["mgmt_consulting roles"]["opens"] == "2027-09-01" and ws["mgmt_consulting roles"]["status"] == "upcoming"


def test_within_business_days():
    d, _ = find_deadline("Please submit within 3 business days.", R)
    assert d == R + timedelta(days=4), d


# ---------- experience and reach levels ----------
def test_years_required_takes_the_lowest_number():
    from fetch import years_required
    assert years_required("Requires 2+ years of relevant work experience.")[0] == 2
    assert years_required("0-2 years of experience in consulting")[0] == 0
    assert years_required("5+ yrs experience. 3 years of SQL experience preferred.")[0] == 3
    assert years_required("Graduating in 2027 with a BA") is None
    assert years_required("Founded 15 years ago") is None


def test_reach_levels():
    from tag import reach_of
    assert reach_of("new_grad", "Analyst, New Grad", "", None) == "student"
    assert reach_of("new_grad", "Analyst, New Grad", "", 3) == "stretch"
    assert reach_of("", "Business Operations Analyst", "", 1) == "open"
    assert reach_of("", "Business Operations Analyst", "", 2) == "stretch"
    assert reach_of("", "Business Operations Analyst", "", None) == ""
    assert reach_of("", "Senior Strategy Manager", "", 1) == ""
    assert reach_of("intern", "MBA Summer Associate", "MBA", None) == "reach"


def test_new_grad_titles_with_class_years():
    from tag import level_of
    assert level_of("Strategy & Operations Analyst - Summer 2027 Graduates") == "new_grad"
    assert level_of("Analyst (2027 Start)") == "new_grad"
    assert level_of("Senior Manager, Strategy") == ""


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            try:
                fn()
                print("ok  ", name)
            except Exception as ex:
                fails += 1
                print("FAIL", name, repr(ex))
    sys.exit(1 if fails else 0)
