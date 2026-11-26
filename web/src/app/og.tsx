// Shared pieces for the link preview cards (what shows when a GradRise link is pasted into iMessage,
// GroupMe, Slack or LinkedIn). 1200x630, the size every app expects.
import fs from "node:fs";
import path from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };
export const NAVY = "#0D1846", MINT = "#3DF0C0", SOFT = "#C9D2F2";

// The site's own fonts (Plus Jakarta Sans for headings, Inter for text), kept as files in web/og-fonts
let fonts: { name: string; data: Buffer; weight: 400 | 500 | 700 | 800; style: "normal" }[] | null = null;
export function ogFonts() {
  if (!fonts) {
    const f = (n: string) => fs.readFileSync(path.join(process.cwd(), "og-fonts", n));
    fonts = [
      { name: "Jakarta", data: f("plus-jakarta-sans-latin-800-normal.woff"), weight: 800, style: "normal" },
      { name: "Jakarta", data: f("plus-jakarta-sans-latin-700-normal.woff"), weight: 700, style: "normal" },
      { name: "Inter", data: f("inter-latin-400-normal.woff"), weight: 400, style: "normal" },
      { name: "Inter", data: f("inter-latin-500-normal.woff"), weight: 500, style: "normal" },
    ];
  }
  return fonts;
}
export const HEAD = "Jakarta";

let logo = "";
export function logoSrc() {
  if (!logo) logo = "data:image/svg+xml;base64," + fs.readFileSync(path.join(process.cwd(), "public", "icon.svg")).toString("base64");
  return logo;
}

export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px",
      background: `radial-gradient(circle at 88% 8%, rgba(61,240,192,.28), rgba(61,240,192,0) 45%), linear-gradient(135deg, #1B2A9E 0%, ${NAVY} 60%, #070B2B 100%)`, color: "#fff", fontFamily: "Inter" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc()} width={64} height={64} alt="" />
        <div style={{ display: "flex", fontSize: 40, fontWeight: 800, fontFamily: HEAD }}><span>Grad</span><span style={{ color: MINT }}>Rise</span></div>
      </div>
      {children}
    </div>
  );
}
