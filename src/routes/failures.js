import express from "express";
import { toStackTraceArray } from "../middleware/requestContext.js";

const router = express.Router();

function processPayment(order) {
  return order.customer.email.toLowerCase();
}

function codeBugHandler(req, res, next) {
  try {
    const { logger } = req.startSpan("payment-service");
    logger.info(
      {
        event: "business_state_transition",
        from_state: "payment_initiated",
        to_state: "payment_validating"
      },
      "Payment state transitioned"
    );
    processPayment({ orderId: "ord_bug" });
    res.status(200).json({ status: "unexpected-success" });
  } catch (error) {
    error.errorCode = "PAYMENT_CODE_BUG";
    error.route = `${req.method} ${req.path}`;
    next(error);
  }
}

function dependencyFailureHandler(req, res, next) {
  try {
    const { logger } = req.startSpan("payment-service");
    const dependencyLatencyMs = 5001;
    logger.info(
      {
        event: "external_dependency_call",
        downstream_call: {
          service: "stripe-payment-gateway",
          endpoint: "https://api.stripe.com/v1/payment_intents",
          method: "POST",
          latency_ms: dependencyLatencyMs,
          status_code: null,
          result: "timeout"
        }
      },
      "Payment gateway call timed out"
    );
    req.telemetry.recordDownstream("stripe-payment-gateway", dependencyLatencyMs, "timeout");

    const dependencyError = new Error("connect ECONNREFUSED 54.231.0.1:443");
    dependencyError.code = "ECONNREFUSED";
    dependencyError.dependency = "stripe";
    dependencyError.errorCode = "PAYMENT_GATEWAY_TIMEOUT";
    dependencyError.statusCode = 504;
    dependencyError.durationMs = dependencyLatencyMs;
    dependencyError.downstreamCall = {
      service: "stripe-payment-gateway",
      latency_ms: dependencyLatencyMs,
      result: "timeout",
      status_code: null
    };
    dependencyError.cause = "java.net.SocketTimeoutException: Read timed out";
    throw dependencyError;
  } catch (error) {
    next(error);
  }
}

function saturationHandler(req, res) {
  const { logger } = req.startSpan("checkout-service");
  const start = Date.now();
  while (Date.now() - start < 3000) {
    Math.sqrt(Math.random() * 1000);
  }
  const cpuLoadMs = Date.now() - start;

  logger.warn({ event: "request_slow", cpu_load_ms: cpuLoadMs }, "Request saturated CPU");
  req.telemetry.recordDownstream("cpu-worker", cpuLoadMs, "saturation");
  const saturationError = new Error("service overloaded");
  req.telemetry.recordError({
    error_code: "SERVICE_SATURATION",
    error_message: saturationError.message,
    route: `${req.method} ${req.path}`,
    status_code: 503,
    duration_ms: cpuLoadMs,
    stack_trace: toStackTraceArray(saturationError.stack)
  });
  logger.error(
    {
      error_code: "SERVICE_SATURATION",
      error_message: saturationError.message,
      reason: "saturation",
      cpu_load_ms: cpuLoadMs,
      stack_trace: toStackTraceArray(saturationError.stack)
    },
    "Service overloaded"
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
