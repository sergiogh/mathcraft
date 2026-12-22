import type { MetadataRoute } from "next";

/** Private family app: nothing is indexable. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}
