import { Router } from "express";
import { handleContactForm } from "../controllers/support.controller";

const supportRouter = Router();

supportRouter.post("/contact", handleContactForm);

export default supportRouter;
