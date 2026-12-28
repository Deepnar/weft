import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Pages that should not be found say so themselves; a page blocked here could not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
