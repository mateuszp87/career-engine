import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/account", "/tracker", "/onboarding", "/save"] },
    sitemap: "https://gradrise.app/sitemap.xml",
  };
}
