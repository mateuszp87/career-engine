// GradRise forwarding inbox (Cloudflare Email Worker).
// Mail to in-<token>@gradrise.app is handed to Supabase for that student and read in their browser on their
// next visit. Uses only the public Supabase key: the address token is the only thing that grants access.
const SUPABASE_URL = "https://segqxnogamejznimxgsa.supabase.co";
const SUPABASE_KEY = "sb_publishable_5IbwwM3p40gHaMALk0OBVQ_CVg2Iefk"; // public key, safe to ship

const decodeQP = (s) => s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const utf8 = (bin) => { try { return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } catch { return bin; } };
function decodeBody(body, enc) {
  enc = (enc || "").toLowerCase();
  if (enc === "base64") { try { return utf8(atob(body.replace(/\s+/g, ""))); } catch { return ""; } }
  if (enc === "quoted-printable") return utf8(decodeQP(body));
  return body;
}
function headerOf(head, name) {
  const m = head.match(new RegExp(`^${name}:([^\\r\\n]*(?:\\r?\\n[ \\t][^\\r\\n]*)*)`, "im"));
  return m ? m[1].replace(/\r?\n[ \t]+/g, " ").trim() : "";
}
// Words like =?UTF-8?B?...?= in subjects and names
const decodeWords = (s) => s.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_, cs, e, t) =>
  e.toUpperCase() === "B" ? utf8(atob(t)) : utf8(decodeQP(t.replace(/_/g, " "))));

// Walk the MIME tree, keeping the first plain-text part, the first HTML part, and any calendar invite
function walk(raw, out) {
  const split = raw.search(/\r?\n\r?\n/);
  const head = split < 0 ? raw : raw.slice(0, split), body = split < 0 ? "" : raw.slice(split).replace(/^\r?\n\r?\n/, "");
  const type = headerOf(head, "Content-Type").toLowerCase();
  const boundary = (headerOf(head, "Content-Type").match(/boundary="?([^";]+)"?/i) || [])[1];
  if (type.startsWith("multipart/") && boundary) {
    for (const part of body.split(`--${boundary}`).slice(1)) if (!part.startsWith("--")) walk(part.replace(/^\r?\n/, ""), out);
    return;
  }
  const text = decodeBody(body, headerOf(head, "Content-Transfer-Encoding"));
  if (type.startsWith("text/calendar") || /\.ics"?\s*$/i.test(headerOf(head, "Content-Disposition"))) out.invite ||= text;
  else if (type.startsWith("text/html")) out.html ||= text;
  else if (!type || type.startsWith("text/plain")) out.text ||= text;
}
const htmlToText = (h) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
  .replace(/<a [^>]*href="([^"]+)"[^>]*>/gi, " $1 ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\n{3,}/g, "\n\n");

export default {
  async email(message) {
    // A Yes / No / Maybe on a GradRise work block, sent by the student's calendar app
    const rsvp = (message.to.match(/^rsvp-([a-z0-9]{8,32})@/i) || [])[1];
    if (rsvp) {
      if (message.rawSize > 500_000) { message.setReject("Message too large"); return; }
      const raw = await new Response(message.raw).text();
      const out = {};
      walk(raw, out);
      const head = raw.slice(0, Math.max(0, raw.search(/\r?\n\r?\n/)));
      const subject = decodeWords(headerOf(head, "Subject"));
      const ics = (out.invite || "").replace(/\r?\n[ \t]/g, "");
      let part = (ics.match(/PARTSTAT=([A-Z-]+)/i) || [])[1] || "";
      if (!part) part = /^\s*accepted\b/i.test(subject) ? "ACCEPTED" : /^\s*declined\b/i.test(subject) ? "DECLINED" : /^\s*tentative/i.test(subject) ? "TENTATIVE" : "";
      // Maybe counts as No: a block you're unsure about is one we should move
      if (part.toUpperCase() === "TENTATIVE") part = "DECLINED";
      if (part) await fetch(`${SUPABASE_URL}/rest/v1/rpc/ingest_rsvp`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ tok: rsvp, partstat: part.toUpperCase() }),
      });
      return; // accept and drop: nothing else to do with it
    }
    const token = (message.to.match(/^in-([a-z0-9]{6,20})@/i) || [])[1];
    if (!token) { message.setReject("Unknown address"); return; }
    if (message.rawSize > 2_000_000) { message.setReject("Message too large"); return; }
    const raw = await new Response(message.raw).text();
    const out = {};
    walk(raw, out);
    const head = raw.slice(0, Math.max(0, raw.search(/\r?\n\r?\n/)));
    const body = (out.text || htmlToText(out.html || "")).slice(0, 20000);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ingest_forward`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ addr: token, sender: message.from, subject: decodeWords(headerOf(head, "Subject")), body, invite: out.invite || "" }),
    });
    if (!r.ok || (await r.json()) !== true) message.setReject("Unknown address");
  },
};
