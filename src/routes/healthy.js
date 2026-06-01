import express from "express";
import { nanoid } from "nanoid";

const router = express.Router();

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

router.post("/checkout", async (req, res) => {
  const { userId, amount, currency } = req.body || {};
  const orderId = `ord_${nanoid(12)}`;
  const catalogRoute = `GET /v1/catalog/players/${userId || "anonymous"}`;

  const { spanId: checkoutSpanId, logger: checkoutLogger } = req.startSpan("checkout-service");
  checkoutLogger.info(
    {
      event: "business_state_transition",
      from_state: "checkout_initiated",
      to_state: "payment_processing",
      order_id: orderId,
      amount,
      currency
    },
    "Checkout state transitioned"
  );

  const { spanId: catalogSpanId, logger: catalogLogger } = req.startSpan("catalog-service", checkoutSpanId);
  const catalogLatencyMs = randomInt(20, 45);
  const dbQueryTimeMs = randomInt(12, 32);
  const cacheHit = Math.random() < 0.3;
  await sleep(catalogLatencyMs);
  req.telemetry.incrementDbQueries(1);
  if (cacheHit) {
    req.telemetry.incrementCacheHit(1);
  } else {
    req.telemetry.incrementCacheMiss(1);
  }
  req.telemetry.recordDownstream("catalog-service", catalogLatencyMs, "success");
  catalogLogger.info(
    {
      service_route: catalogRoute,
      duration_ms: catalogLatencyMs,
      db_service: "cassandra-catalog",
      db_query_time_ms: dbQueryTimeMs,
      db_keyspace: "catalog_prod",
      db_table: "players",
      cache_hit: cacheHit
    },
    "Player metadata fetched from Cassandra"
  );

  const { logger: videoLogger } = req.startSpan("video-streaming-service", catalogSpanId);
  const cdnLatencyMs = randomInt(60, 120);
  await sleep(cdnLatencyMs);
  req.telemetry.recordDownstream("edge-cache-akamai", cdnLatencyMs, "success");
  videoLogger.info(
    {
      downstream_call: {
        service: "edge-cache-akamai",
        endpoint: "https://edge.api.brightcove.com/api/v1/accounts/12345/videos/67890",
        method: "GET",
        latency_ms: cdnLatencyMs,
        status_code: 200,
        result: "success",
        bytes_transferred: randomInt(180000, 300000)
      },
      bitrate_kbps: 4500,
      resolution: "1920x1080"
    },
    "Video manifest fetched from CDN"
  );

  const { logger: recommendationLogger } = req.startSpan("recommendation-service", checkoutSpanId);
  const recommendationLatencyMs = randomInt(90, 170);
  await sleep(recommendationLatencyMs);
  req.telemetry.recordDownstream("recommendation-service", recommendationLatencyMs, "success");
  recommendationLogger.info(
    {
      event: "recommendations_generated",
      algorithm: "deep_learning_v3.2",
      model_version: "2026-05-28",
      num_recommendations: randomInt(20, 60),
      reasoning: "based_on_viewing_history_and_trending",
      duration_ms: recommendationLatencyMs
    },
    "Personalized recommendations computed"
  );

  const paymentLatencyMs = randomInt(45, 95);
  await sleep(paymentLatencyMs);
  req.telemetry.recordDownstream("stripe-payment-gateway", paymentLatencyMs, "success");
  checkoutLogger.info(
    {
      event: "external_dependency_call",
      downstream_call: {
        service: "stripe-payment-gateway",
        endpoint: "https://api.stripe.com/v1/payment_intents",
        method: "POST",
        latency_ms: paymentLatencyMs,
        status_code: 200,
        result: "success"
      }
    },
    "Payment authorization completed"
  );

  req.logAuditEvent({
    event: "order_confirmed",
    order_id: orderId,
    amount,
    currency,
    action: "checkout_confirmed",
    status: "success",
    message: "Immutable order confirmation audit record created"
  });

  checkoutLogger.info(
    {
      event: "business_state_transition",
      from_state: "payment_processing",
      to_state: "order_confirmed",
      order_id: orderId
    },
    "Checkout completed"
  );

  res.status(200).json({ orderId, status: "confirmed" });
});

router.get("/healthz", (req, res) => {
  const { logger } = req.startSpan("health-service");
  logger.info({ event: "health_check" }, "Health check passed");
  res.status(200).json({ ok: true });
});

export default router;
