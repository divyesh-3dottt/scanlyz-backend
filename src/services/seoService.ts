const SITE_URL = process.env.FRONTEND_URL || "https://scanlyz.com";

export class SEOService {
  static async generateSitemapXML() {
    const staticRoutes = [
      "",
      "/about",
      "/pricing",
      "/features",
      "/contact",
      "/blog",
      "/privacy",
      "/terms",
      "/cookies",
    ];

    // Custom Blog Slugs (Matches src/data/blog/articles.ts in client)
    const blogRoutes = [
      "/blog/how-to-rank-on-google-ai-overviews-2026",
      "/blog/essential-wcag-2-2-checklist-2026",
      "/blog/security-headers-seo-impact",
      "/blog/modernizing-cookie-banners-2026",
      "/blog/future-of-automated-web-auditing"
    ];

    const allRoutes = [...staticRoutes, ...blogRoutes];
    const baseUrl = SITE_URL.replace(/\/$/, "");

    const urlSet = allRoutes
      .map((route) => {
        return `
  <url>
    <loc>${baseUrl}${route}</loc>
    <lastmod>${new Date().toISOString()}</lastmod>
    <changefreq>${route === "" ? "daily" : "weekly"}</changefreq>
    <priority>${route === "" ? "1.0" : "0.8"}</priority>
  </url>`;
      })
      .join("");

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlSet}
</urlset>`;
  }
}
