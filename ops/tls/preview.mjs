import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { once } from "node:events";

const { chromium } = createRequire(new URL("../../frontend/package.json", import.meta.url))("playwright");
const cert = new X509Certificate(readFileSync("ops/.state/tls/stage.crt"));
assert.equal(cert.checkHost("careflow.localhost"), "careflow.localhost");
assert.ok(Date.now() >= Date.parse(cert.validFrom) && Date.now() < Date.parse(cert.validTo));
const pin = createHash("sha256").update(cert.publicKey.export({ type: "spki", format: "der" })).digest("base64");
const headless = process.argv.includes("--test");
const forward = spawn("ops/helmctl", ["--stage", "serve"], {stdio:["ignore", "pipe", "inherit"]});
let browser;
try {
  const timeout = setTimeout(() => forward.kill(), 20000);
  const ports = new Set();
  for await (const line of createInterface({input: forward.stdout})) {
    const match = line.match(/127\.0\.0\.1:(3600|8443) ->/);
    if (match) ports.add(match[1]);
    if (ports.size === 2) break;
  }
  clearTimeout(timeout);
  assert.equal(ports.size, 2, "Check the staging deployment and free ports 3600 and 8443");
  // Trust only this key in the isolated preview process. Leave the OS trust store alone.
  browser = await chromium.launch({channel:"chrome", headless, args:[
    "--ignore-certificate-errors-spki-list=" + pin,
    "--host-resolver-rules=MAP careflow.localhost 127.0.0.1",
  ]});
  const page = await browser.newPage({reducedMotion:"reduce"});
  const response = await page.goto("http://127.0.0.1:3600/login");
  assert.equal(response.status(), 200);
  assert.equal(page.url(), "https://careflow.localhost:8443/login");
  await page.getByLabel("Work email").waitFor();
  await page.getByRole("button", {name:"Log in", exact:true}).waitFor();
  console.log("CareFlow login loaded at", page.url());
  if (!headless) await once(page, "close");
} finally {
  forward.kill();
  await browser?.close();
}
