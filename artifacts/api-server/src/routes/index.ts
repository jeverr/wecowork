import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import usersRouter from "./users.js";
import productsRouter from "./products.js";
import purchasesRouter from "./purchases.js";
import roomsRouter from "./rooms.js";
import bookingsRouter from "./bookings.js";
import postsRouter from "./posts.js";
import eventsRouter from "./events.js";
import { companiesRouter, documentsRouter } from "./companies.js";
import weeklyPaymentsRouter from "./weekly-payments.js";
import notificationsRouter from "./notifications.js";
import invoicesRouter from "./invoices.js";
import walkinRouter from "./walkin.js";

const router: IRouter = Router();

router.use("/", healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/products", productsRouter);
router.use("/purchases", purchasesRouter);
router.use("/weekly-payments", weeklyPaymentsRouter);
router.use("/rooms", roomsRouter);
router.use("/bookings", bookingsRouter);
router.use("/posts", postsRouter);
router.use("/events", eventsRouter);
router.use("/companies", companiesRouter);
router.use("/documents", documentsRouter);
router.use("/notifications", notificationsRouter);
router.use("/invoices", invoicesRouter);
router.use("/walkin", walkinRouter);

export default router;
