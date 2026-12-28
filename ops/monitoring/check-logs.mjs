import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

const marker = "synthetic-" + randomUUID();
const id = execFileSync("docker", [
  "exec", "careflow-release-backend-1", "node", "--input-type=module", "-e", `
    const response = await fetch("http://127.0.0.1:4000/api/ward/${marker}?test=${marker}", {
      method: "POST",
      headers: {"Content-Type": "application/json", "X-Request-ID": "${marker}", Cookie: "test=${marker}"},
      body: JSON.stringify({test: "${marker}"})
    });
    if (response.status !== 401) throw Error("Expected unauthenticated rejection");
    console.log(response.headers.get("x-request-id"));
  `,
], { encoding: "utf8" }).trim();
assert.match(id, /^[0-9a-f-]{36}$/, "Expected a server-generated request ID on the release API");

const url = new URL("http://127.0.0.1:3100/api/datasources/proxy/uid/careflow-loki/loki/api/v1/query_range");
url.searchParams.set("query", '{service_name="careflow-api",level="warn"} |= "' + id + '"');
url.searchParams.set("since", "5m");
for (let attempt = 0; attempt < 30; attempt++) {
  await wait(2000);
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) continue;
  const streams = (await response.json()).data.result;
  if (!streams.length) continue;
  assert.ok(!JSON.stringify(streams).includes(marker), "Sensitive marker leaked");
  const event = JSON.parse(streams[0].values[0][1]);
  assert.deepEqual(Object.keys(event).sort(), ["area", "duration_ms", "method", "request_id", "status"]);
  assert.equal(event.request_id, id);
  assert.equal(event.area, "ward");
  assert.equal(event.status, 401);
  assert.equal(event.method, "POST");
  assert.ok(event.duration_ms >= 0);
  console.log("Verified API → Alloy → Loki → Grafana, synthetic data excluded. Request ID", id);
  process.exit(0);
}
throw Error("No matching log in Grafana after 30 attempts");
