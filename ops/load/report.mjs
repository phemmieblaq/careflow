import {readFileSync, writeFileSync} from "node:fs";
const [, , dir, result] = process.argv;
const read = name => readFileSync(dir+"/"+name,"utf8").trim();
const {metrics:m, checks} = JSON.parse(read("summary.json"));
const [sent, reviewed] = read("handovers.txt").split("|").map(Number);
const lines = read("resources.txt").split("\n");
const values = key => m[key].values;
const req = values("workflow_requests").count;
const failed = values("workflow_errors").passes;
const pass = result === "0" && sent > 0 && reviewed > 0 && sent === values("send_ms").count &&
  reviewed === values("review_ms").count && !checks.some(c => c.fails);
const report = [
  "# CareFlow API load test", "",
  new Date().toISOString()+" · "+process.env.LOAD_TAG+" · "+process.env.LOAD_USERS+" virtual users · "+process.env.LOAD_SECONDS+"s · "+(pass?"PASS":"FAIL"), "",
  "| Operation | Requests | Median ms | p95 ms | p99 ms |",
  "|---|---:|---:|---:|---:|",
];
for (const name of ["ward","send","review"]) {
  const v = values(name+"_ms");
  report.push("| "+name+" | "+v.count+" | "+["p(50)","p(95)","p(99)"].map(k=>v[k].toFixed(1)).join(" | ")+" |");
}
report.push("", req+" workflow requests · "+(req/Number(process.env.LOAD_SECONDS)).toFixed(2)+" requests/s over scheduled duration · "+failed+" failed requests",
  "", sent+" persisted handovers · "+reviewed+" reviewed by the end of the run", "");
for (const service of ["api","db"]) {
  const samples = lines.filter(row=>row.includes("-"+service+"-")).map(row=>row.split(/\s+/));
  const cpu = samples.map(s=>parseFloat(s[1]));
  const mem = samples.map(s=>parseFloat(s[2])*(s[2].endsWith("GiB")?1024:s[2].endsWith("KiB")?1/1024:1));
  if (samples.length) report.push(service+" peak sampled CPU "+Math.max(...cpu).toFixed(1)+"% · memory "+Math.max(...mem).toFixed(1)+" MiB · "+samples.length+" samples", "");
}
report.push("Local Docker API and temporary PostgreSQL. Setup logins excluded from workflow timings. Resource samples include setup. Synthetic data only.");
const markdown = report.join("\n")+"\n";
writeFileSync(dir+"/report.md",markdown);
console.log(markdown);
if (!pass) process.exitCode=1;
