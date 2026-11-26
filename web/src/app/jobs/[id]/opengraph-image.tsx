// The card that shows when someone sends a job link to a friend: the role, the company, where, and how realistic it is.
import { ImageResponse } from "next/og";
import { Frame, HEAD, MINT, OG_SIZE, SOFT, ogFonts } from "../../og";
import { jobById } from "@/lib/data";
import { REACH } from "@/lib/types";

export const alt = "A role on GradRise";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 21600;

const REACH_BG: Record<string, string> = { student: "#3DF0C0", open: "#8EC5FF", stretch: "#FFC861", reach: "#FF9A9A" };

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const j = jobById(id);
  const title = j?.title ?? "This role isn't open anymore";
  const place = j ? (j.location.split(/[;|]/)[0].trim() || (j.region === "Remote" ? "Remote" : "")) : "";
  const fit = j ? REACH[j.reach] : null;
  const long = title.length > 70;
  return new ImageResponse(
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {j && <div style={{ fontSize: 38, color: SOFT, fontWeight: 600 }}>{j.company}</div>}
        <div style={{ fontSize: long ? 56 : 68, fontWeight: 800, fontFamily: HEAD, lineHeight: 1.08, letterSpacing: -0.5, maxWidth: 1050, display: "flex" }}>
          {title.length > 110 ? title.slice(0, 107) + "..." : title}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 6 }}>
          {fit && <div style={{ display: "flex", background: REACH_BG[j!.reach], color: "#0D1846", fontSize: 28, fontWeight: 800, padding: "8px 20px", borderRadius: 999 }}>{fit.label}</div>}
          {place && <div style={{ fontSize: 30, color: SOFT }}>{place.length > 48 ? place.slice(0, 45) + "..." : place}</div>}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
        <span style={{ color: SOFT }}>Straight from the company&apos;s own site</span>
        <span style={{ color: MINT, fontWeight: 700, fontFamily: HEAD }}>gradrise.app</span>
      </div>
    </Frame>,
    { ...size, fonts: ogFonts() },
  );
}
