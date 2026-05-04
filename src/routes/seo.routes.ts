import { Router } from "express";
import { getSitemap } from "../controllers/seo.controller";

const seoRouter = Router();

seoRouter.get("/sitemap.xml", getSitemap);

export default seoRouter;
