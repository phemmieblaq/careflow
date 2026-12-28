import { transaction, Problem } from "../shared/http.js";
import { checkFactor } from "../auth/mfa.js";
import { replace, confirmation } from "../auth/recovery.js";

export async function recoverOwner(
  email: string,
  password: string,
  factor: string,
) {
  const account = await transaction(async (db) => {
    const {
      rows: [user],
    } = await db.query(
      "SELECT id,email FROM users WHERE email=$1 AND role='super_admin' AND is_active FOR UPDATE",
      [email],
    );
    if (!user || !(await checkFactor(db, user.id, factor))) return null;
    await replace(db, user.id, password, "password_reset");
    return user;
  });
  if (!account)
    throw new Problem(
      403,
      "Verification failed. Check enrolment, email and code.",
    );
  confirmation(account);
}
