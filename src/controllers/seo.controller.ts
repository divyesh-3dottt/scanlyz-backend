import { Request, Response } from "express";
import { SEOService } from "../services/seoService";

export const getSitemap = async (req: Request, res: Response) => {
  try {
    const xml = await SEOService.generateSitemapXML();
    res.header("Content-Type", "application/xml");
    res.status(200).send(xml);
  } catch (error) {
    console.error("Sitemap error:", error);
    res.status(500).send("Error generating sitemap");
  }
};
