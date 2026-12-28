import { readFileSync } from "node:fs";
import { join } from "node:path";

const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const runs = process.argv.slice(2).map(dir => {
  const read = file => readFileSync(join(dir,file),"utf8");
  const report = read("report.md");
  const [timestamp,tag,staff,duration,status] = report.split("\n")[2].split(" · ");
  const {metrics:m} = JSON.parse(read("summary.json"));
  const count = m.workflow_requests.values.count;
  return {date:timestamp.slice(0,10),tag:escape(tag),users:parseInt(staff),seconds:parseInt(duration),
    status:escape(status),count,failed:m.workflow_errors.values.passes,m,
    notes:read("handovers.txt").trim().split("|").map(Number),
    resources:report.split("\n").filter(s=>s.includes("peak sampled")).map(escape)};
}).sort((a,b)=>a.users-b.users);
if (!runs.length) throw Error("Supply one or more results directories");
const endpoints = {ward:"Ward overview",send:"Send handover",review:"Review handover"};
const max = Math.max(1,...runs.flatMap(r=>Object.keys(endpoints).map(k=>r.m[k+"_ms"].values["p(95)"])));
console.log(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>CareFlow | API performance</title>
<style>
*{box-sizing:border-box}body{font:16px/1.55 system-ui,sans-serif;color:#102d49;background:#f3f8fc;margin:0}
main{max-width:970px;margin:auto;padding:4vw}header,section{background:white;border-radius:18px;margin:18px 0;padding:clamp(16px,3vw,34px);break-inside:avoid}
header{background:#102d49;color:white}header b{color:#6defdc;letter-spacing:.15em}h1,h2,p{margin:0 0 12px}h1{font-size:clamp(28px,5vw,46px);letter-spacing:-.04em;line-height:1.2}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:10px 5px;border-bottom:1px solid #d6e2ec;text-align:right;white-space:nowrap}
td:first-child,th:first-child{text-align:left}small{color:#49647d}div{overflow:auto}
.bar{display:grid;grid-template-columns:72px 1fr 90px;align-items:center;gap:8px;margin:5px 0}
i{display:block;height:12px;border-radius:6px;background:#0c8d86}.bar strong{text-align:right}h3{font-size:16px;margin:16px 0 4px}
@media print{body{background:white;font-size:12px}main{padding:0}section,header{padding:12px;margin:5px 0}section:nth-of-type(3){break-before:page}*{print-color-adjust:exact}}
</style><main><header><b>CAREFLOW / PERFORMANCE</b><h1>Ward API under load</h1>Local Docker · k6 · PostgreSQL 18 · Synthetic records</header>
<section><h2>Workload results</h2><div><table><thead><tr><th>Staff</th><th>Duration</th><th>Requests</th><th>Req/s</th><th>Failed</th><th>Sent</th><th>Reviewed</th><th>Pending</th><th>Result</th></tr></thead><tbody>
${runs.map(r=>`<tr><td>${r.users}</td><td>${r.seconds}s</td><td>${r.count}</td><td>${(r.count/r.seconds).toFixed(2)}</td><td>${r.failed}</td><td>${r.notes[0]}</td><td>${r.notes[1]}</td><td>${r.notes[0]-r.notes[1]}</td><td>${r.status}</td></tr>`).join("")}
</tbody></table></div><small>Reviews counted at shutdown. A handover sent near the end can still be pending.</small></section>
<section><h2>95th percentile response time</h2><p>95% of requests completed within the displayed time. Shorter bars are faster.</p>
${Object.entries(endpoints).map(([k,label])=>`<h3>${label}</h3>`+runs.map(r=>{
const ms=r.m[k+"_ms"].values["p(95)"];
return `<div class="bar"><span>${r.users} staff</span><i style="width:${100*ms/max}%"></i><strong>${ms.toFixed(1)} ms</strong></div>`;
}).join("")).join("")}</section>
<section><h2>99th percentile response time</h2><div><table><thead><tr><th>Staff</th><th>Ward</th><th>Send</th><th>Review</th></tr></thead><tbody>
${runs.map(r=>`<tr><td>${r.users}</td>${Object.keys(endpoints).map(k=>`<td>${r.m[k+"_ms"].values["p(99)"].toFixed(1)} ms</td>`).join("")}</tr>`).join("")}
</tbody></table></div></section>
<section><h2>Container samples</h2>${runs.map(r=>`<h3>${r.users} staff · ${r.tag} · ${r.date}</h3>${r.resources.join("<br>")}`).join("")}
<p><small>Periodic samples include setup. Docker reports 100% CPU per fully used core.</small></p></section>
<section><h2>How to interpret this run</h2>
<p>Distinct HCA and nurse accounts signed in sequentially before load started. Each staff member read a two-patient ward with 0.5–1.5 seconds between iterations. HCAs sent handovers every fourth iteration. Nurses reviewed pending notes.</p>
<p>Targets per operation were p95 below 500 ms and p99 below 1 second. Every response check must pass. Throughput uses the scheduled duration and excludes setup.</p>
<p>These results cover an isolated API and memory-backed database. They do not establish a maximum user count or predict browser, TLS or cloud performance.</p></section></main></html>`);
