import { ImageResponse } from "next/og";
import { Frame, HEAD, MINT, OG_SIZE, SOFT, ogFonts } from "./og";
import { jobs } from "@/lib/data";

export const alt = "GradRise: internships and new grad jobs, straight from the source";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 21600;

export default async function Image() {
  const open = jobs().filter((j) => j.reach === "student").length;
  return new ImageResponse(
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        <div style={{ fontSize: 78, fontWeight: 800, fontFamily: HEAD, lineHeight: 1.06, letterSpacing: -0.5, maxWidth: 1000 }}>Internships and new grad jobs straight from the source</div>
        <div style={{ fontSize: 30, lineHeight: 1.35, color: SOFT, opacity: 0.8, maxWidth: 900 }}>Student roles from 5,000+ company career sites, with how realistic each one is for you and when to apply.</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, color: SOFT, opacity: 0.8, fontSize: 26 }}>
          <div style={{ width: 14, height: 14, borderRadius: 7, background: MINT }} />
          <span>{open.toLocaleString("en-US")} open right now</span>
        </div>
        <span style={{ color: MINT, fontWeight: 700, fontFamily: HEAD }}>gradrise.app</span>
      </div>
    </Frame>,
    { ...size, fonts: ogFonts() },
  );
}
