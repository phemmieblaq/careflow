import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import http from "node:http";
import https from "node:https";

const ca = readFileSync("ops/.state/tls/stage.crt");
const host = "careflow.localhost:8443";
const scope = ["--context", "k3d-careflow-stage", "-n", "careflow-helm"];
const forward = spawn("kubectl", [...scope, "port-forward", "--address", "127.0.0.1",
  "service/careflow-gateway", ":8080", ":8443"], { stdio: ["ignore", "pipe", "inherit"] });
const ports = {};
function get(path, tls = true, authority = host) {
  const client = tls ? https : http;
  return new Promise((resolve, reject) => {
    client.get({
      hostname: "127.0.0.1", port: ports[tls ? 8443 : 8080], path,
      headers: { Host: authority }, agent: false,
      ...(tls ? {ca, servername: "careflow.localhost", minVersion: "TLSv1.2"} : {}),
    }, res => {
      res.resume();
      resolve(res);
    }).on("error", reject).setTimeout(12000, function () { this.destroy(Error("HTTP timeout")); });
  });
}
try {
  const deadline = setTimeout(() => forward.kill(), 30000);
  for await (const line of createInterface({input: forward.stdout})) {
    const match = line.match(/127\.0\.0\.1:(\d+) -> (\d+)/);
    if (match) ports[match[2]] = Number(match[1]);
    if (ports[8080] && ports[8443]) break;
  }
  clearTimeout(deadline);
  assert.ok(ports[8080] && ports[8443], "Gateway port forwarding failed");
  const path = "/login?test=redirect";
  const redirect = await get(path, false, "other.invalid");
  assert.equal(redirect.statusCode, 308);
  assert.equal(redirect.headers.location, "https://" + host + path);
  const login = await get("/login");
  assert.equal(login.statusCode, 200);
  assert.equal(login.headers["x-content-type-options"], "nosniff");
  assert.equal(login.headers["x-frame-options"], "DENY");
  assert.equal(login.headers["referrer-policy"], "no-referrer");
  assert.equal((await get("/login", true, "other.invalid")).statusCode, 421);
  for (const url of ["/api/db-health", "/metrics"]) assert.equal((await get(url)).statusCode, 404);
  console.log("Verified certificate and hostname, 308 redirect, login, headers and blocked routes");
} finally {
  forward.kill();
}

// Check one permitted and one denied connection from the same application pod.
execFileSync("kubectl", [...scope, "exec", "deployment/careflow-frontend", "--",
  "node", "--input-type=module", "-e", `
    import { createConnection } from "node:net";
    import assert from "node:assert/strict";
    const health = await fetch(process.env.CAREFLOW_API_URL + "/api/db-health", {signal: AbortSignal.timeout(8000)});
    assert.equal((await health.json()).status, "connected");
    const socket = createConnection(5432, "careflow-db");
    socket.on("connect", () => { throw Error("Frontend reached PostgreSQL directly"); });
    socket.on("error", error => assert.ok(["ECONNREFUSED", "ETIMEDOUT", "EHOSTUNREACH"].includes(error.code), error.message));
    socket.setTimeout(4000, () => socket.destroy());
  `], {stdio: "inherit", timeout: 25000});
console.log("API database check passed and direct frontend database connection blocked");
