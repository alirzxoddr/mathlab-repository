/**
 * MATHLAB v8.0 — Full Student Account & Authentication Engine
 * - Phone-based registration & login (Iranian 09XXXXXXXXX normalization, Persian/Arabic digits supported)
 * - WebCrypto PBKDF2-SHA256 salted password hashing (native C++ <2ms CPU on Cloudflare Workers)
 * - HttpOnly + Secure + SameSite=Strict `ml_user` session cookie (30 days)
 */

import { parseCookies } from "./auth.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

export const USER_COOKIE = "ml_user";
const USER_COOKIE_TTL = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERS = 35000;

function toHex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toBase64Url(bytes) {
  let bin = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function normalizeDigits(str) {
  return String(str || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

export function normalizeIranPhone(raw) {
  let s = normalizeDigits(raw).replace(/[\s\-()]/g, "");
  if (s.startsWith("+98")) s = "0" + s.slice(3);
  else if (s.startsWith("0098")) s = "0" + s.slice(4);
  else if (s.startsWith("98") && s.length === 12) s = "0" + s.slice(2);
  else if (s.startsWith("9") && s.length === 10) s = "0" + s;
  return s;
}

export function isValidIranPhone(phone) {
  return /^09\d{9}$/.test(phone);
}

export async function hashUserPassword(password, saltHex = "") {
  const salt = saltHex || toHex(crypto.getRandomValues(new Uint8Array(16)));
  const keyMat = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(password)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(`mlab-u8::${salt}`),
      iterations: PBKDF2_ITERS,
      hash: "SHA-256",
    },
    keyMat,
    256
  );
  return { salt, hash: toHex(bits) };
}

export async function verifyUserPassword(password, saltHex, expectedHash) {
  const { hash } = await hashUserPassword(password, saltHex);
  const a = enc.encode(hash);
  const b = enc.encode(String(expectedHash || ""));
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function getUserSigningSecret(env) {
  return (
    env.JWT_SECRET ||
    env.VAULT_MASTER_KEY ||
    env.ADMIN_PASSWORD ||
    "mathlab-user-session-v8-default"
  );
}

async function importUserHmacKey(env) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(`mlab-user-cookie-v8::${getUserSigningSecret(env)}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createUserSessionToken(env, userRow) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    typ: "user",
    uid: userRow.id,
    phone: userRow.phone,
    iat: now,
    exp: now + USER_COOKIE_TTL,
  };
  const b64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await importUserHmacKey(env);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(b64));
  return `${b64}.${toBase64Url(new Uint8Array(sig))}`;
}

export function buildUserCookie(token, isSecure) {
  const parts = [
    `${USER_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${USER_COOKIE_TTL}`,
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearUserCookie(isSecure) {
  const parts = [`${USER_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export async function verifyUserSession(request, env, db) {
  const cookies = parseCookies(request);
  const raw = cookies[USER_COOKIE];
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [b64, sigB64] = parts;
  try {
    const key = await importUserHmacKey(env);
    const ok = await crypto.subtle.verify("HMAC", key, fromBase64Url(sigB64), enc.encode(b64));
    if (!ok) return null;
    const payload = JSON.parse(dec.decode(fromBase64Url(b64)));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.uid || payload.typ !== "user" || Number(payload.exp || 0) < now) return null;

    const user = await db
      .prepare(
        "SELECT id, full_name, phone, grade, status, created_at, last_login_at FROM student_accounts WHERE id = ?"
      )
      .bind(payload.uid)
      .first();
    if (!user || user.status !== "active") return null;
    return user;
  } catch {
    return null;
  }
}
