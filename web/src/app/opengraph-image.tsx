import { ImageResponse } from "next/og";
import { Frame, MINT, OG_SIZE, SOFT } from "./og";
import { jobs } from "@/lib/data";

export const alt = "GradRise: every internship and new grad role, straight from company career sites";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 21600;

export default async function Image() {
  const open = jobs().filter((j) => j.reach === "student").length;
  return new ImageResponse(
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5, maxWidth: 1000 }}>Every internship and new grad role, straight from company sites</div>
        <div style={{ fontSize: 32, color: SOFT, maxWidth: 950 }}>Updated twice a day. See which ones are actually realistic for students.</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 16, height: 16, borderRadius: 8, background: MINT }} />
          <span>{open.toLocaleString("en-US")} roles built for students, open right now</span>
        </div>
        <span style={{ color: MINT, fontWeight: 700 }}>gradrise.app</span>
      </div>
    </Frame>,
    size,
  );
}
