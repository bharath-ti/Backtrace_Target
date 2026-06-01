import { nanoid } from "nanoid";
import { randomBytes } from "crypto";
import { createLogger } from "../logger.js";

const edgeService = process.env.EDGE_SERVICE_NAME || "edge-zuul";

function randomHex(byteLength) {
  return randomBytes(byteLength).toString("hex");
}

function toStackTraceArray(stack = "") {
  return String(stack)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export default function requestContext(req, res, next) {
  const incomingRequestId = req.header("x-request-id");
  const incomingTraceId = req.header("x-trace-id");
  const incomingB3 = req.header("x-b3");
  const requestId = incomingRequestId || `req_${nanoid(10)}`;
  const traceId = incomingTraceId || randomHex(16);
  const rootSpanId = randomHex(8);
  const b3 = incomingB3 || `${traceId}-${rootSpanId}-1`;
  const endpoint = `${req.method} ${req.path}`;
  const requestStartMs = Date.now();
  const memberId = req.header("x-member-id") || req.body?.userId || "anonymous";
  const deviceId = req.header("x-device-id") || "unknown-device";
  const userAgent = req.header("user-agent");
  const downstreamServices = [];
  const touchedServices = new Set([edgeService]);

  req.requestId = requestId;
  req.traceId = traceId;
  req.rootSpanId = rootSpanId;
  req.b3 = b3;
  req.context = { requestId, traceId, rootSpanId, memberId, deviceId };
  req.log = createLogger({
    service: edgeService,
    trace_id: traceId,
    span_id: rootSpanId,
    request_id: requestId,
    b3,
    route: endpoint,
    method: req.method,
    member_id: memberId,
    device_id: deviceId
  });

  req.telemetry = {
    downstream_services: downstreamServices,
    db_queries: 0,
    cache_hits: 0,
    cache_misses: 0,
    error: null,
    recordDownstream(service, latencyMs, status, extras = {}) {
      touchedServices.add(service);
      downstreamServices.push({ service, latency_ms: latencyMs, status, ...extras });
    },
    incrementDbQueries(count = 1) {
      this.db_queries += count;
    },
    incrementCacheHit(count = 1) {
      this.cache_hits += count;
    },
    incrementCacheMiss(count = 1) {
      this.cache_misses += count;
    },
    recordError(errorPayload) {
      this.error = errorPayload;
    }
  };

  req.startSpan = (service, parentSpanId = rootSpanId, extraBindings = {}) => {
    touchedServices.add(service);
    const spanId = randomHex(8);
    return {
      spanId,
      logger: createLogger({
        service,
        trace_id: traceId,
        span_id: spanId,
        parent_span_id: parentSpanId,
        request_id: requestId,
        route: endpoint,
        method: req.method,
        member_id: memberId,
        device_id: deviceId,
        ...extraBindings
      })
    };
  };

  req.logAuditEvent = (payload) => {
    const { message, ...rest } = payload;
    const { logger } = req.startSpan("audit-service");
    logger.info(
      {
        event: payload.event || "audit_event",
        immutable: true,
        audit_event_id: `audit_${nanoid(12)}`,
        ...rest
      },
      message || "Immutable audit event recorded"
    );
  };

  res.setHeader("x-request-id", requestId);
  res.setHeader("x-trace-id", traceId);

  req.log.info(
    {
      event: "request_start",
      user_agent: userAgent
    },
    "Request started"
  );

  res.on("finish", () => {
    const durationMs = Date.now() - requestStartMs;
    const canonicalMessage = res.statusCode >= 500 ? "Request completed with failure" : "Request completed successfully";
    req.log.info(
      {
        event: "request_end",
        is_canonical: true,
        status_code: res.statusCode,
        duration_ms: durationMs,
        service_count: touchedServices.size,
        total_downstream_calls: downstreamServices.length,
        db_queries: req.telemetry.db_queries,
        cache_hits: req.telemetry.cache_hits,
        cache_misses: req.telemetry.cache_misses,
        downstream_services: downstreamServices,
        error: req.telemetry.error
      },
      canonicalMessage
    );
  });

  next();
}

export { toStackTraceArray };
