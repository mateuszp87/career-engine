"use client";
// Registers the service worker and offers "Install GradRise" where the browser supports it.
// iPhone Safari has no install prompt, so we show the two taps it takes instead.
import { useEffect, useState } from "react";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function useInstall() {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only values, read after mount
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const on = (e: Event) => { e.preventDefault(); setPrompt(e as Prompt); };
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", done); };
  }, []);
  return { prompt, installed, ios };
}

export default function InstallApp({ className = "" }: { className?: string }) {
  const { prompt, installed, ios } = useInstall();
  const [tip, setTip] = useState(false);
  if (installed || (!prompt && !ios)) return null;
  return (
    <div className={className}>
      <button className="btn w-full" onClick={async () => { if (prompt) { await prompt.prompt(); } else setTip(!tip); }}>Install the app</button>
      {tip && <p className="mt-2 text-xs text-muted">In Safari, tap the Share button, then &quot;Add to Home Screen.&quot;</p>}
    </div>
  );
}
