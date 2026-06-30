import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import orchestratorRouter from "./orchestrator";
import salesRouter from "./sales";
import productionRouter from "./production";
import inventoryRouter from "./inventory";
import supplierRouter from "./supplier";
import financeRouter from "./finance";
import hrRouter from "./hr";
import llmRouter from "./llm";
import sseRouter from "./sse";
import productsRouter from "./products";
import productWorkflowsRouter from "./product-workflows";
import automationRouter from "./automation";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(sseRouter);
router.use(productsRouter);
router.use(productWorkflowsRouter);
router.use(automationRouter);
router.use(orchestratorRouter);
router.use(salesRouter);
router.use(productionRouter);
router.use(inventoryRouter);
router.use(supplierRouter);
router.use(financeRouter);
router.use(hrRouter);
router.use(llmRouter);

export default router;
