"use client";
// "Not interested in X" from the email: hides that company from this student's feed and emails, with Undo.
// Only changes what they see, never anything for anyone else.
import { useEffect, useState } from "react";
import { useHidden } from "@/lib/store";

export default function HideFromLink() {
  const [hidden, setHidden] = useHidden();
  const [done, setDone] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(location.search), slug = q.get("hideco");
    if (!slug || !/^[a-z0-9-]{1,80}$/.test(slug)) return;
    q.delete("hideco");
    history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : ""));
    setHidden((h) => ({ ...h, companies: [...new Set([...(h.companies ?? []), slug])] }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time action from an email link
    setDone(slug);
  }, [setHidden]);
  if (!done) return null;
  const name = done.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <div role="status" className="fixed inset-x-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-[14.5px] text-white shadow-lg">
      <span className="flex-1">Done. {name} won&apos;t show up in your feed or emails.</span>
      <button className="font-semibold underline" onClick={() => { setHidden({ ...hidden, companies: (hidden.companies ?? []).filter((c) => c !== done) }); setDone(""); }}>Undo</button>
      <button aria-label="Close" onClick={() => setDone("")}>✕</button>
    </div>
  );
}
