import { requestLog } from "./request-log.js";
import { recovery } from "./auth/recovery.js";
import { access, accept } from "./admin/access.js";
import { preferences } from "./auth/preferences.js";
import express from "express";
import { signup } from "./signup.js";
import { pool } from "./config/db.js";
import { authenticate, login } from "./auth/session.js";
import { admin } from "./admin/routes.js";
import { ward } from "./ward/routes.js";
import { errors } from "./shared/http.js";

export const app = express();
app.disable("x-powered-by");
if (process.env.CAREFLOW_LOGS === "true") app.use(requestLog);
if (process.env.CAREFLOW_METRICS === "true") {
  app.use((await import("./metrics.js")).observe);
}
app.use(express.json({ limit: "32kb" }));
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/health", (_req, res) => {
  res.json({ status: "success", message: "CareFlow API is running" });
});
app.get("/api/db-health", async (_req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({ status: "connected", databaseTime: result.rows[0].now });
  } catch {
    res.status(500).json({ status: "disconnected" });
  }
});
app.post("/api/signup", signup);
app.post("/api/login", login);
app.post("/api/admin-invitation", accept);
app.use("/api/account", recovery);
app.use("/api", authenticate);
app.use("/api/super-admin", access);
app.get("/api/me", (_req, res) => res.json(res.locals.user));
app.patch("/api/me/preferences", preferences);
app.post("/api/logout", async (_req, res) => {
  await pool.query("DELETE FROM sessions WHERE token_hash=$1", [
    res.locals.hash,
  ]);
  res.sendStatus(204);
});
app.use("/api/admin", admin);
app.use("/api/ward", ward);
app.use(errors);
