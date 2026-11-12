import type { NextConfig } from "next";

// Supabase values for the browser. Vercel has them as SUPABASE_URL and SUPABASE_PUBLISHABLE.
// Only the public (publishable / anon) key may ever reach the browser: refuse to build with a secret one.
const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "";
const supaKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE ?? "";
function isSecret(k: string) {
  if (k.startsWith("sb_secret_")) return true;
  try {
    const payload = JSON.parse(Buffer.from(k.split(".")[1] ?? "", "base64url").toString());
    return payload?.role === "service_role";
  } catch {
    return false;
  }
}
if (supaKey && isSecret(supaKey)) {
  throw new Error("SUPABASE_PUBLISHABLE holds a SECRET key. Replace it in Vercel with the publishable key (starts with sb_publishable_).");
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SUPABASE_URL: supaUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supaKey },
  // Job data is read from web/data at request time; make sure it ships with the server functions
  outputFileTracingIncludes: { "/**": ["./data/**/*", "./public/us-cities.json"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
