import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, result) => (err ? reject(err) : resolve(result)),
    ),
  );
  const hash = [
    "scrypt",
    131072,
    8,
    1,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
  return hash;
}

export async function verifyPassword(password: string, encoded?: string) {
  const parts = encoded?.split("$");
  const salt = parts?.[4] ? Buffer.from(parts[4], "base64") : randomBytes(16);
  const expected = Buffer.from(parts?.[5] ?? "", "base64");
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (error, result) => (error ? reject(error) : resolve(result)),
    ),
  );
  return expected.length === key.length && timingSafeEqual(expected, key);
}
