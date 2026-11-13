"use client";
// Dresses the site in the student's school colors once they've picked a school we know.
// The built CSS is also kept in localStorage so the next page load applies it before first paint.
import { useEffect } from "react";
import { schoolColors, themeCSS } from "@/lib/schools";
import { useProfile } from "@/lib/store";

export default function SchoolTheme() {
  const [profile, , ready] = useProfile();
  useEffect(() => {
    if (!ready) return;
    const c = profile && profile.schoolColors !== false ? schoolColors(profile.school) : null;
    const css = c ? themeCSS(c[0], c[1]) : "";
    let el = document.getElementById("school-theme");
    if (!el) { el = document.createElement("style"); el.id = "school-theme"; document.head.appendChild(el); }
    el.textContent = css;
    try { if (css) localStorage.setItem("ce.themecss", css); else localStorage.removeItem("ce.themecss"); } catch { /* private mode: colors still apply for this visit */ }
  }, [profile, ready]);
  return null;
}
