import pino from "pino";
import fs from "fs";
import path from "path";

const commitSha = process.env.COMMIT_SHA || "unknown";
const logFilePath = process.env.LOG_FILE_PATH || "./logs/app.jsonl";
const resolvedLogFilePath = path.resolve(process.cwd(), logFilePath);
const env = process.env.APP_ENV || process.env.NODE_ENV || "dev";
const region = process.env.AWS_REGION || "us-east-1";
const buildId = process.env.BUILD_ID || commitSha.slice(0, 7);
const asg = process.env.ASG_NAME || "backtrace-target-local";
const instanceId = process.env.INSTANCE_ID || process.env.HOSTNAME || "local-instance";
const defaultService = process.env.SERVICE_NAME || "backtrace-target";

fs.mkdirSync(path.dirname(resolvedLogFilePath), { recursive: true });

const logFileStream = pino.destination({ dest: resolvedLogFilePath, sync: false });
const logStream = pino.multistream([{ stream: process.stdout }, { stream: logFileStream }]);

const rootLogger = pino({
  base: {
    application: defaultService,
    env,
    region,
    build_id: buildId,
    asg,
    instance_id: instanceId,
    commit_sha: commitSha
  },
  messageKey: "message",
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level: (label) => ({ level: label.toUpperCase() })
  }
}, logStream);

export function createLogger(bindings = {}) {
  return rootLogger.child(bindings);
}

export { logFileStream };
export default rootLogger;
