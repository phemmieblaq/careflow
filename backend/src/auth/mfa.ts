import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import type { PoolClient } from "pg";
import { Problem } from "../shared/http.js";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
function key() {
  const value = process.env.CAREFLOW_MFA_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(value))
    throw new Problem(503, "MFA key unavailable");
  return Buffer.from(value, "hex");
}
function encrypt(id: string, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(id));
  return Buffer.concat([
    iv,
    cipher.update(secret),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function decrypt(id: string, value: string) {
  const data = Buffer.from(value, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([
    cipher.update(data.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}

// Caller holds the user row lock. Only the latest password challenge may complete.
export async function beginFactor(db: PoolClient, id: string, email: string) {
  const challenge = randomBytes(32).toString("hex");
  const secret = new Secret({ size: 20 });
  const {
    rows: [factor],
  } = await db.query(
    `INSERT INTO admin_factors(user_id,encrypted_secret,challenge_hash,challenge_until)
 VALUES($1,$2,$3,now()+interval '5 minutes')
 ON CONFLICT(user_id) DO UPDATE SET challenge_hash=excluded.challenge_hash,challenge_until=excluded.challenge_until,
 encrypted_secret=CASE WHEN admin_factors.enrolled THEN admin_factors.encrypted_secret ELSE excluded.encrypted_secret END
 RETURNING enrolled`,
    [id, encrypt(id, secret.base32), digest(challenge)],
  );
  if (factor.enrolled) return { challenge };
  const uri = new TOTP({ issuer: "CareFlow", label: email, secret }).toString();
  return {
    challenge,
    setup: secret.base32,
    qr: await QRCode.toDataURL(uri, { width: 240 }),
  };
}

// Return failure instead of throwing so failed-attempt counters commit.
export async function checkFactor(
  db: PoolClient,
  id: string,
  input: unknown,
  challenge?: string,
) {
  const {
    rows: [f],
  } = await db.query(
    `SELECT * FROM admin_factors WHERE user_id=$1 AND (locked_until IS NULL OR locked_until<=now())
 AND (($2::text IS NULL AND enrolled) OR (challenge_hash=$2 AND challenge_until>now())) FOR UPDATE`,
    [id, challenge ? digest(challenge) : null],
  );
  if (!f) return null;
  const code = typeof input === "string" ? input.trim() : "";
  const now = Date.now();
  const delta = /^\d{6}$/.test(code)
    ? new TOTP({ secret: decrypt(id, f.encrypted_secret) }).validate({
        token: code,
        timestamp: now,
        window: 1,
      })
    : null;
  const step = delta === null ? -1 : Math.floor(now / 30000) + delta;
  const backup = f.enrolled && f.backups.includes(digest(code));
  if (!backup && step <= Number(f.last_step)) {
    await db.query(
      `UPDATE admin_factors SET failures=(failures+1)%5,
 locked_until=CASE WHEN failures>=4 THEN now()+interval '15 minutes' END WHERE user_id=$1`,
      [id],
    );
    return null;
  }
  const codes: string[] = f.enrolled
    ? []
    : Array.from({ length: 10 }, () => randomBytes(10).toString("hex"));
  await db.query(
    `UPDATE admin_factors SET enrolled=true,last_step=greatest(last_step,$2),failures=0,locked_until=NULL,
 challenge_hash=NULL,challenge_until=NULL,backups=CASE WHEN enrolled THEN array_remove(backups,$3) ELSE $4::text[] END WHERE user_id=$1`,
    [id, step, digest(code), codes.map(digest)],
  );
  return { codes };
}
export const challengeDigest = digest;
