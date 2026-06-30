import { Router } from "express";
import { sseBroadcaster } from "../lib/sse";
import { logger } from "../lib/logger";

const router = Router();

router.get("/sse", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  sseBroadcaster.addClient(res);
  logger.info(`SSE client connected. Total: ${sseBroadcaster.clientCount}`);

  // Send initial heartbeat
  res.write(`event: connected\ndata: ${JSON.stringify({ message: "Connected to NexisERP event stream", timestamp: new Date().toISOString() })}\n\n`);

  // Keep-alive ping every 20 seconds
  const ping = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(ping);
    }
  }, 20000);

  req.on("close", () => {
    clearInterval(ping);
    logger.info(`SSE client disconnected. Total: ${sseBroadcaster.clientCount}`);
  });
});

export default router;
