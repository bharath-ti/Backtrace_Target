import express from "express";
import { fileURLToPath } from "url";
import failuresRoutes from "./routes/failures.js";
import healthyRoutes from "./routes/healthy.js";
import rootLogger, { logFileStream } from "./logger.js";
import requestContext, { toStackTraceArray } from "./middleware/requestContext.js";

const app = express();
const commitSha = process.env.COMMIT_SHA || "unknown";

process.on("exit", () => {
  logFileStream.flushSync();
});

process.on("SIGINT", () => {
  logFileStream.flushSync();
  process.exit(0);
});

app.use(express.json());
app.use(requestContext);
app.use(healthyRoutes);
app.use(failuresRoutes);

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err?.statusCode || 500;
  const errorPayload = {
    error_code: err?.errorCode || err?.code || "INTERNAL_SERVER_ERROR",
    error_message: err?.message || "internal error",
    status_code: statusCode,
    duration_ms: err?.durationMs,
    dependency: err?.dependency,
    stack_trace: toStackTraceArray(err?.stack),
    cause: err?.cause,
    downstream_call: err?.downstreamCall
  };
  req.telemetry.recordError(errorPayload);
  req.log.error(errorPayload, "Request failed");

  res.status(statusCode).json({
    error: "internal error",
    requestId: req.requestId
  });
});

function startServer() {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => {
    rootLogger.info(
      {
        event: "server_start",
        service: process.env.SERVICE_NAME || "backtrace-target",
        request_id: "system",
        trace_id: "system",
        span_id: "system",
        route: "system",
        commit_sha: commitSha,
        port
      },
      "Server started"
    );
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer();
}

export { app, startServer };
