import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const grafana = "http://127.0.0.1:3100/api";
const proxy = grafana + "/datasources/proxy/uid/careflow-prom/api/v1/query";
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw Error(response.status + " " + url);
  return response.json();
}
async function query(expr) {
  const body = await get(proxy + "?query=" + encodeURIComponent(expr));
  return body.data.result;
}
async function verify() {
  const alerts = await query('ALERTS{alertname="ScrapeFailed",job="availability",alertstate="firing"}');
  if (process.argv[2] === "firing") {
    assert.equal(alerts.length, 3, "Waiting for all three probe scrape alerts");
    console.log("ScrapeFailed firing for all three targets");
    return;
  }
  assert.equal(alerts.length, 0, "Waiting for probe alerts to clear");
  assert.equal((await query('up == 1')).length, 4, "Expected four healthy scrape targets");
  assert.equal((await query('probe_success == 1')).length, 3, "Expected three successful service checks");
  const { dashboard } = await get(grafana + "/dashboards/uid/careflow");
  assert.equal(dashboard.panels.length, 12);
  for (const panel of dashboard.panels) {
    const rows = await query(panel.targets[0].expr);
    assert.ok(rows.length, "Missing series for " + panel.title);
  }
  console.log("Grafana http://localhost:3100/d/careflow — 12 queries passed, 3 services reachable, 4 targets up");
}
const deadline = Date.now() + 120000;
for (;;) {
  try {
    await verify();
    break;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    await wait(5000);
  }
}
