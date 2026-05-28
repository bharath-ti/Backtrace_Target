import express from "express";
import { fileURLToPath } from "url";
import failuresRoutes from "./routes/failures.js";
import healthyRoutes from "./routes/healthy.js";
import rootLogger, { logFileStream } from "./logger.js";
import requestContext from "./middleware/requestContext.js";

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

  req.log.error(
    {
      exceptionType: err?.constructor?.name || "Error",
      dependency: err?.dependency,
      code: err?.code,
      reason: err?.reason,
      cpuLoadMs: err?.cpuLoadMs,
      stack: err?.stack
    },
    err?.message || "internal error"
  );

  res.status(500).json({
    error: "internal error",
    requestId: req.requestId
  });
});

function startServer() {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => {
    rootLogger.info(
      { event: "server.start", requestId: "system", endpoint: "system", commitSha, port },
      "server.start"
    );
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer();
}

export { app, startServer };
