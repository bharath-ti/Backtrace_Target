import { nanoid } from "nanoid";
import { createLogger } from "../logger.js";

export default function requestContext(req, res, next) {
  const incomingRequestId = req.header("x-request-id");
  const requestId = incomingRequestId || `req_${nanoid(10)}`;
  const endpoint = `${req.method} ${req.path}`;
  const requestStartMs = Date.now();

  req.requestId = requestId;
  req.log = createLogger(requestId, endpoint);

  req.log.info({ event: "request.start" }, "request.start");

  res.on("finish", () => {
    req.log.info(
      {
        event: "request.end",
        durationMs: Date.now() - requestStartMs,
        statusCode: res.statusCode
      },
      "request.end"
    );
  });

  next();
}
