import type { ReactNode } from "react";

// Line icons used across page headers, stat tiles and section titles
export const ICONS = {
  home: "M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z",
  star: "M12 3.5l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z",
  search: "M11 18.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm9.5 2-4.2-4.2",
  building: "M4 20.5V6l6-2.5v17M10 20.5V9l10 3.5v8M7 9v.01M7 12.5v.01M7 16v.01M14 14v.01M17 15v.01M2.5 20.5h19",
  board: "M4.5 4.5h4v15h-4zM10 4.5h4v10h-4zM15.5 4.5h4v6h-4z",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6",
  calendar: "M4 5.5h16v14.5H4zM4 10h16M8.5 3v4M15.5 3v4",
  bookmark: "M6.5 4h11v16.5l-5.5-4-5.5 4z",
  send: "M4 12l16-8-6 16-2.5-6.5z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2",
  chat: "M4 5h16v11H9l-5 4z",
  trophy: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 13v4M8.5 20h7",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0",
  mail: "M3.5 6h17v12.5h-17zM3.5 7l8.5 6.5L20.5 7",
  bolt: "M13 3 5 13.5h6L10 21l8.5-11H12z",
  pin: "M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  check: "M5 12.5l4.5 4.5L19 7.5",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name]} /></svg>;
}

// Small heading with an icon, for cards
export function CardTitle({ icon, children, right }: { icon: IconName; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5"><span className="icon-chip h-8 w-8"><Icon name={icon} className="h-[17px] w-[17px]" /></span>{children}</h2>
      {right}
    </div>
  );
}

// A number with a label and an icon, for the colored header
export function Stat({ icon, n, label, href }: { icon: IconName; n: ReactNode; label: string; href?: string }) {
  const inner = (
    <>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-pop text-pop-ink"><Icon name={icon} className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0"><span className="tabular block text-[22px] font-bold leading-none">{n}</span><span className="mt-1 block truncate text-[12.5px] opacity-80">{label}</span></span>
    </>
  );
  return href ? <a href={href} className="tile flex items-center gap-3 p-3 hover:brightness-110">{inner}</a> : <div className="tile flex items-center gap-3 p-3">{inner}</div>;
}

// The colored header every page opens with
export default function PageHeader({ title, sub, eyebrow, actions, children }: { title: ReactNode; sub?: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="band -mt-5 mb-6 pb-7 pt-6 lg:-mt-6 lg:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-[13px] font-semibold opacity-80">{eyebrow}</p>}
          <h1>{title}</h1>
          {sub && <p className="mt-1 max-w-2xl text-[14.5px] opacity-80">{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 text-ink">{actions}</div>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </header>
  );
}
