import { stdin, stdout } from "node:process";
import { prompts } from "./terminal.js";
import { pool } from "../config/db.js";
import { Problem } from "../shared/http.js";
import { bootstrap } from "./bootstrap.js";

async function setup() {
  if (!stdin.isTTY || !stdout.isTTY)
    throw new Problem(
      400,
      "Run interactively with docker compose exec backend npm run create:superadmin",
    );
  const existing = await pool.query(
    "SELECT 1 FROM users WHERE role='super_admin' UNION ALL SELECT 1 FROM admin_access_log WHERE action='bootstrap'",
  );
  if (existing.rowCount)
    throw new Problem(409, "Super Admin setup has already been completed.");
  const { terminal, secret } = prompts();
  try {
    const first = await terminal.question("First name: ");
    const last = await terminal.question("Last name: ");
    const email = await terminal.question("Verified work email: ");
    const password = await secret("Password (15–128 characters, hidden): ");
    if (password !== (await secret("Confirm password: ")))
      throw new Problem(400, "Passwords do not match.");
    await bootstrap(first, last, email, password);
    console.log("Super Admin created. Sign in at /login.");
  } finally {
    terminal.close();
  }
}
try {
  await setup();
} catch (error) {
  console.error(
    error instanceof Problem
      ? error.message
      : "Setup failed. Check the database connection and migration 004.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
