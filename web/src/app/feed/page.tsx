import { redirect } from "next/navigation";

// Jobs and Search are one page now. Old links (emails, notifications, bookmarks) land there with what they asked for.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v != null ? [v] : []) p.append(k, x);
  redirect(p.size ? `/jobs?${p}` : "/jobs");
}
