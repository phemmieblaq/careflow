import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

function check(result, mode = "secrets") {
  return spawnSync(process.execPath, [fileURLToPath(new URL("./report.mjs", import.meta.url)), mode], {
    input: JSON.stringify({ SchemaVersion: 2, ArtifactName: "fixture", Results: [result] }),
    encoding: "utf8",
  });
}
test("secrets fail without disclosing matched text", () => {
  const result = check({Secrets: [{RuleID:"demo", Match:"private-marker", Code:"private-marker"}]});
  assert.equal(result.status, 1);
  assert.match(result.stdout, /SECRET/);
  assert.doesNotMatch(result.stdout + result.stderr, /private-marker/);
});
test("fixed high and critical issues block a release", () => {
  for (const Severity of ["CRITICAL", "HIGH", "MEDIUM", "LOW"]) {
    const result = check({Vulnerabilities: [{Severity, FixedVersion:"2"}]});
    assert.equal(result.status, ["CRITICAL", "HIGH"].includes(Severity) ? 1 : 0);
  }
});
test("high findings without fixes remain visible", () => {
  const result = check({Vulnerabilities:[{Severity:"HIGH"}]});
  assert.equal(result.status, 0);
  assert.match(result.stdout, /REVIEW/);
});
test("incomplete inventories cannot pass", () => {
  for (const mode of ["dependencies","careflow-backend:demo"]) {
    assert.notEqual(check({}, mode).status, 0);
  }
});
