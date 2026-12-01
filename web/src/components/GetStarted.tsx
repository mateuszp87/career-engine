"use client";
// First-visit guide on Home: the five things that make GradRise worth coming back to, ticked off as they happen.
// It goes away when everything is done, or when the student closes it.
import Link from "next/link";
import { useInstall } from "@/components/InstallApp";
import { Icon, type IconName } from "@/components/PageHeader";
import { useApps, useBlockSettings, useGuide, useResumeText } from "@/lib/store";

export default function GetStarted() {
  const [apps] = useApps();
  const [resume] = useResumeText();
  const [blocks] = useBlockSettings();
  const { installed } = useInstall();
  const [guide, setGuide, ready] = useGuide();

  const steps: { icon: IconName; title: string; text: string; href: string; cta: string; done: boolean; onGo?: () => void }[] = [
    { icon: "sliders", title: "Set up your search", text: "Paths, cities and class year.", href: "/onboarding", cta: "Edit", done: true },
    { icon: "bookmark", title: "Save 3 roles", text: apps.length ? `${Math.min(apps.length, 3)} of 3 saved. Deadlines go on your calendar.` : "Their deadlines go on your calendar.", href: "/feed", cta: "Find roles", done: apps.length >= 3 },
    { icon: "doc", title: "Grade your resume", text: "A score, and the exact lines to fix.", href: "/resume", cta: "Upload it", done: !!resume },
    { icon: "calendar", title: "Turn on work blocks", text: "Calendar invites to apply and follow up.", href: "/calendar?tab=settings#work-blocks", cta: "Turn on", done: !!blocks.on },
    { icon: "bolt", title: "Get the app", text: "On your phone and your laptop.", href: "/app", cta: "Install", done: installed || !!guide.app, onGo: () => setGuide({ ...guide, app: true }) },
  ];
  const done = steps.filter((s) => s.done).length;
  if (!ready || guide.hide || done === steps.length) return null;

  return (
    <section className="panel mb-6 overflow-hidden" aria-label="Get set up">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pt-5">
        <h2 className="flex-1">Get set up</h2>
        <span className="tabular text-[15px] font-semibold text-muted">{done} of {steps.length} done</span>
        <button onClick={() => setGuide({ ...guide, hide: true })} aria-label="Hide this guide" className="grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-sunk hover:text-ink">✕</button>
      </div>
      <div className="mx-5 mt-3 h-2 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ol className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 mt-5 border-t border-line xl:grid-cols-5">
        {steps.map((s) => (
          <li key={s.title} className="flex items-start gap-3 bg-card p-4 xl:flex-col xl:gap-2.5">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${s.done ? "bg-good text-white" : "icon-chip"}`}><Icon name={s.done ? "check" : s.icon} className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <div className={`text-[16px] font-bold ${s.done ? "text-muted line-through decoration-1" : ""}`}>{s.title}</div>
              <p className="mt-0.5 text-[14.5px] leading-snug text-muted">{s.text}</p>
            </div>
            {!s.done && <Link href={s.href} onClick={s.onGo} className="btn shrink-0 !px-3.5 !py-1.5 !text-[14.5px] xl:mt-auto">{s.cta}</Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
