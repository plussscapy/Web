import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const iterations = 100_000;

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET?.trim();
  return secret && Buffer.byteLength(secret) >= 32 ? secret : null;
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function authDigest(purpose: string, value: string) {
  const secret = getAuthSecret();
  if (!secret) throw new Error("AUTH_SECRET is required");
  return createHmac("sha256", secret).update(purpose).update("\0").update(value).digest("hex");
}

async function passwordDigest(password: string, salt: string) {
  // Pepper the password before PBKDF2. Deployed workerd versions cap Web Crypto at 100k iterations.
  const input = Buffer.from(authDigest("password", password), "hex");
  const key = await crypto.subtle.importKey("raw", input, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", salt: Buffer.from(salt, "hex"), iterations,
  }, key, 256);
  return Buffer.from(bits);
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const digest = await passwordDigest(password, salt);
  return `${salt}:${digest.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string | null | undefined) {
  const parts = /^([a-f0-9]{32}):([a-f0-9]{64})$/.exec(encoded ?? "");
  // Do the same amount of password work for an email that does not exist.
  const digest = await passwordDigest(password, parts?.[1] ?? "0".repeat(32));
  const expected = Buffer.from(parts?.[2] ?? "0".repeat(64), "hex");
  return timingSafeEqual(digest, expected) && Boolean(parts);
}

export function normalizeEmail(input: unknown) {
  if (typeof input !== "string" || input.length > 320) return null;
  const email = input.trim().toLowerCase();
  const local = email.split("@")[0];
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  return email.length <= 254 &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(email)
    ? email : null;
}

export function readPassword(input: unknown, minimumLength = 1) {
  return typeof input === "string" && input.length <= 256 && [...input].length >= minimumLength
    ? input : null;
}
