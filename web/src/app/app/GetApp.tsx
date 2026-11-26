"use client";
// One place to put GradRise on any device. Where the browser can install it directly we show one button;
// everywhere else, the exact taps for that device.
import { useEffect, useState } from "react";
import { useInstall } from "@/components/InstallApp";
import { Mark } from "@/components/Nav";
import PageHeader from "@/components/PageHeader";

type Device = "ios" | "android" | "mac" | "windows";
const DEVICES: { id: Device; name: string; with: string; steps: string[] }[] = [
  { id: "ios", name: "iPhone and iPad", with: "Safari", steps: ["Open gradrise.app in Safari.", "Tap the Share button at the bottom of the screen.", "Tap Add to Home Screen, then Add."] },
  { id: "android", name: "Android", with: "Chrome", steps: ["Open gradrise.app in Chrome.", "Tap the three dots at the top right.", "Tap Install app, or Add to Home screen."] },
  { id: "mac", name: "Mac", with: "Safari or Chrome", steps: ["Safari: open gradrise.app, then choose File, Add to Dock.", "Chrome: click the install icon at the right of the address bar.", "GradRise now opens from your Dock in its own window."] },
  { id: "windows", name: "Windows", with: "Edge or Chrome", steps: ["Open gradrise.app in Edge or Chrome.", "Click the install icon at the right of the address bar.", "Choose Install. Pin it to your taskbar if you like."] },
];
const ICON: Record<Device, string> = {
  ios: "M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM10.5 18.5h3",
  android: "M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM12 5.5v.01",
  mac: "M5 5h14v10.5H5zM2.5 19h19",
  windows: "M3.5 4.5h17v11.5h-17zM9 20h6M12 16v4",
};

function detect(): Device | null {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/android/i.test(ua)) return "android";
  if (/macintosh/i.test(ua)) return "mac";
  if (/windows/i.test(ua)) return "windows";
  return null;
}

export default function GetApp() {
  const { prompt, installed } = useInstall();
  const [mine, setMine] = useState<Device | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the device is only known in the browser
  useEffect(() => { setMine(detect()); }, []);
  const order = mine ? [...DEVICES.filter((d) => d.id === mine), ...DEVICES.filter((d) => d.id !== mine)] : DEVICES;

  return (
    <div>
      <PageHeader title="Get the app" sub="GradRise on your phone and your computer. It opens in its own window, stays signed in, and keeps your tracker and calendar in sync." />

      <section className="match flex flex-wrap items-center gap-5 rounded-[20px] p-6 sm:p-8">
        <Mark className="h-20 w-20 shrink-0" />
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="!text-[24px]">{installed ? "GradRise is installed on this device." : "Install GradRise on this device"}</h2>
          <p className="mt-1.5 text-[16px] opacity-85">
            {installed ? "Open it from your home screen or Dock. The steps for your other devices are listed here."
              : prompt ? "One click. No store, no download to manage, and it updates itself."
              : "Follow the steps for your device. It takes under a minute, and it updates itself."}
          </p>
        </div>
        {prompt && !installed && <button className="rounded-xl bg-pop px-7 py-3 text-[16.5px] font-bold text-pop-ink hover:brightness-95" onClick={() => prompt.prompt()}>Install GradRise</button>}
      </section>

      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
        {order.map((d) => (
          <section key={d.id} className={`panel p-6 ${d.id === mine ? "!border-accent" : ""}`}>
            <div className="flex items-center gap-3.5">
              <span className="icon-chip h-12 w-12 !rounded-xl"><svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[d.id]} /></svg></span>
              <div className="min-w-0 flex-1">
                <h2>{d.name}</h2>
                <p className="text-[14.5px] text-muted">Using {d.with}</p>
              </div>
              {d.id === mine && <span className="chip chip-on font-semibold">This device</span>}
            </div>
            <ol className="mt-4 space-y-3">
              {d.steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-[16px]"><span className="tabular grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sunk text-[14px] font-bold">{i + 1}</span><span className="pt-px">{s}</span></li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <p className="mt-6 max-w-2xl text-[15px] text-muted">GradRise installs from your browser, so it is not listed in the App Store or Google Play. Already installed and seeing an old icon? Remove it and add it again.</p>
    </div>
  );
}
