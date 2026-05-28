import pino from "pino";

const commitSha = process.env.COMMIT_SHA || "unknown";

const rootLogger = pino({
  base: {
    service: "backtrace-target",
    commitSha
  },
  messageKey: "message",
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level: (label) => ({ level: label.toUpperCase() })
  }
});

export function createLogger(requestId, endpoint) {
  return rootLogger.child({ requestId, endpoint });
}

export default rootLogger;
