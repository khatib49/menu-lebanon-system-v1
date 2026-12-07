import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** scrypt password hashes, stored as `salt:hash` in hex. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 32).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) {
    return false;
  }
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

/** A new random password, shown once. */
export function generatePassword(): string {
  return randomBytes(9).toString("base64url");
}

/** Owner password of the sample businesses: DEMO_OWNER_PASSWORD, or "demo1234". */
export function demoOwnerPassword(): string {
  return process.env.DEMO_OWNER_PASSWORD || "demo1234";
}
