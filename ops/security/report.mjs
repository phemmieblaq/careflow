// Only emit safe fields. Trivy JSON can include matched credentials and source.
import { readFileSync } from "node:fs";
let report;
try {
  report = JSON.parse(readFileSync(0, "utf8"));
} catch {
  throw Error("Scanner did not return valid JSON");
}
if (report.SchemaVersion !== 2 || !report.ArtifactName) throw Error("Invalid scan report");
let blocked = 0;
let total = 0;
const locks = new Set();
for (const result of report.Results ?? []) {
  if (result.Type === "npm") locks.add(result.Target);
  for (const issue of result.Secrets ?? []) {
    console.log("SECRET", result.Target, "line", issue.StartLine, issue.RuleID);
    blocked++;
  }
  for (const issue of result.Vulnerabilities ?? []) {
    total++;
    const gate = ["HIGH","CRITICAL"].includes(issue.Severity) && !!issue.FixedVersion;
    if (gate) blocked++;
    console.log(gate ? "BLOCK" : "REVIEW", issue.Severity, issue.VulnerabilityID,
      issue.PkgName, issue.InstalledVersion, issue.FixedVersion || "no fix listed", result.Target);
  }
}
if (process.argv[2] === "dependencies") {
  for (const app of ["backend","frontend"]) {
    if (![...locks].some(path => path.endsWith(app + "/package-lock.json"))) {
      throw Error("Missing dependency coverage for " + app);
    }
  }
}
if (process.argv[2]?.startsWith("careflow-") &&
    !report.Results?.some(result => result.Class === "os-pkgs" && result.Packages?.length)) {
  throw Error("Missing OS package inventory");
}
console.log(process.argv[2], "vulnerabilities:", total, "blocking findings:", blocked);
if (blocked) process.exitCode = 1;
