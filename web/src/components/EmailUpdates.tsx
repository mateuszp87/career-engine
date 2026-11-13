"use client";
// Turn the morning email on or off. It only goes to signed-in students, since it needs your email address.
import Link from "next/link";
import { useUser } from "@/lib/auth";
import { useDigest, type DigestFreq } from "@/lib/store";

const OPTS: [DigestFreq, string][] = [["daily", "Every morning"], ["weekly", "Mondays"], ["off", "Off"]];

export default function EmailUpdates({ compact = false }: { compact?: boolean }) {
  const { user, enabled, ready } = useUser();
  const [d, setD] = useDigest();
  if (!enabled || !ready) return null;
  // On the feed: ask once, then get out of the way
  if (compact && (d.asked || d.freq)) return null;
  const pick = (freq: DigestFreq) => setD({ freq, asked: true });

  return (
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2>Morning email</h2>
          <p className="mt-0.5 max-w-xl text-sm text-muted">New roles that match you, saved roles about to close, and what&apos;s on for today: apply days, interviews, follow-ups. Skipped on days with nothing new.</p>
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
      {user && d.freq && d.freq !== "off" && <p className="text-xs text-muted">Goes to {user.email}. Every email has a one-click unsubscribe.</p>}
    </section>
  );
}
