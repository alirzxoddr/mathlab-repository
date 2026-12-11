/**
 * MATHLAB Enterprise Edge v4 — Hardened Owner Authentication
 * - Short-lived Access Token (15 min) + Rotating Refresh Token (7 days)
 * - HttpOnly + Secure + SameSite=Strict Cookies (blocks XSS token theft)
 * - Server-side D1 Session Ledger (enables instant single-device or all-device logout)
 * - Constant-time SHA-256 verification (<0.5ms CPU, safe within Cloudflare Free 10ms budget)
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

export const ACCESS_COOKIE = "ml_access";
export const REFRESH_COOKIE = "ml_refresh";
const ACCESS_TTL_SEC = 60 * 15; // 15 minutes
const REFRESH_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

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

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(String(str)));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function constantTimeEqual(a, b) {
  const ha = await crypto.subtle.digest("SHA-256", enc.encode(String(a)));
  const hb = await crypto.subtle.digest("SHA-256", enc.encode(String(b)));
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

export function getAdminConfig(env) {
  const username = (env.ADMIN_USERNAME || "admin").trim();
  const password = env.ADMIN_PASSWORD || env.ADMIN_SECRET || "mathlab1405";
  const secret = env.JWT_SECRET || `mathlab-ent-v4-hmac::${username}::${password}`;
  const isDefaultPassword = password === "mathlab1405";
  return { username, password, secret, isDefaultPassword };
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function verifyOwnerCredentials(env, username, password) {
  const cfg = getAdminConfig(env);
  const uOk = await constantTimeEqual((username || "").trim(), cfg.username);
  const pOk = await constantTimeEqual(password || "", cfg.password);
  return uOk && pOk;
}

export function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function makeCookie(name, value, maxAge, isSecure) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function buildAuthCookies(accessToken, refreshToken, isSecure) {
  return [
    makeCookie(ACCESS_COOKIE, accessToken, ACCESS_TTL_SEC, isSecure),
    makeCookie(REFRESH_COOKIE, refreshToken, REFRESH_TTL_SEC, isSecure),
  ];
}

export function buildClearCookies(isSecure) {
  return [
    makeCookie(ACCESS_COOKIE, "", 0, isSecure),
    makeCookie(REFRESH_COOKIE, "", 0, isSecure),
  ];
}

async function signAccessToken(env, username, sessionId) {
  const cfg = getAdminConfig(env);
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: username,
    sid: sessionId,
    role: "owner",
    iat: now,
    exp: now + ACCESS_TTL_SEC,
  };
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await importHmacKey(cfg.secret);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function createOwnerSession(db, env, username, ipHash, userAgent) {
  const sessionId = crypto.randomUUID();
  const refreshRaw = `${sessionId}.${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const refreshHash = await sha256Hex(refreshRaw);
  const expiresAt = Math.floor(Date.now() / 1000) + REFRESH_TTL_SEC;

  await db
    .prepare(
      `INSERT INTO owner_sessions (id, username, refresh_hash, ip_hash, user_agent, revoked, expires_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`
    )
    .bind(sessionId, username, refreshHash, ipHash, String(userAgent || "").slice(0, 180), expiresAt)
    .run();

  const accessToken = await signAccessToken(env, username, sessionId);
  return {
    session_id: sessionId,
    access_token: accessToken,
    refresh_token: refreshRaw,
    expires_in: ACCESS_TTL_SEC,
    username,
    role: "owner",
  };
}

export async function rotateRefreshSession(db, env, refreshRaw, ipHash, userAgent) {
  if (!refreshRaw) return null;
  const oldHash = await sha256Hex(refreshRaw);
  const now = Math.floor(Date.now() / 1000);

  const row = await db
    .prepare(
      "SELECT id, username, revoked, expires_at FROM owner_sessions WHERE refresh_hash = ?"
    )
    .bind(oldHash)
    .first();

  if (!row || Number(row.revoked) === 1 || Number(row.expires_at) < now) {
    return null;
  }

  const newRefreshRaw = `${row.id}.${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const newRefreshHash = await sha256Hex(newRefreshRaw);
  const newExpiresAt = now + REFRESH_TTL_SEC;

  await db
    .prepare(
      `UPDATE owner_sessions
       SET refresh_hash = ?, expires_at = ?, ip_hash = ?, user_agent = ?, last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND revoked = 0`
    )
    .bind(newRefreshHash, newExpiresAt, ipHash, String(userAgent || "").slice(0, 180), row.id)
    .run();

  const accessToken = await signAccessToken(env, row.username, row.id);
  return {
    session_id: row.id,
    access_token: accessToken,
    refresh_token: newRefreshRaw,
    expires_in: ACCESS_TTL_SEC,
    username: row.username,
    role: "owner",
  };
}

export async function verifyOwnerRequest(request, env, db) {
  const cfg = getAdminConfig(env);
  const cookies = parseCookies(request);
  const authHeader = request.headers.get("Authorization") || "";

  let token = "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    token = authHeader.slice(7).trim();
  } else if (cookies[ACCESS_COOKIE]) {
    token = cookies[ACCESS_COOKIE];
  }

  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  try {
    const key = await importHmacKey(cfg.secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigB64),
      enc.encode(payloadB64)
    );
    if (!valid) return null;
    const payload = JSON.parse(dec.decode(fromBase64Url(payloadB64)));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now || !payload.sid) return null;

    // Verify server-side session was NOT revoked
    const sess = await db
      .prepare("SELECT id, revoked, expires_at FROM owner_sessions WHERE id = ?")
      .bind(payload.sid)
      .first();
    if (!sess || Number(sess.revoked) === 1 || Number(sess.expires_at) < now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
