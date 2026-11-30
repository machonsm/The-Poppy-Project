import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { isStaging } from "@/lib/analytics-config";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  if (isStaging) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/"
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL
  };
}
