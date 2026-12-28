import type { MetadataRoute } from "next";
import { HELP_PAGES, LEGAL_PAGES, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/sign-up", "/login", ...[...HELP_PAGES, ...LEGAL_PAGES].map((p) => p.href)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
