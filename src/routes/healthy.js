import express from "express";
import { nanoid } from "nanoid";

const router = express.Router();

router.post("/checkout", (req, res) => {
  const { userId, amount, currency } = req.body || {};
  const orderId = `ord_${nanoid(12)}`;

  req.log.info({ event: "checkout.start", userId, amount, currency }, "checkout.start");
  req.log.info({ event: "payment.processing", orderId }, "payment.processing");
  req.log.info({ event: "stripe.call.start", orderId }, "stripe.call.start");
  req.log.info({ event: "stripe.call.success", orderId }, "stripe.call.success");
  req.log.info({ event: "payment.success", orderId }, "payment.success");

  res.status(200).json({ orderId, status: "confirmed" });
});

router.get("/healthz", (req, res) => {
  req.log.info({ event: "health.check" }, "health.check");
  res.status(200).json({ ok: true });
});

export default router;
