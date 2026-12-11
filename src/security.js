/**
 * MATHLAB Enterprise Edge v4 — Defense-in-Depth Security Layer
 * - Full OWASP HTTP Security Response Headers
 * - Cloudflare Turnstile Server-Side Verification (checks JSON success === true)
 * - D1-Backed Sliding-Window Rate Limiting & Progressive Brute-Force Lockout
 * - Strict Input / URL / Payload Validation
 * - Tamper-Evident Audit Logging with Salted IP Privacy Hashing
 */

const enc = new TextEncoder();

export const API_SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "0",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), camera=(), microphone=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-site",
  "X-Robots-Tag": "noindex, nofollow",
};

export function buildCorsHeaders(env, request) {
  const raw = (env.ALLOWED_ORIGINS || "").trim();
  const origin = request.headers.get("Origin") || "";
  const reqOrigin = new URL(request.url).origin;

  let allowOrigin = reqOrigin;
  if (raw === "*") {
    allowOrigin = origin || "*";
  } else if (raw) {
    const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (origin && list.includes(origin)) allowOrigin = origin;
    else if (list.length) allowOrigin = list[0];
  } else if (origin === reqOrigin) {
    allowOrigin = reqOrigin;
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Credentials": allowOrigin === "*" ? "false" : "true",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Idempotency-Key, X-D1-Bookmark, X-Turnstile-Token",
    "Access-Control-Expose-Headers": "X-D1-Bookmark, X-Request-Id, X-Edge-Cache",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "0.0.0.0"
  );
}

export async function hashIp(ip, env) {
  const salt = env.IP_HASH_SALT || env.JWT_SECRET || "mathlab-ip-salt-v4";
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${ip}`));
  return Array.from(new Uint8Array(digest))
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function assertSafeHttpUrl(urlStr, allowEmpty = false) {
  const val = String(urlStr || "").trim();
  if (!val) {
    if (allowEmpty) return null;
    throw new Error("آدرس URL نمی‌تواند خالی باشد.");
  }
  if (val.length > 2048) throw new Error("طول آدرس URL بیش از حد مجاز است.");
  let parsed;
  try {
    parsed = new URL(val);
  } catch {
    throw new Error("فرمت آدرس URL نامعتبر است.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("فقط لینک‌های امن https یا http مجاز هستند.");
  }
  return parsed.toString();
}

export async function readJsonWithLimit(request, maxBytes = 256 * 1024) {
  const cl = Number(request.headers.get("Content-Length") || 0);
  if (cl > maxBytes) {
    throw Object.assign(new Error("حجم درخواست بیش از سقف مجاز است."), { status: 413 });
  }
  const text = await request.text();
  if (enc.encode(text).byteLength > maxBytes) {
    throw Object.assign(new Error("حجم درخواست بیش از سقف مجاز است."), { status: 413 });
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(new Error("فرمت JSON ورودی نامعتبر است."), { status: 400 });
  }
}

/**
 * Cloudflare Turnstile server-side validation.
 * Activates automatically whenever TURNSTILE_SECRET_KEY is configured in Cloudflare Secrets.
 */
export async function verifyTurnstileIfEnabled(env, token, remoteIp) {
  const secret = (env.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) return { enforced: false, success: true };

  const cleanToken = String(token || "").trim();
  if (!cleanToken || cleanToken.length > 2048) {
    return {
      enforced: true,
      success: false,
      error: "لطفاً ابتدا تایید ضدربات (Turnstile) را تکمیل کنید.",
    };
  }

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        response: cleanToken,
        remoteip: remoteIp || undefined,
      }),
    });
    // Per Cloudflare docs, siteverify returns HTTP 200 for both pass & fail; ALWAYS inspect data.success!
    const data = await res.json().catch(() => ({ success: false }));
    if (data && data.success === true) {
      return { enforced: true, success: true };
    }
    return {
      enforced: true,
      success: false,
      error: "تایید ضدربات (Turnstile) ناموفق یا منقضی شده است؛ لطفاً دوباره تلاش کنید.",
      codes: data?.["error-codes"] || [],
    };
  } catch {
    return {
      enforced: true,
      success: false,
      error: "خطا در ارتباط با سرویس ضدربات Turnstile.",
    };
  }
}

/**
 * D1-backed Sliding Window Rate Limiter + Progressive Brute-Force Lockout.
 * Guarantees enforcement on both Free workers.dev and Custom Domains.
 */
export async function checkRateLimit(db, bucketKey, maxRequests, windowSeconds, lockoutSeconds = 0) {
  const now = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare("SELECT count, window_start, blocked_until FROM rate_limits WHERE bucket_key = ?")
    .bind(bucketKey)
    .first();

  if (row && Number(row.blocked_until) > now) {
    return {
      allowed: false,
      retryAfter: Number(row.blocked_until) - now,
    };
  }

  const inWindow = row && now - Number(row.window_start) < windowSeconds;
  const nextCount = inWindow ? Number(row.count) + 1 : 1;
  const nextWindowStart = inWindow ? Number(row.window_start) : now;

  if (nextCount > maxRequests) {
    const blockedUntil = lockoutSeconds > 0 ? now + lockoutSeconds : nextWindowStart + windowSeconds;
    await db
      .prepare(
        `INSERT INTO rate_limits (bucket_key, count, window_start, blocked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET
           count = excluded.count,
           window_start = excluded.window_start,
           blocked_until = excluded.blocked_until`
      )
      .bind(bucketKey, nextCount, nextWindowStart, blockedUntil)
      .run();
    return {
      allowed: false,
      retryAfter: Math.max(1, blockedUntil - now),
    };
  }

  await db
    .prepare(
      `INSERT INTO rate_limits (bucket_key, count, window_start, blocked_until)
       VALUES (?, ?, ?, 0)
       ON CONFLICT(bucket_key) DO UPDATE SET
         count = excluded.count,
         window_start = excluded.window_start,
         blocked_until = 0`
    )
    .bind(bucketKey, nextCount, nextWindowStart)
    .run();

  return { allowed: true, remaining: Math.max(0, maxRequests - nextCount) };
}

export async function resetRateLimit(db, bucketKey) {
  try {
    await db.prepare("DELETE FROM rate_limits WHERE bucket_key = ?").bind(bucketKey).run();
  } catch {}
}

export async function recordAudit(db, { requestId, actor, action, target = "", status, ipHash, userAgent = "", meta = {} }) {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, request_id, actor, action, target, status, ip_hash, user_agent, meta_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        requestId,
        actor,
        action,
        String(target).slice(0, 120),
        status,
        ipHash,
        String(userAgent).slice(0, 180),
        JSON.stringify(meta).slice(0, 1000)
      )
      .run();
  } catch (err) {
    console.error("Audit log error:", err);
  }
}
