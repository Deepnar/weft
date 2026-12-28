import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The signed-in pages are empty to a search engine, and the student links are not for one. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/join/", "/dashboard", "/my-timetable", "/my-schedule", "/account"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
