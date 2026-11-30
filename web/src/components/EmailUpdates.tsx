"use client";
// The GradRise email: how often, and what goes in it. Only for signed-in students, since it needs your address.
import Link from "next/link";
import { useUser } from "@/lib/auth";
import { useDigest, type DigestFreq, type DigestSection } from "@/lib/store";

const OPTS: [DigestFreq, string][] = [["daily", "Every morning"], ["weekly", "Mondays"], ["off", "Off"]];
const SECTIONS: [DigestSection, string, string][] = [
  ["new", "New roles for you", "Posted since your last email, from your paths and cities"],
  ["closing", "Saved roles closing soon", "Ones you saved but haven't applied to"],
  ["today", "Today on your calendar", "Apply days, interviews, follow-ups"],
  ["timeline", "Coming up on your calendar", "The next two weeks of recruiting steps, Mondays and Thursdays"],
  ["big", "Big firms this week", "Mondays only"],
  ["soon", "Companies you follow opening soon", "Mondays only"],
];

export default function EmailUpdates({ compact = false }: { compact?: boolean }) {
  const { user, enabled, ready } = useUser();
  const [d, setD] = useDigest();
  if (!enabled || !ready) return null;
  // On the feed: ask once, then get out of the way
  if (compact && (d.asked || d.freq)) return null;
  const pick = (freq: DigestFreq) => setD({ ...d, freq, asked: true });
  const skip = new Set(d.skip ?? []);
  const flip = (k: DigestSection) => { const next = new Set(skip); if (next.has(k)) next.delete(k); else next.add(k); if (next.size < SECTIONS.length) setD({ ...d, skip: [...next] }); };
  const on = user && d.freq && d.freq !== "off";

  return (
    <section className="panel space-y-3 p-5" id="email">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2>GradRise email</h2>
          <p className="mt-0.5 max-w-xl text-sm text-muted">New roles that match you, saved roles about to close, and what&apos;s on your calendar. Skipped on days with nothing new. Anything you take off your calendar stays out of it.</p>
        </div>
        {compact && <button className="text-sm text-muted hover:text-ink" onClick={() => setD({ ...d, asked: true })}>Not now</button>}
      </div>
      {user ? (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How often">
          {OPTS.map(([f, label]) => (
            <button key={f} role="radio" aria-checked={(d.freq ?? "off") === f} className={`chip !px-3 !py-1.5 !text-sm ${(d.freq ?? "off") === f ? "chip-on" : ""}`} onClick={() => pick(f)}>{label}</button>
          ))}
        </div>
      ) : (
        <Link href="/account" className="btn btn-primary">Sign in to get it</Link>
      )}
      {on && !compact && (
        <div className="border-t border-line pt-3">
          <div className="text-sm font-semibold">What goes in it</div>
          <ul className="mt-2 space-y-1">
            {SECTIONS.map(([k, label, sub]) => (
              <li key={k}>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg px-1 py-1.5 hover:bg-sunk">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={!skip.has(k)} onChange={() => flip(k)} />
                  <span><span className="block text-[15px]">{label}</span><span className="block text-[13px] text-muted">{sub}</span></span>
                </label>
              </li>
            ))}
          </ul>
          {!skip.has("new") && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">New roles per email</span>
              {[3, 5, 8].map((n) => <button key={n} className={`chip !px-3 !py-1 !text-sm ${(d.max ?? 8) === n ? "chip-on" : ""}`} aria-pressed={(d.max ?? 8) === n} onClick={() => setD({ ...d, max: n })}>Up to {n}</button>)}
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Every calendar item in the email has a Move or remove link. Goes to {user.email}, with a one-click unsubscribe at the bottom.</p>
        </div>
      )}
    </section>
  );
}
