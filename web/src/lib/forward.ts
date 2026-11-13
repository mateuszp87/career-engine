"use client";
// Forward-to-GradRise: each student's private address, and reading what they forwarded.
import type { RawMail } from "./google";
import { supabase } from "./supabase";

export const FORWARD_DOMAIN = "gradrise.app";
// Flip on once the email worker is deployed and the catch-all rule points at it
export const FORWARDING_LIVE = false;

export async function forwardAddress(): Promise<string | null> {
  if (!FORWARDING_LIVE) return null;
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  if (!sb || !data.session) return null;
  let { data: row } = await sb.from("forward_addresses").select("token").maybeSingle();
  if (!row) {
    await sb.from("forward_addresses").insert({ user_id: data.session.user.id });
    ({ data: row } = await sb.from("forward_addresses").select("token").maybeSingle());
  }
  return row ? `in-${row.token}@${FORWARD_DOMAIN}` : null;
}

// A forwarded email's real sender and subject sit in the "Forwarded message" block inside the body
function original(sender: string, subject: string, body: string) {
  const block = body.split(/-{3,}\s*Forwarded message\s*-{3,}|_{5,}|-----Original Message-----|Begin forwarded message:/i)[1] ?? "";
  const from = block.match(/^\s*From:\s*(.+)$/im)?.[1] ?? "";
  const addr = from.match(/<([^>]+)>/)?.[1] ?? from.match(/[\w.+-]+@[\w.-]+/)?.[0] ?? sender;
  const name = from.replace(/<[^>]+>/, "").replace(/"/g, "").trim();
  const subj = block.match(/^\s*Subject:\s*(.+)$/im)?.[1]?.trim() ?? subject.replace(/^\s*(fwd?|fw):\s*/i, "");
  return { from: addr.toLowerCase(), fromName: name || addr, subject: subj, body: block || body };
}

// Read and clear everything forwarded since the last visit
export async function forwardedMail(): Promise<RawMail[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data } = await sb.from("forwarded_mail").select("id,received,sender,subject,body,invite").order("received");
  if (!data?.length) return [];
  await sb.from("forwarded_mail").delete().in("id", data.map((r) => r.id));
  return data.map((r) => ({ id: `fwd-${r.id}`, ...original(r.sender ?? "", r.subject ?? "", r.body ?? ""), received: new Date(r.received), invite: r.invite || undefined }));
}
