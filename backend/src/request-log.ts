import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

// Only bounded categories ever reach the log, never raw paths or parameters.
const areas = ["admin", "super-admin", "ward", "account", "login", "signup", "me", "logout", "health", "db-health", "admin-invitation"];
let pending = 0;
let lastWarning = -Infinity;
function dropped() {
  if (performance.now() - lastWarning > 60000) {
    console.warn("CareFlow request log delivery interrupted");
    lastWarning = performance.now();
  }
}

async function send(line: string, level: string) {
  if (pending >= 16) return dropped();
  pending++;
  try {
    const result = await fetch("http://alloy:3500/loki/api/v1/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(2000),
      body: JSON.stringify({
        streams: [{
          stream: { service_name: "careflow-api", level },
          values: [[String(Date.now()) + "000000", line]],
        }],
      }),
    });
    await result.body?.cancel();
    if (!result.ok) dropped();
  } catch {
    dropped();
  } finally {
    pending--;
  }
}

export const requestLog: RequestHandler = (req, res, next) => {
  const request_id = randomUUID();
  const started = performance.now();
  const area = areas.find(name => req.path === "/api/" + name || req.path.startsWith("/api/" + name + "/")) ?? "other";
  res.setHeader("X-Request-ID", request_id);
  res.once("finish", () => {
    const status = res.statusCode;
    if (status < 400 && (area === "health" || area === "db-health")) return;
    const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
    const method = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(req.method) ? req.method : "OTHER";
    void send(JSON.stringify({
      request_id, area, method, status,
      duration_ms: Math.round(performance.now() - started),
    }), level);
  });
  next();
};
