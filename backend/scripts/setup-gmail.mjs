import { readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";

const root = fileURLToPath(new URL("../../", import.meta.url));
const file = root + ".env";

async function setup() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw Error("Run this command from an interactive terminal.");
  }
  const original = readFileSync(file, "utf8");
  const { SMTP_USER: user, SMTP_FROM: from } = parseEnv(original);
  if (!user?.endsWith("@gmail.com") || user !== from)
    throw Error("Set SMTP_USER and SMTP_FROM to the same Gmail address.");
  console.log(
    "CareFlow will send real messages from",
    user,
    "to each recipient.",
  );
  const pass = execFileSync(
    "/bin/bash",
    [
      "-c",
      'read -r -s -p "Gmail app password (hidden): " pass || exit 1; printf "\\n" >&2; printf "%s" "$pass"',
    ],
    { stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" },
  )
    .replace(/^\u001b\[200~|\u001b\[201~$/g, "")
    .replace(/[\s\u200B-\u200D\u2060]/gu, "");
  if (!pass)
    throw Error(
      "No input received. Paste the Google app password before pressing Enter.",
    );
  if (/^\d{6}$/.test(pass))
    throw Error(
      "A six-digit code cannot be used for Gmail SMTP. Generate an app password at https://myaccount.google.com/apppasswords",
    );
  if (pass.length !== 16)
    throw Error(
      `Received ${pass.length} characters after removing spaces. Copy all 16 characters from Google App Passwords.`,
    );
  if (!/^[a-zA-Z0-9]+$/.test(pass))
    throw Error("Paste only the app password, without quotes or punctuation.");

  const smtp = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  try {
    await smtp.verify();
  } catch (error) {
    // Never log SMTP responses or authentication payloads.
    const reason =
      error.code === "EAUTH"
        ? `Gmail rejected sign-in for ${user}. Check the exact email in Google and generate an app password under that account.`
        : ["EDNS", "ENOTFOUND", "EAI_AGAIN"].includes(error.code)
          ? "Cannot resolve smtp.gmail.com. Check DNS and your network."
          : ["ETIMEDOUT", "ECONNECTION", "ESOCKET"].includes(error.code)
            ? "Connection to smtp.gmail.com on port 465 failed. Check network and TLS settings."
            : "Gmail verification failed.";
    const status = Number.isInteger(error.responseCode)
      ? ` SMTP ${error.responseCode}.`
      : "";
    throw Error(reason + status + " No settings were changed.");
  } finally {
    smtp.close();
  }

  let updated = original;
  for (const [key, value] of Object.entries({
    SMTP_HOST: "smtp.gmail.com",
    SMTP_PORT: "465",
    SMTP_PASSWORD: pass,
  })) {
    const line = new RegExp("^" + key + "=.*$", "gm");
    if (updated.match(line)?.length !== 1)
      throw Error("Check " + key + " in .env.");
    updated = updated.replace(line, key + "=" + value);
  }
  if (readFileSync(file, "utf8") !== original)
    throw Error(".env changed. Retry setup.");
  const temp = file + "." + randomUUID();
  writeFileSync(temp, updated, { mode: 0o600, flag: "wx" });
  try {
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
  console.log(
    "Gmail verified. Restarting the backend with real email enabled.",
  );
  execFileSync(
    "docker",
    ["compose", "up", "-d", "--no-deps", "--force-recreate", "backend"],
    { cwd: root, stdio: "inherit" },
  );
}
setup().catch((error) => {
  console.error(
    error.code || error.status
      ? "Setup interrupted. Check Docker and terminal access."
      : error.message,
  );
  process.exitCode = 1;
});
