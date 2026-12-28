import { pool } from "../config/db.js";
import { Problem } from "../shared/http.js";
import { recoverOwner } from "./owner-recovery.js";
import { prompts } from "./terminal.js";

async function reset() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Problem(400, "Use an interactive terminal.");
  const { terminal, secret } = prompts();
  try {
    const email = (await terminal.question("Super Admin email: "))
      .trim()
      .toLowerCase();
    const password = await secret("New password (15–128 characters): ");
    if (password !== (await secret("Confirm password: ")))
      throw new Problem(400, "Passwords do not match.");
    const factor = await secret("Google Authenticator or backup code: ");
    await recoverOwner(email, password, factor);
    console.log("Password reset. All sessions ended.");
  } finally {
    terminal.close();
  }
}
try {
  await reset();
} catch (error) {
  console.error(error instanceof Problem ? error.message : "Reset failed.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
