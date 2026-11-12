import type { MetadataRoute } from "next";
import { companies, jobs, paths, stats } from "@/lib/data";

const BASE = "https://gradrise.app";

// Every public page Google should know about: fields, companies, and every open role.
export default function sitemap(): MetadataRoute.Sitemap {
  const day = new Date(stats().asOf || Date.now());
  const fixed = ["", "/search", "/companies", "/privacy", "/terms"].map((p) => ({
    url: `${BASE}${p}`, lastModified: day, changeFrequency: "daily" as const, priority: p === "" ? 1 : 0.8,
  }));
  const fields = paths().map((p) => ({ url: `${BASE}/paths/${p.id}`, lastModified: day, changeFrequency: "daily" as const, priority: 0.7 }));
  const cos = Object.values(companies()).map((c) => ({ url: `${BASE}/companies/${c.slug}`, lastModified: day, changeFrequency: "daily" as const, priority: 0.6 }));
  const roles = jobs().slice(0, 45000).map((j) => ({
    url: `${BASE}/jobs/${j.id}`, lastModified: new Date(j.firstSeen || day), changeFrequency: "weekly" as const, priority: 0.5,
  }));
  return [...fixed, ...fields, ...cos, ...roles];
}
