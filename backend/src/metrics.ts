import { createServer } from "node:http";
import type { RequestHandler } from "express";
import { collectDefaultMetrics, Histogram, Registry } from "prom-client";

const registry = new Registry();
collectDefaultMetrics({ register: registry });
const requests = new Histogram({
  name: "careflow_http_request_duration_seconds",
  help: "Completed API requests excluding health probes",
  labelNames: ["status_class"],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [registry],
});
for (const status of ["2xx", "3xx", "4xx", "5xx"]) requests.zero({ status_class: status });

export const observe: RequestHandler = (req, res, next) => {
  if (req.path !== "/api/health" && req.path !== "/api/db-health") {
    const end = requests.startTimer();
    res.once("finish", () => end({ status_class: Math.floor(res.statusCode / 100) + "xx" }));
  }
  next();
};

// Separate listener, internal to Docker. Never export paths or staff identifiers.
createServer(async (req, res) => {
  if (req.method !== "GET" || req.url !== "/metrics") {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await registry.metrics();
    res.writeHead(200, { "Content-Type": registry.contentType }).end(body);
  } catch {
    res.writeHead(500).end();
  }
}).listen(9464, "0.0.0.0");
