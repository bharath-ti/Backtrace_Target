import pino from "pino";
import fs from "fs";
import path from "path";

const commitSha = process.env.COMMIT_SHA || "unknown";
const logFilePath = process.env.LOG_FILE_PATH || "./logs/app.jsonl";
const resolvedLogFilePath = path.resolve(process.cwd(), logFilePath);

fs.mkdirSync(path.dirname(resolvedLogFilePath), { recursive: true });

const logFileStream = pino.destination({ dest: resolvedLogFilePath, sync: false });
const logStream = pino.multistream([{ stream: process.stdout }, { stream: logFileStream }]);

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
}, logStream);

export function createLogger(requestId, endpoint) {
  return rootLogger.child({ requestId, endpoint });
}

export { logFileStream };
export default rootLogger;
