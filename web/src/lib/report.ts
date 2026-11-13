"use client";
// Send a browser error to our error log. At most 5 per visit, and nothing personal: the page path, the error, the browser.
let count = 0;
export function report(message: string, stack = "") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || ++count > 5 || /ResizeObserver|Script error|extension:\/\//.test(message + stack)) return;
  fetch(`${url}/rest/v1/client_errors`, {
    method: "POST", keepalive: true,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ page: location.pathname, message: message.slice(0, 1900), stack: stack.slice(0, 3900), agent: navigator.userAgent.slice(0, 300) }),
  }).catch(() => {});
}
