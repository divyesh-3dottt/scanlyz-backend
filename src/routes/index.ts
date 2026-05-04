import { Router } from "express";
import authRouter from "./auth.routes";
import scanRouter from "./scan.routes";
import paymentRouter from "./payment.routes";
import billingRouter from "./billing.routes";
import supportRouter from "./support.routes";
import seoRouter from "./seo.routes";

const rootRouter = Router();

rootRouter.use("/auth", authRouter);
rootRouter.use("/scan", scanRouter);
rootRouter.use("/payment", paymentRouter);
rootRouter.use("/billing", billingRouter);
rootRouter.use("/support", supportRouter);
rootRouter.use("/seo", seoRouter);

export default rootRouter;
