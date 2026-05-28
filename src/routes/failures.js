import express from "express";

const router = express.Router();

function processPayment(order) {
  return order.customer.email.toLowerCase();
}

function codeBugHandler(req, res, next) {
  try {
    req.log.info({ event: "checkout.start" }, "checkout.start");
    req.log.info({ event: "payment.processing" }, "payment.processing");
    processPayment({ orderId: "ord_bug" });
    res.status(200).json({ status: "unexpected-success" });
  } catch (error) {
    next(error);
  }
}

function dependencyFailureHandler(req, res, next) {
  try {
    req.log.info({ event: "stripe.call.start", dependency: "stripe" }, "stripe.call.start");
    const dependencyError = new Error("connect ECONNREFUSED 54.231.0.1:443");
    dependencyError.code = "ECONNREFUSED";
    dependencyError.dependency = "stripe";
    throw dependencyError;
  } catch (error) {
    next(error);
  }
}

function saturationHandler(req, res) {
  const start = Date.now();
  while (Date.now() - start < 3000) {
    Math.sqrt(Math.random() * 1000);
  }
  const cpuLoadMs = Date.now() - start;

  req.log.warn({ event: "request.slow", cpuLoadMs }, "request.slow");
  const saturationError = new Error("service overloaded");
  req.log.error(
    {
      exceptionType: saturationError.constructor.name,
      reason: "saturation",
      cpuLoadMs,
      stack: saturationError.stack
    },
    "service overloaded"
  );
  res.status(503).json({ error: "service overloaded" });
}

function randomFailureHandler(req, res, next) {
  const handlers = [codeBugHandler, dependencyFailureHandler, saturationHandler];
  const selected = handlers[Math.floor(Math.random() * handlers.length)];
  return selected(req, res, next);
}

router.post("/fail/code-bug", codeBugHandler);
router.post("/fail/dependency", dependencyFailureHandler);
router.post("/fail/saturation", saturationHandler);
router.post("/fail/random", randomFailureHandler);

export default router;
