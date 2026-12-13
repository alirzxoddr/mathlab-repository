/**
 * MATHLAB Enterprise Edge v4 + v8.5 Zero-Cost OTP & Multi-Purchase Upgrade
 * Architecture:
 *  - Zero Cold Start Cloudflare Workers (V8 Isolates across 300+ global edge POPs)
 *  - Cloudflare D1 Global Read Replication via Sessions API (withSession + x-d1-bookmark)
 *  - Full OWASP Security Headers on both Static Assets (_headers) & Dynamic API responses
 *  - HttpOnly + Secure + SameSite=Strict Cookies + Rotating Revocable Refresh Sessions
 *  - D1 Sliding-Window Rate Limiting & Progressive Brute-Force Lockout
 *  - Cloudflare Turnstile Bot Protection (free unlimited challenges)
 *  - Tamper-Evident Security Audit Logs + Request Tracing (X-Request-Id)
 *  - Multi-Cloud S3 Pool (Backblaze B2 + ArvanCloud + Cloudflare R2 + Custom S3)
 *  - Zero-Cost Smart Waterfall OTP (Bale Safir -> Telegram Direct -> Email -> Telegram Self-Service -> Admin Fallback)
 */

import {
  buildAuthCookies,
  buildClearCookies,
  createOwnerSession,
  getAdminConfig,
  parseCookies,
  REFRESH_COOKIE,
  rotateRefreshSession,
  verifyOwnerCredentials,
  verifyOwnerRequest,
} from "./auth.js";
import {
  abortMultipartUpload,
  allocateFloatingSegments,
  buildObjectKey,
  buildPublicOrSignedUrl,
  completeMultipartUpload,
  createMultipartUpload,
  getStorageNodes,
  presignMultipartPartUrl,
  presignS3Url,
  presignS3UrlBatch,
  purgeShardPrefixObjects,
  putObjectToS3,
  selectBestNode,
} from "./s3.js";
import {
  API_SECURITY_HEADERS,
  assertSafeHttpUrl,
  buildCorsHeaders,
  checkRateLimit,
  getClientIp,
  hashIp,
  readJsonWithLimit,
  recordAudit,
  resetRateLimit,
  verifyTurnstileIfEnabled,
} from "./security.js";
import {
  addMonthlyUploadUsage,
  buildClearStudentCookie,
  buildEncryptedHlsPlaylist,
  buildStudentCookie,
  createPlaybackToken,
  createStudentSessionCookieValue,
  decryptVideoKeyFromStorage,
  encryptVideoKeyForStorage,
  generateAccessCode,
  getCurrentMonthKey,
  getMonthlyUploadUsage,
  hashAccessCode,
  isScopeEntitled,
  normalizeAccessCode,
  verifyPlaybackToken,
  verifyStudentSession,
} from "./vault.js";
import {
  deleteTelegramMessages,
  getTelegramConfig,
  streamFileFromTelegram,
  TG_MAX_CHUNK_BYTES,
  uploadBlobToTelegram,
} from "./telegram.js";
import {
  buildClearUserCookie,
  buildUserCookie,
  createUserSessionToken,
  hashUserPassword,
  isValidIranPhone,
  normalizeIranPhone,
  verifyUserPassword,
  verifyUserSession,
} from "./accounts.js";
import {
  getPaymentSettings,
  requestPaypingPayment,
  requestZarinpalPayment,
  requestZibalPayment,
  verifyPaypingPayment,
  verifyZarinpalPayment,
  verifyZibalPayment,
} from "./payments.js";
import {
  allocateUniquePayableAmount,
  computeSmsDedupHash,
  constantTimeSecretMatch,
  generateWebhookSecret,
  isSenderAllowed,
  normalizeSender,
  parseIranianBankDepositSms,
} from "./smart_c2c.js";
import {
  ensureV85Schema,
  fulfillPaidOrderMultiLicense,
  grantCourseMultiLicense,
  handleForgotPasswordRequest,
  handleResetPasswordConfirm,
  handleSaveRecoveryEmail,
  handleTelegramOtpUpdate,
  setupTelegramOtpWebhook,
} from "./zero_cost_otp.js";
import {
  applyWalletAndReferralDiscount,
  autoCaptureExamMistakes,
  creditReferralOnPaidOrder,
  ensureV90Schema,
  handleGrowthApi,
  recordReferralOnRegister,
  runWeeklyTelegramReports,
} from "./growth_engine.js";
import {
  ensureV100Schema,
  handleSignatureApi,
} from "./signature_engine.js";

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    negative_marking INTEGER NOT NULL DEFAULT 1,
    tags_json TEXT NOT NULL DEFAULT '[]',
    questions_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE NOT NULL,
    exam_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_id TEXT,
    answers_json TEXT NOT NULL DEFAULT '{}',
    correct_count INTEGER NOT NULL,
    wrong_count INTEGER NOT NULL,
    blank_count INTEGER NOT NULL,
    percentage REAL NOT NULL,
    estimated_taraz INTEGER NOT NULL,
    topic_breakdown_json TEXT NOT NULL DEFAULT '{}',
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    topic TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    video_url TEXT NOT NULL,
    pdf_url TEXT,
    duration_label TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS media_files (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    folder TEXT NOT NULL DEFAULT 'handouts',
    provider TEXT NOT NULL,
    bucket TEXT NOT NULL,
    object_key TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    url TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS owner_sessions (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    refresh_hash TEXT UNIQUE NOT NULL,
    ip_hash TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    revoked INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL,
    blocked_until INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_exams_created ON exams (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_exam_pct ON submissions (exam_id, percentage DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_created ON submissions (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_lessons_topic_created ON lessons (topic, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_media_created ON media_files (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON owner_sessions (username, revoked, expires_at)`,
  `CREATE TABLE IF NOT EXISTS video_vault (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT 'عمومی',
    description TEXT NOT NULL DEFAULT '',
    storage_node TEXT NOT NULL,
    provider TEXT NOT NULL,
    bucket TEXT NOT NULL,
    object_prefix TEXT NOT NULL,
    encryption_mode TEXT NOT NULL DEFAULT 'AES-128-HLS',
    encrypted_aes_key TEXT NOT NULL,
    aes_iv_hex TEXT NOT NULL,
    target_duration INTEGER NOT NULL DEFAULT 12,
    segments_json TEXT NOT NULL DEFAULT '[]',
    total_size_bytes INTEGER NOT NULL DEFAULT 0,
    duration_seconds REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'uploading',
    upload_month TEXT NOT NULL DEFAULT (strftime('%Y-%m', 'now')),
    access_tier TEXT NOT NULL DEFAULT 'locked',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS access_codes (
    id TEXT PRIMARY KEY,
    code_hash TEXT UNIQUE NOT NULL,
    code_preview TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_note TEXT NOT NULL DEFAULT '',
    allowed_scope TEXT NOT NULL DEFAULT '*',
    max_devices INTEGER NOT NULL DEFAULT 2,
    revoked INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS license_devices (
    id TEXT PRIMARY KEY,
    license_id TEXT NOT NULL,
    device_hash TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE(license_id, device_hash)
  )`,
  `CREATE TABLE IF NOT EXISTS monthly_upload_ledger (
    month_key TEXT PRIMARY KEY,
    uploaded_bytes INTEGER NOT NULL DEFAULT 0,
    video_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vault_status_created ON video_vault (status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_access_codes_active ON access_codes (revoked, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_license_devices_lic ON license_devices (license_id)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS student_accounts (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    grade TEXT NOT NULL DEFAULT 'دوازدهم تجربی',
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_login_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT 'ریاضی کنکور',
    description TEXT NOT NULL DEFAULT '',
    syllabus_json TEXT NOT NULL DEFAULT '[]',
    is_paid INTEGER NOT NULL DEFAULT 0,
    price_toman INTEGER NOT NULL DEFAULT 0,
    discount_price_toman INTEGER NOT NULL DEFAULT 0,
    valid_days INTEGER NOT NULL DEFAULT 180,
    max_devices INTEGER NOT NULL DEFAULT 2,
    access_scope TEXT NOT NULL DEFAULT '*',
    cover_theme TEXT NOT NULL DEFAULT 'blue',
    featured INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS payment_orders (
    id TEXT PRIMARY KEY,
    order_code TEXT UNIQUE NOT NULL,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_phone TEXT NOT NULL,
    amount_toman INTEGER NOT NULL DEFAULT 0,
    gateway TEXT NOT NULL,
    gateway_authority TEXT NOT NULL DEFAULT '',
    gateway_ref_id TEXT NOT NULL DEFAULT '',
    receipt_note TEXT NOT NULL DEFAULT '',
    receipt_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    issued_code_id TEXT NOT NULL DEFAULT '',
    issued_code_plain TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    paid_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS student_enrollments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    order_id TEXT,
    access_code_id TEXT,
    access_code_plain TEXT NOT NULL DEFAULT '',
    expires_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_courses_status_created ON courses (status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_user_created ON payment_orders (user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_auth ON payment_orders (gateway_authority)`,
  `CREATE INDEX IF NOT EXISTS idx_enroll_user ON student_enrollments (user_id, status)`,
  `CREATE TABLE IF NOT EXISTS sms_webhook_logs (
    id TEXT PRIMARY KEY,
    dedup_hash TEXT UNIQUE NOT NULL,
    sender TEXT NOT NULL DEFAULT '',
    raw_preview TEXT NOT NULL DEFAULT '',
    parsed_deposit INTEGER NOT NULL DEFAULT 0,
    extracted_toman INTEGER NOT NULL DEFAULT 0,
    matched_order_code TEXT NOT NULL DEFAULT '',
    result_status TEXT NOT NULL DEFAULT 'ignored',
    result_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sms_logs_created ON sms_webhook_logs (created_at DESC)`,
];

let schemaReady = false;

async function ensureSchema(env) {
  if (schemaReady || !env.DB) return;
  try {
    await env.DB.batch(SCHEMA_STATEMENTS.map((sql) => env.DB.prepare(sql)));
    const safeAlters = [
      "ALTER TABLE submissions ADD COLUMN user_id TEXT",
      "ALTER TABLE payment_orders ADD COLUMN payable_amount_toman INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE payment_orders ADD COLUMN unique_offset_toman INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE payment_orders ADD COLUMN expires_at_ts INTEGER NOT NULL DEFAULT 0",
    ];
    for (const sql of safeAlters) {
      try { await env.DB.prepare(sql).run(); } catch {}
    }
    await ensureV85Schema(env.DB);
    await ensureV90Schema(env.DB);
    await ensureV100Schema(env.DB);
    schemaReady = true;
  } catch (err) {
    console.error("Schema bootstrap error:", err);
  }
}

/**
 * Wraps env.DB in Cloudflare D1 Sessions API when available (enables zero-cost Global Read Replication).
 * Safely falls back to raw env.DB if running in older local runtimes.
 */
function openDbSession(env, request, forcePrimary = false) {
  if (!env.DB) return { db: null, getBookmark: () => "" };
  if (typeof env.DB.withSession === "function") {
    const incoming = request.headers.get("X-D1-Bookmark");
    const constraint = forcePrimary ? "first-primary" : incoming || "first-unconstrained";
    const session = env.DB.withSession(constraint);
    return {
      db: session,
      getBookmark: () => (typeof session.getBookmark === "function" ? session.getBookmark() || "" : ""),
    };
  }
  return { db: env.DB, getBookmark: () => "" };
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

async function purgeEdgeCache(origin, paths) {
  try {
    const cache = caches.default;
    await Promise.all(
      paths.map((p) => cache.delete(new Request(`${origin}${p}`, { method: "GET" })))
    );
  } catch {}
}

function mapExamRow(row, stripAnswers = true) {
  const questions = safeJsonParse(row.questions_json, []);
  const formattedQuestions = stripAnswers
    ? questions.map((q) => ({
        id: q.id,
        topic: q.topic || "عمومی",
        text: q.text,
        options: q.options,
        image_url: q.image_url || null,
      }))
    : questions;
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle || "",
    duration_minutes: Number(row.duration_minutes || 30),
    negative_marking: Boolean(row.negative_marking),
    tags: safeJsonParse(row.tags_json, []),
    questions: formattedQuestions,
    created_at: row.created_at,
  };
}

function mapCourseRow(row) {
  return {
    id: row.id,
    title: row.title,
    topic: row.topic || "ریاضی کنکور",
    description: row.description || "",
    syllabus: safeJsonParse(row.syllabus_json, []),
    is_paid: Boolean(Number(row.is_paid)),
    price_toman: Number(row.price_toman || 0),
    discount_price_toman: Number(row.discount_price_toman || 0),
    effective_price_toman:
      Number(row.is_paid) === 1
        ? Number(row.discount_price_toman || 0) > 0 && Number(row.discount_price_toman) < Number(row.price_toman)
          ? Number(row.discount_price_toman)
          : Number(row.price_toman || 0)
        : 0,
    valid_days: Number(row.valid_days || 180),
    max_devices: Number(row.max_devices || 2),
    access_scope: row.access_scope || row.topic || "*",
    cover_theme: row.cover_theme || "blue",
    featured: Boolean(Number(row.featured ?? 1)),
    status: row.status || "published",
    created_at: row.created_at,
  };
}

function mapLessonRow(row) {
  return {
    id: row.id,
    title: row.title,
    topic: row.topic,
    description: row.description || "",
    video_url: row.video_url,
    pdf_url: row.pdf_url || null,
    duration_label: row.duration_label || "",
    tags: safeJsonParse(row.tags_json, []),
    created_at: row.created_at,
  };
}

function mapSubmissionRow(row) {
  return {
    id: row.id,
    exam_id: row.exam_id,
    student_name: row.student_name,
    student_id: row.student_id,
    correct_count: row.correct_count,
    wrong_count: row.wrong_count,
    blank_count: row.blank_count,
    percentage: Number(row.percentage),
    estimated_taraz: row.estimated_taraz,
    topic_breakdown: safeJsonParse(row.topic_breakdown_json, {}),
    elapsed_seconds: row.elapsed_seconds,
    created_at: row.created_at,
  };
}

function validateExamPayload(body) {
  const title = String(body.title || "").trim();
  if (title.length < 2 || title.length > 200) {
    throw Object.assign(new Error("عنوان آزمون باید بین ۲ تا ۲۰۰ کاراکتر باشد."), { status: 400 });
  }
  if (!Array.isArray(body.questions) || body.questions.length < 1 || body.questions.length > 200) {
    throw Object.assign(new Error("تعداد سوالات آزمون باید بین ۱ تا ۲۰۰ سوال باشد."), { status: 400 });
  }
  const cleanQuestions = body.questions.map((q, idx) => {
    const qid = String(q.id || `q${idx + 1}`).trim().slice(0, 64);
    const text = String(q.text || "").trim();
    if (!text) throw Object.assign(new Error(`متن سوال ${idx + 1} خالی است.`), { status: 400 });
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      throw Object.assign(new Error(`سوال ${idx + 1} باید دقیقاً ۴ گزینه داشته باشد.`), { status: 400 });
    }
    const ci = Number(q.correct_index);
    if (!Number.isInteger(ci) || ci < 0 || ci > 3) {
      throw Object.assign(new Error(`گزینه صحیح سوال ${idx + 1} باید عددی بین ۰ تا ۳ باشد.`), { status: 400 });
    }
    return {
      id: qid,
      topic: String(q.topic || "عمومی").trim().slice(0, 80),
      text,
      options: q.options.map((o) => String(o || "").trim()),
      correct_index: ci,
      explanation: String(q.explanation || "").trim(),
      image_url: q.image_url ? assertSafeHttpUrl(q.image_url, true) : null,
    };
  });
  return {
    title,
    subtitle: String(body.subtitle || "").trim().slice(0, 240),
    duration_minutes: Math.max(1, Math.min(300, Number(body.duration_minutes || 30))),
    negative_marking: body.negative_marking === false ? 0 : 1,
    tags: Array.isArray(body.tags) ? body.tags.slice(0, 20).map((t) => String(t).slice(0, 40)) : [],
    questions: cleanQuestions,
  };
}

export default {
  async fetch(request, env, ctx) {
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const isSecure = url.protocol === "https:";
    const cors = buildCorsHeaders(env, request);
    const clientIp = getClientIp(request);
    const userAgent = request.headers.get("User-Agent") || "";

    const reply = (data, status = 200, extraHeaders = {}, cookies = []) => {
      const h = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "X-Request-Id": requestId,
        ...API_SECURITY_HEADERS,
        ...cors,
        ...extraHeaders,
      });
      if (!h.has("Cache-Control")) {
        h.set("Cache-Control", "no-store, no-cache, must-revalidate");
      }
      for (const c of cookies) h.append("Set-Cookie", c);
      return new Response(JSON.stringify(data), { status, headers: h });
    };

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...API_SECURITY_HEADERS, ...cors } });
    }

    // Android TWA Digital Asset Links
    if (pathname === "/.well-known/assetlinks.json" && method === "GET") {
      const raw = (env.ANDROID_ASSETLINKS_JSON || "[]").trim();
      return new Response(raw, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          ...API_SECURITY_HEADERS,
          ...cors,
        },
      });
    }

    // Public Config & Instant Health Check (0ms cold start)
    if (pathname === "/health" && method === "GET") {
      const nodes = getStorageNodes(env);
      const adminCfg = getAdminConfig(env);
      return reply(
        {
          status: "ok",
          engine: "mathlab-enterprise-v10.0-signature-suite",
          cold_start: "0ms (Cloudflare V8 Isolate)",
          db_configured: Boolean(env.DB),
          read_replication_ready: Boolean(env.DB && typeof env.DB.withSession === "function"),
          storage_nodes: nodes.length,
          turnstile_enabled: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
          turnstile_site_key: (env.TURNSTILE_SITE_KEY || "").trim() || null,
          default_password_warning: adminCfg.isDefaultPassword,
          timestamp: new Date().toISOString(),
        },
        200,
        { "Cache-Control": "public, max-age=10" }
      );
    }

    if (pathname.startsWith("/api/")) {
      if (!env.DB) {
        return reply(
          { detail: "دیتابیس Cloudflare D1 متصل نیست (binding DB در wrangler.jsonc را بررسی کنید)." },
          503
        );
      }
      await ensureSchema(env);
    }

    const isWriteOrAdmin =
      method !== "GET" ||
      pathname.startsWith("/api/admin") ||
      pathname.startsWith("/api/auth") ||
      pathname.startsWith("/api/account") ||
      pathname.startsWith("/api/telegram") ||
      pathname.startsWith("/api/growth") ||
      pathname.startsWith("/api/sig") ||
      pathname.startsWith("/api/payments") ||
      pathname.startsWith("/api/storage") ||
      pathname.startsWith("/api/vault") ||
      pathname.startsWith("/api/student") ||
      pathname === "/api/submissions";
    const { db, getBookmark } = openDbSession(env, request, isWriteOrAdmin);
    const ipHash = await hashIp(clientIp, env);

    const withBookmark = (res) => {
      const bm = getBookmark();
      if (bm) {
        const cloned = new Response(res.body, res);
        cloned.headers.set("X-D1-Bookmark", bm);
        return cloned;
      }
      return res;
    };

    try {
      // ==================== AUTHENTICATION & SESSION LIFECYCLE ====================
      if (pathname === "/api/auth/login" && method === "POST") {
        // Strict brute-force protection: max 5 attempts per 5 min -> 15 min lockout
        const rl = await checkRateLimit(db, `login:${ipHash}`, 5, 300, 900);
        if (!rl.allowed) {
          ctx.waitUntil(
            recordAudit(db, {
              requestId,
              actor: "anonymous",
              action: "owner.login",
              status: "blocked_ratelimit",
              ipHash,
              userAgent,
              meta: { retry_after: rl.retryAfter },
            })
          );
          return reply(
            {
              detail: `تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً ${Math.ceil(rl.retryAfter / 60)} دقیقه دیگر تلاش کنید.`,
            },
            429,
            { "Retry-After": String(rl.retryAfter) }
          );
        }

        const body = await readJsonWithLimit(request, 8192);

        // Verify Cloudflare Turnstile if keys are configured
        const tsCheck = await verifyTurnstileIfEnabled(
          env,
          body.turnstile_token || request.headers.get("X-Turnstile-Token"),
          clientIp
        );
        if (!tsCheck.success) {
          return reply({ detail: tsCheck.error }, 403);
        }

        const ok = await verifyOwnerCredentials(env, body.username, body.password);
        if (!ok) {
          ctx.waitUntil(
            recordAudit(db, {
              requestId,
              actor: String(body.username || "unknown").slice(0, 60),
              action: "owner.login",
              status: "failed",
              ipHash,
              userAgent,
            })
          );
          return reply({ detail: "نام کاربری یا رمز عبور اشتباه است." }, 401);
        }

        await resetRateLimit(db, `login:${ipHash}`);
        const sess = await createOwnerSession(db, env, String(body.username).trim(), ipHash, userAgent);
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: sess.username,
            action: "owner.login",
            target: sess.session_id,
            status: "success",
            ipHash,
            userAgent,
          })
        );

        const cookies = buildAuthCookies(sess.access_token, sess.refresh_token, isSecure);
        return withBookmark(
          reply(
            {
              authenticated: true,
              username: sess.username,
              session_id: sess.session_id,
              expires_in: sess.expires_in,
              default_password_warning: getAdminConfig(env).isDefaultPassword,
            },
            200,
            {},
            cookies
          )
        );
      }

      if (pathname === "/api/auth/refresh" && method === "POST") {
        const cookies = parseCookies(request);
        const rotated = await rotateRefreshSession(
          db,
          env,
          cookies[REFRESH_COOKIE],
          ipHash,
          userAgent
        );
        if (!rotated) {
          return reply(
            { detail: "نشست مدیریتی منقضی شده است؛ لطفاً دوباره وارد شوید." },
            401,
            {},
            buildClearCookies(isSecure)
          );
        }
        return withBookmark(
          reply(
            {
              authenticated: true,
              username: rotated.username,
              session_id: rotated.session_id,
              expires_in: rotated.expires_in,
            },
            200,
            {},
            buildAuthCookies(rotated.access_token, rotated.refresh_token, isSecure)
          )
        );
      }

      if (pathname === "/api/auth/logout" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (owner?.sid) {
          await db.prepare("UPDATE owner_sessions SET revoked = 1 WHERE id = ?").bind(owner.sid).run();
          ctx.waitUntil(
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "owner.logout",
              target: owner.sid,
              status: "success",
              ipHash,
              userAgent,
            })
          );
        }
        return withBookmark(reply({ logged_out: true }, 200, {}, buildClearCookies(isSecure)));
      }

      if (pathname === "/api/auth/logout-all" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "احراز هویت الزامی است." }, 401);
        await db
          .prepare("UPDATE owner_sessions SET revoked = 1 WHERE username = ?")
          .bind(owner.sub)
          .run();
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "owner.logout_all_devices",
            status: "success",
            ipHash,
            userAgent,
          })
        );
        return withBookmark(reply({ revoked_all: true }, 200, {}, buildClearCookies(isSecure)));
      }

      if (pathname === "/api/auth/me" && method === "GET") {
        let owner = await verifyOwnerRequest(request, env, db);
        let newCookies = [];
        // Seamless silent refresh via HttpOnly refresh cookie if access token expired
        if (!owner) {
          const cookies = parseCookies(request);
          if (cookies[REFRESH_COOKIE]) {
            const rotated = await rotateRefreshSession(
              db,
              env,
              cookies[REFRESH_COOKIE],
              ipHash,
              userAgent
            );
            if (rotated) {
              owner = { sub: rotated.username, sid: rotated.session_id, role: "owner" };
              newCookies = buildAuthCookies(rotated.access_token, rotated.refresh_token, isSecure);
            }
          }
        }
        if (!owner) return reply({ detail: "نشست مدیریتی فعال نیست." }, 401);
        return withBookmark(
          reply(
            {
              authenticated: true,
              owner,
              default_password_warning: getAdminConfig(env).isDefaultPassword,
            },
            200,
            {},
            newCookies
          )
        );
      }

      // ==================== SECURITY DASHBOARD (SESSIONS & AUDIT LOGS) ====================
      if (pathname === "/api/admin/security" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "دسترسی فقط برای مالک سایت مجاز است." }, 401);
        const now = Math.floor(Date.now() / 1000);
        const [sessRes, auditRes] = await db.batch([
          db
            .prepare(
              `SELECT id, username, ip_hash, user_agent, created_at, last_used_at, expires_at
               FROM owner_sessions
               WHERE revoked = 0 AND expires_at > ?
               ORDER BY last_used_at DESC LIMIT 20`
            )
            .bind(now),
          db
            .prepare(
              `SELECT id, request_id, actor, action, target, status, ip_hash, created_at
               FROM audit_logs
               ORDER BY created_at DESC LIMIT 50`
            ),
        ]);
        return withBookmark(
          reply({
            active_sessions: sessRes.results || [],
            audit_logs: auditRes.results || [],
            security_posture: {
              httponly_cookies: true,
              strict_csp_no_inline_scripts: true,
              turnstile_enabled: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
              default_password_warning: getAdminConfig(env).isDefaultPassword,
              d1_sessions_api: typeof env.DB.withSession === "function",
            },
          })
        );
      }

      // ==================== INSTANT BOOTSTRAP BUNDLE (1 EDGE-CACHED CALL) ====================
      if (pathname === "/api/bootstrap" && method === "GET") {
        const cache = caches.default;
        const cacheKey = new Request(`${url.origin}/api/bootstrap`, { method: "GET" });
        const cached = await cache.match(cacheKey);
        if (cached) {
          const cloned = new Response(cached.body, cached);
          Object.entries({ ...API_SECURITY_HEADERS, ...cors }).forEach(([k, v]) =>
            cloned.headers.set(k, v)
          );
          cloned.headers.set("X-Edge-Cache", "HIT");
          cloned.headers.set("X-Request-Id", requestId);
          return cloned;
        }

        const [exRes, lsRes, vvRes, coRes] = await db.batch([
          db.prepare("SELECT * FROM exams ORDER BY created_at DESC LIMIT 100"),
          db.prepare("SELECT * FROM lessons ORDER BY created_at DESC LIMIT 200"),
          db.prepare(
            `SELECT id, title, topic, description, provider, encryption_mode, total_size_bytes,
                    duration_seconds, access_tier, created_at
             FROM video_vault WHERE status = 'ready' ORDER BY created_at DESC LIMIT 200`
          ),
          db.prepare("SELECT * FROM courses WHERE status = 'published' ORDER BY featured DESC, created_at DESC LIMIT 100"),
        ]);

        const payInfo = await getPaymentSettings(db, env);
        const exams = (exRes.results || []).map((r) => mapExamRow(r, true));
        const lessons = (lsRes.results || []).map(mapLessonRow);
        const courses = (coRes.results || []).map(mapCourseRow);
        const vaultVideos = (vvRes.results || []).map((v) => ({
          id: v.id,
          title: v.title,
          topic: v.topic,
          description: v.description,
          provider: v.provider,
          encryption_mode: v.encryption_mode,
          size_mb: Math.round((Number(v.total_size_bytes || 0) / (1024 * 1024)) * 10) / 10,
          duration_seconds: Math.round(Number(v.duration_seconds || 0)),
          access_tier: v.access_tier,
          is_locked: v.access_tier !== "free",
          can_play: v.access_tier === "free",
          created_at: v.created_at,
        }));

        const res = withBookmark(
          reply(
            {
              exams,
              lessons,
              courses,
              payment_config: payInfo.publicConfig,
              vault_videos: vaultVideos,
              turnstile_enabled: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
              turnstile_site_key: (env.TURNSTILE_SITE_KEY || "").trim() || null,
            },
            200,
            {
              "Cache-Control": "public, max-age=15, s-maxage=60, stale-while-revalidate=600",
              "X-Edge-Cache": "MISS",
            }
          )
        );
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
        return res;
      }

      // ==================== EXAMS (EDGE-CACHED READS) ====================
      if (pathname === "/api/exams" && method === "GET") {
        const cache = caches.default;
        const cacheKey = new Request(`${url.origin}/api/exams`, { method: "GET" });
        const cached = await cache.match(cacheKey);
        if (cached) {
          const cloned = new Response(cached.body, cached);
          Object.entries({ ...API_SECURITY_HEADERS, ...cors }).forEach(([k, v]) =>
            cloned.headers.set(k, v)
          );
          cloned.headers.set("X-Edge-Cache", "HIT");
          cloned.headers.set("X-Request-Id", requestId);
          return cloned;
        }

        const { results } = await db
          .prepare("SELECT * FROM exams ORDER BY created_at DESC LIMIT 100")
          .all();
        const exams = (results || []).map((r) => mapExamRow(r, true));

        const res = withBookmark(
          reply(
            { exams },
            200,
            {
              "Cache-Control": "public, max-age=15, s-maxage=60, stale-while-revalidate=300",
              "X-Edge-Cache": "MISS",
            }
          )
        );
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
        return res;
      }

      if (pathname === "/api/admin/exams" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const { results } = await db
          .prepare("SELECT * FROM exams ORDER BY created_at DESC LIMIT 100")
          .all();
        return withBookmark(reply({ exams: (results || []).map((r) => mapExamRow(r, false)) }));
      }

      if (pathname === "/api/exams" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const raw = await readJsonWithLimit(request, 512 * 1024);
        const clean = validateExamPayload(raw);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();

        await db
          .prepare(
            `INSERT INTO exams (id, title, subtitle, duration_minutes, negative_marking, tags_json, questions_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            id,
            clean.title,
            clean.subtitle,
            clean.duration_minutes,
            clean.negative_marking,
            JSON.stringify(clean.tags),
            JSON.stringify(clean.questions),
            now
          )
          .run();

        ctx.waitUntil(
          Promise.all([
            purgeEdgeCache(url.origin, ["/api/exams", "/api/bootstrap"]),
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "exam.create",
              target: id,
              status: "success",
              ipHash,
              userAgent,
              meta: { title: clean.title, question_count: clean.questions.length },
            }),
          ])
        );
        return withBookmark(reply({ exam: { id, title: clean.title, created_at: now } }, 201));
      }

      const examDeleteMatch = pathname.match(/^\/api\/exams\/([^/]+)$/);
      if (examDeleteMatch && method === "DELETE") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const examId = decodeURIComponent(examDeleteMatch[1]);
        await db.prepare("DELETE FROM exams WHERE id = ?").bind(examId).run();
        ctx.waitUntil(
          Promise.all([
            purgeEdgeCache(url.origin, ["/api/exams", "/api/bootstrap"]),
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "exam.delete",
              target: examId,
              status: "success",
              ipHash,
              userAgent,
            }),
          ])
        );
        return withBookmark(reply({ deleted: examId }));
      }

      // ==================== EXAM SUBMISSION (ANTI-SPIKE + IDEMPOTENT + RATE LIMITED) ====================
      const submitMatch = pathname.match(/^\/api\/exams\/([^/]+)\/submit$/);
      if (submitMatch && method === "POST") {
        // Protect submission endpoint against spam bots (max 20 submits per IP per 5 minutes)
        const rl = await checkRateLimit(db, `submit:${ipHash}`, 20, 300, 120);
        if (!rl.allowed) {
          return reply(
            { detail: "تعداد ارسال‌های شما در بازه کوتاه بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید.", retryable: true },
            429,
            { "Retry-After": String(rl.retryAfter) }
          );
        }

        const examId = decodeURIComponent(submitMatch[1]);
        const body = await readJsonWithLimit(request, 128 * 1024);

        const tsCheck = await verifyTurnstileIfEnabled(
          env,
          body.turnstile_token || request.headers.get("X-Turnstile-Token"),
          clientIp
        );
        if (!tsCheck.success) return reply({ detail: tsCheck.error }, 403);

        const studentName = String(body.student_name || "").trim().slice(0, 100);
        if (studentName.length < 2) {
          return reply({ detail: "نام و نام خانوادگی دانش‌آموز باید حداقل ۲ حرف باشد." }, 400);
        }

        const examRow = await db.prepare("SELECT * FROM exams WHERE id = ?").bind(examId).first();
        if (!examRow) return reply({ detail: "آزمون مورد نظر پیدا نشد." }, 404);

        const questions = safeJsonParse(examRow.questions_json, []);
        const total = questions.length;
        if (total === 0) return reply({ detail: "این آزمون هیچ سوالی ندارد." }, 400);

        const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
        let correct = 0;
        let wrong = 0;
        let blank = 0;
        const topicStats = {};
        const review = [];

        for (const q of questions) {
          const topic = q.topic || "عمومی";
          if (!topicStats[topic]) topicStats[topic] = { correct: 0, wrong: 0, blank: 0, total: 0 };
          topicStats[topic].total += 1;

          const chosen = answers[q.id] === undefined ? null : answers[q.id];
          const correctIdx = Number(q.correct_index);
          let state = "blank";

          if (chosen === null || chosen === "") {
            blank += 1;
            topicStats[topic].blank += 1;
          } else if (Number(chosen) === correctIdx) {
            correct += 1;
            topicStats[topic].correct += 1;
            state = "correct";
          } else {
            wrong += 1;
            topicStats[topic].wrong += 1;
            state = "wrong";
          }

          review.push({
            question_id: q.id,
            topic,
            chosen: chosen === null ? null : Number(chosen),
            correct_index: correctIdx,
            status: state,
            explanation: q.explanation || "",
          });
        }

        const neg = Boolean(examRow.negative_marking);
        const rawPct = neg ? ((3 * correct - wrong) / (3 * total)) * 100 : (correct / total) * 100;
        const percentage = Math.round(rawPct * 100) / 100;
        const taraz = Math.round(Math.max(1000, Math.min(10000, 5000 + percentage * 50)));

        const topicBreakdown = {};
        for (const [t, s] of Object.entries(topicStats)) {
          const tPct = neg
            ? ((3 * s.correct - s.wrong) / (3 * s.total)) * 100
            : (s.correct / s.total) * 100;
          topicBreakdown[t] = { ...s, percentage: Math.round(tPct * 100) / 100 };
        }

        const idempotencyKey = String(
          request.headers.get("X-Idempotency-Key") ||
            body.idempotency_key ||
            `${examId}:${crypto.randomUUID()}`
        ).slice(0, 140);
        const subId = crypto.randomUUID();
        const now = new Date().toISOString();
        const loggedUser = await verifyUserSession(request, env, db);

        const batchResults = await db.batch([
          db
            .prepare(
              `INSERT INTO submissions (
                id, idempotency_key, exam_id, student_name, student_id, user_id, answers_json,
                correct_count, wrong_count, blank_count, percentage, estimated_taraz,
                topic_breakdown_json, elapsed_seconds, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(idempotency_key) DO NOTHING`
            )
            .bind(
              subId,
              idempotencyKey,
              examId,
              studentName,
              body.student_id ? String(body.student_id).slice(0, 64) : loggedUser ? loggedUser.phone : null,
              loggedUser ? loggedUser.id : null,
              JSON.stringify(answers),
              correct,
              wrong,
              blank,
              percentage,
              taraz,
              JSON.stringify(topicBreakdown),
              Math.max(0, Number(body.elapsed_seconds || 0)),
              now
            ),
          db
            .prepare("SELECT COUNT(*) AS higher_count FROM submissions WHERE exam_id = ? AND percentage > ?")
            .bind(examId, percentage),
          db.prepare("SELECT COUNT(*) AS total_count FROM submissions WHERE exam_id = ?").bind(examId),
          db.prepare("SELECT id FROM submissions WHERE idempotency_key = ?").bind(idempotencyKey),
        ]);

        const higher = Number(batchResults[1]?.results?.[0]?.higher_count || 0);
        const participants = Math.max(1, Number(batchResults[2]?.results?.[0]?.total_count || 1));
        const finalSubId = batchResults[3]?.results?.[0]?.id || subId;

        if (loggedUser) {
          ctx.waitUntil(autoCaptureExamMistakes(db, loggedUser.id, examId, questions, answers));
        }

        return withBookmark(
          reply({
            submission_id: finalSubId,
            idempotency_key: idempotencyKey,
            exam_title: examRow.title,
            student_name: studentName,
            summary: {
              total,
              correct,
              wrong,
              blank,
              percentage,
              estimated_taraz: taraz,
              rank: higher + 1,
              participants,
            },
            topic_breakdown: topicBreakdown,
            review,
          })
        );
      }

      // ==================== SUBMISSIONS (OWNER ONLY) ====================
      if (pathname === "/api/submissions" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const examId = url.searchParams.get("exam_id");
        const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 100)));
        const stmt = examId
          ? db
              .prepare(
                "SELECT * FROM submissions WHERE exam_id = ? ORDER BY percentage DESC, created_at ASC LIMIT ?"
              )
              .bind(examId, limit)
          : db.prepare("SELECT * FROM submissions ORDER BY created_at DESC LIMIT ?").bind(limit);
        const { results } = await stmt.all();
        return withBookmark(reply({ submissions: (results || []).map(mapSubmissionRow) }));
      }

      // ==================== LESSONS (EDGE-CACHED READS) ====================
      if (pathname === "/api/lessons" && method === "GET") {
        const cache = caches.default;
        const cacheKey = new Request(`${url.origin}/api/lessons`, { method: "GET" });
        const cached = await cache.match(cacheKey);
        if (cached) {
          const cloned = new Response(cached.body, cached);
          Object.entries({ ...API_SECURITY_HEADERS, ...cors }).forEach(([k, v]) =>
            cloned.headers.set(k, v)
          );
          cloned.headers.set("X-Edge-Cache", "HIT");
          cloned.headers.set("X-Request-Id", requestId);
          return cloned;
        }

        const { results } = await db
          .prepare("SELECT * FROM lessons ORDER BY created_at DESC LIMIT 200")
          .all();
        const res = withBookmark(
          reply(
            { lessons: (results || []).map(mapLessonRow) },
            200,
            {
              "Cache-Control": "public, max-age=15, s-maxage=60, stale-while-revalidate=300",
              "X-Edge-Cache": "MISS",
            }
          )
        );
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
        return res;
      }

      if (pathname === "/api/lessons" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 32 * 1024);
        const title = String(body.title || "").trim().slice(0, 200);
        const topic = String(body.topic || "").trim().slice(0, 80);
        if (title.length < 2 || topic.length < 1) {
          return reply({ detail: "عنوان و مبحث تدریس الزامی است." }, 400);
        }
        const videoUrl = assertSafeHttpUrl(body.video_url, false);
        const pdfUrl = assertSafeHttpUrl(body.pdf_url, true);

        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO lessons (id, title, topic, description, video_url, pdf_url, duration_label, tags_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            id,
            title,
            topic,
            String(body.description || "").trim().slice(0, 2000),
            videoUrl,
            pdfUrl,
            String(body.duration_label || "").trim().slice(0, 40),
            JSON.stringify(Array.isArray(body.tags) ? body.tags.slice(0, 20) : []),
            now
          )
          .run();

        ctx.waitUntil(
          Promise.all([
            purgeEdgeCache(url.origin, ["/api/lessons", "/api/bootstrap"]),
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "lesson.create",
              target: id,
              status: "success",
              ipHash,
              userAgent,
              meta: { title, topic },
            }),
          ])
        );
        return withBookmark(reply({ lesson: { id, title, created_at: now } }, 201));
      }

      const lessonDelMatch = pathname.match(/^\/api\/lessons\/([^/]+)$/);
      if (lessonDelMatch && method === "DELETE") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const id = decodeURIComponent(lessonDelMatch[1]);
        await db.prepare("DELETE FROM lessons WHERE id = ?").bind(id).run();
        ctx.waitUntil(
          Promise.all([
            purgeEdgeCache(url.origin, ["/api/lessons", "/api/bootstrap"]),
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "lesson.delete",
              target: id,
              status: "success",
              ipHash,
              userAgent,
            }),
          ])
        );
        return withBookmark(reply({ deleted: id }));
      }

      // ==================== MULTI-CLOUD STORAGE POOL + MULTIPART VIDEO ENGINE ====================
      const getBucketUsageMap = async () => {
        const { results } = await db
          .prepare("SELECT bucket, SUM(size_bytes) AS used_bytes, COUNT(*) AS file_count FROM media_files GROUP BY bucket")
          .all();
        const usageMap = {};
        for (const r of results || []) {
          usageMap[r.bucket] = {
            usedBytes: Number(r.used_bytes || 0),
            fileCount: Number(r.file_count || 0),
          };
        }
        return usageMap;
      };

      if (pathname === "/api/storage/status" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const nodes = getStorageNodes(env);
        const usageMap = await getBucketUsageMap();

        let totalQuotaGb = 0;
        let totalUsedBytes = 0;
        const nodeList = nodes.map((n) => {
          const u = usageMap[n.bucket] || { usedBytes: 0, fileCount: 0 };
          totalQuotaGb += n.quotaGb;
          totalUsedBytes += u.usedBytes;
          const usedMb = Math.round((u.usedBytes / (1024 * 1024)) * 100) / 100;
          const quotaMb = n.quotaGb * 1024;
          return {
            name: n.name,
            provider: n.provider,
            bucket: n.bucket,
            quota_gb: n.quotaGb,
            file_count: u.fileCount,
            used_mb: usedMb,
            free_gb: Math.max(0, Math.round(((quotaMb - usedMb) / 1024) * 100) / 100),
            usage_percent: quotaMb > 0 ? Math.round((usedMb / quotaMb) * 1000) / 10 : 0,
          };
        });

        const tgCfg = getTelegramConfig(env);
        if (tgCfg.enabled) {
          const tgUsage = usageMap["telegram-private-channel"] || { usedBytes: 0, fileCount: 0 };
          nodeList.unshift({
            name: "telegram_vault",
            provider: `Telegram Encrypted Vault (${tgCfg.tokens.length} Bot • Unlimited Free)`,
            bucket: "telegram-private-channel",
            quota_gb: Number(env.MONTHLY_UPLOAD_QUOTA_GB || 100),
            file_count: tgUsage.fileCount,
            used_mb: Math.round((tgUsage.usedBytes / (1024 * 1024)) * 100) / 100,
            free_gb: Number(env.MONTHLY_UPLOAD_QUOTA_GB || 100),
            usage_percent: 0,
          });
          totalQuotaGb += Number(env.MONTHLY_UPLOAD_QUOTA_GB || 100);
          totalUsedBytes += tgUsage.usedBytes;
        }

        return withBookmark(
          reply({
            active_s3_nodes: nodes.length + (tgCfg.enabled ? 1 : 0),
            total_pool_quota_gb: Math.round(totalQuotaGb * 100) / 100,
            total_used_mb: Math.round((totalUsedBytes / (1024 * 1024)) * 100) / 100,
            max_multipart_file_gb: 5,
            multipart_part_size_mb: 10,
            d1_quota_note: "5 GB Free (10 DBs x 500 MB) -> Scale to 1 TB on Paid",
            nodes: nodeList,
          })
        );
      }

      // STEP 1 of Large Video Upload (300 MB -> 5 GB): Initiate S3 Multipart Session
      if (pathname === "/api/storage/multipart/init" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const nodes = getStorageNodes(env);
        if (!nodes.length) {
          return reply(
            { detail: "هیچ فضای ابری S3 (Backblaze B2 / Cloudflare R2 / ابرآروان) متصل نیست." },
            400
          );
        }

        const body = await readJsonWithLimit(request, 16384);
        const filename = String(body.filename || "video.mp4").trim();
        const fileSize = Number(body.file_size || 0);
        const contentType = String(body.content_type || "video/mp4").trim();
        const folder = String(body.folder || "videos").trim();
        const preferredNode = String(body.preferred_node || "").trim();

        const MAX_VIDEO_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB per file
        if (!Number.isFinite(fileSize) || fileSize < 1 || fileSize > MAX_VIDEO_BYTES) {
          return reply({ detail: "حجم فایل باید بین ۱ بایت تا ۵ گیگابایت باشد." }, 400);
        }

        const usageMap = await getBucketUsageMap();
        const node = selectBestNode(nodes, usageMap, fileSize, preferredNode);
        const objectKey = buildObjectKey(folder, filename);

        // Adaptive part size: minimum 5 MiB (S3 requirement); 10 MiB default -> 30 parts for 300 MB
        const partSize = fileSize > 1024 * 1024 * 1024 ? 20 * 1024 * 1024 : 10 * 1024 * 1024;
        const partCount = Math.ceil(fileSize / partSize);

        const uploadId = await createMultipartUpload(node, objectKey, contentType);
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "storage.multipart_init",
            target: objectKey,
            status: "success",
            ipHash,
            userAgent,
            meta: { provider: node.provider, size_mb: Math.round(fileSize / (1024 * 1024)), part_count: partCount },
          })
        );

        return withBookmark(
          reply({
            upload_id: uploadId,
            object_key: objectKey,
            node: node.name,
            provider: node.provider,
            bucket: node.bucket,
            part_size: partSize,
            part_count: partCount,
          })
        );
      }

      // STEP 2 of Large Video Upload: Batch-sign UploadPart URLs (up to 25 parts per request = minimal Worker quota!)
      if (pathname === "/api/storage/multipart/sign-parts" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 16384);
        const nodes = getStorageNodes(env);
        const node = nodes.find((n) => n.name === body.node);
        if (!node) return reply({ detail: "نود ذخیره‌سازی نامعتبر است." }, 400);

        const objectKey = String(body.object_key || "").trim();
        const uploadId = String(body.upload_id || "").trim();
        const partNumbers = Array.isArray(body.part_numbers)
          ? body.part_numbers.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 10000)
          : [];

        if (!objectKey || !uploadId || !partNumbers.length || partNumbers.length > 25) {
          return reply({ detail: "پارامترهای امضای قطعات نامعتبر است (حداکثر ۲۵ قطعه در هر درخواست)." }, 400);
        }

        const signed = await Promise.all(
          partNumbers.map(async (pn) => ({
            part_number: pn,
            url: await presignMultipartPartUrl(node, objectKey, uploadId, pn, 3600),
          }))
        );

        return withBookmark(reply({ urls: signed }));
      }

      // STEP 3 of Large Video Upload: Stitch parts on S3 & record in D1 media_files
      if (pathname === "/api/storage/multipart/complete" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 128 * 1024);
        const nodes = getStorageNodes(env);
        const node = nodes.find((n) => n.name === body.node);
        if (!node) return reply({ detail: "نود ذخیره‌سازی نامعتبر است." }, 400);

        const objectKey = String(body.object_key || "").trim();
        const uploadId = String(body.upload_id || "").trim();
        const parts = Array.isArray(body.parts) ? body.parts : [];
        const filename = String(body.filename || "video.mp4").trim().slice(0, 200);
        const folder = String(body.folder || "videos").trim().slice(0, 40);
        const fileSize = Math.max(0, Number(body.file_size || 0));
        const contentType = String(body.content_type || "video/mp4").trim().slice(0, 100);

        const completed = await completeMultipartUpload(node, objectKey, uploadId, parts);
        const uploaded = {
          ...completed,
          size_bytes: fileSize,
          content_type: contentType,
        };

        await addMonthlyUploadUsage(db, uploaded.size_bytes, folder === "videos" ? 1 : 0);
        await db
          .prepare(
            `INSERT INTO media_files (id, filename, folder, provider, bucket, object_key, size_bytes, content_type, url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            crypto.randomUUID(),
            filename,
            folder,
            uploaded.provider,
            uploaded.bucket,
            uploaded.object_key,
            uploaded.size_bytes,
            uploaded.content_type,
            uploaded.url
          )
          .run();

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "storage.multipart_complete",
            target: uploaded.object_key,
            status: "success",
            ipHash,
            userAgent,
            meta: { provider: uploaded.provider, size_mb: Math.round(fileSize / (1024 * 1024)), parts: parts.length },
          })
        );

        return withBookmark(reply({ uploaded }));
      }

      // STEP 4 (Cancel / Cleanup): Abort incomplete multipart upload so free storage isn't wasted
      if (pathname === "/api/storage/multipart/abort" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 8192);
        const nodes = getStorageNodes(env);
        const node = nodes.find((n) => n.name === body.node);
        if (!node || !body.object_key || !body.upload_id) {
          return reply({ detail: "پارامترهای لغو آپلود ناقص است." }, 400);
        }
        const ok = await abortMultipartUpload(node, String(body.object_key), String(body.upload_id));
        return withBookmark(reply({ aborted: ok }));
      }

      // Single-PUT presigned URL (for quick medium files or external clients)
      if (pathname === "/api/storage/presign-upload" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const nodes = getStorageNodes(env);
        if (!nodes.length) {
          return reply(
            { detail: "هیچ باکت S3 (Backblaze B2 / ابرآروان / R2) در Cloudflare Secrets تنظیم نشده است." },
            400
          );
        }
        const body = await readJsonWithLimit(request, 8192);
        const usageMap = await getBucketUsageMap();
        const node = selectBestNode(nodes, usageMap, Number(body.file_size || 0), body.preferred_node || "");
        const key = buildObjectKey(body.folder || "handouts", body.filename || "file.bin");
        const uploadUrl = await presignS3Url(node, "PUT", key, 3600);
        const fileUrl = await buildPublicOrSignedUrl(node, key);
        return withBookmark(
          reply({
            node: node.name,
            provider: node.provider,
            bucket: node.bucket,
            object_key: key,
            upload_url: uploadUrl,
            file_url: fileUrl,
            expires_in: 3600,
          })
        );
      }

      // Small files proxied upload (<= 20 MB; larger files automatically use Multipart Engine!)
      if (pathname === "/api/storage/upload" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const nodes = getStorageNodes(env);
        const tgCfg = getTelegramConfig(env);
        if (!nodes.length && !tgCfg.enabled) {
          return reply(
            { detail: "هیچ فضای ذخیره‌سازی متصل نیست. ساده‌ترین روش بدون ثبت‌نام جدید: TG_BOT_TOKEN و TG_CHANNEL_ID را در Cloudflare Secrets وارد کنید." },
            400
          );
        }

        const form = await request.formData();
        const file = form.get("file");
        const folder = String(form.get("folder") || "handouts");
        const preferred = String(form.get("preferred_node") || "");
        if (!file || typeof file === "string") return reply({ detail: "فایلی ارسال نشده است." }, 400);

        const bytes = new Uint8Array(await file.arrayBuffer());

        // Zero-Signup Telegram direct storage for PDF handouts & exam images (<= 18 MB)
        if ((!nodes.length || preferred === "telegram_vault") && tgCfg.enabled) {
          if (bytes.byteLength > TG_MAX_CHUNK_BYTES) {
            return reply(
              { detail: "برای فایل‌های بالای ۱۸ مگابایت (مثل ویدیوهای ۳۰۰ مگابایتی) از اسکریپت قفل‌گذاری قطعه‌ای tools/lock-and-upload.bat استفاده کنید." },
              413
            );
          }
          const mediaId = crypto.randomUUID();
          const tgRes = await uploadBlobToTelegram(env, bytes, file.name || "file.bin", `MATHLAB ${folder}: ${file.name}`);
          const fileUrl = `${url.origin}/api/tg-file/${encodeURIComponent(mediaId)}`;
          const uploaded = {
            node: "telegram_vault",
            provider: "Telegram Encrypted Vault",
            bucket: "telegram-private-channel",
            object_key: `${tgRes.file_id}|${tgRes.token_index}|${tgRes.message_id}`,
            size_bytes: tgRes.size_bytes,
            content_type: file.type || "application/octet-stream",
            url: fileUrl,
          };
          await addMonthlyUploadUsage(db, uploaded.size_bytes, folder === "videos" ? 1 : 0);
          await db
            .prepare(
              `INSERT INTO media_files (id, filename, folder, provider, bucket, object_key, size_bytes, content_type, url)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              mediaId,
              file.name,
              folder,
              uploaded.provider,
              uploaded.bucket,
              uploaded.object_key,
              uploaded.size_bytes,
              uploaded.content_type,
              uploaded.url
            )
            .run();
          return withBookmark(reply({ uploaded }));
        }
        if (bytes.byteLength > 20 * 1024 * 1024) {
          return reply({ detail: "فایل‌های بالای ۲۰ مگابایت باید از موتور آپلود قطعه‌ای (Multipart) ارسال شوند." }, 413);
        }

        const usageMap = await getBucketUsageMap();
        const node = selectBestNode(nodes, usageMap, bytes.byteLength, preferred);
        const objectKey = buildObjectKey(folder, file.name);
        const uploaded = await putObjectToS3(
          node,
          objectKey,
          bytes,
          file.type || "application/octet-stream"
        );

        await addMonthlyUploadUsage(db, uploaded.size_bytes, folder === "videos" ? 1 : 0);
        await db
          .prepare(
            `INSERT INTO media_files (id, filename, folder, provider, bucket, object_key, size_bytes, content_type, url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            crypto.randomUUID(),
            file.name,
            folder,
            uploaded.provider,
            uploaded.bucket,
            uploaded.object_key,
            uploaded.size_bytes,
            uploaded.content_type,
            uploaded.url
          )
          .run();

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "storage.upload",
            target: uploaded.object_key,
            status: "success",
            ipHash,
            userAgent,
            meta: { provider: uploaded.provider, size_bytes: uploaded.size_bytes },
          })
        );
        return withBookmark(reply({ uploaded }));
      }

      // ==================== STUDENT LICENSE AUTH (VIDEO LOCK GATE) ====================
      if (pathname === "/api/student/unlock" && method === "POST") {
        // Brute-force guard: max 10 attempts per 5 minutes -> 10 min lockout
        const rl = await checkRateLimit(db, `unlock:${ipHash}`, 10, 300, 600);
        if (!rl.allowed) {
          return reply(
            { detail: `تعداد تلاش‌های ورود کد اشتراک بیش از حد مجاز است؛ ${Math.ceil(rl.retryAfter / 60)} دقیقه دیگر تلاش کنید.` },
            429,
            { "Retry-After": String(rl.retryAfter) }
          );
        }

        const body = await readJsonWithLimit(request, 8192);
        const rawCode = normalizeAccessCode(body.access_code);
        if (rawCode.length < 6) {
          return reply({ detail: "کد اشتراک وارد شده نامعتبر است." }, 400);
        }

        const codeHash = await hashAccessCode(env, rawCode);
        const now = Math.floor(Date.now() / 1000);
        const lic = await db
          .prepare(
            "SELECT id, student_name, code_preview, allowed_scope, max_devices, revoked, expires_at FROM access_codes WHERE code_hash = ?"
          )
          .bind(codeHash)
          .first();

        if (!lic || Number(lic.revoked) === 1) {
          ctx.waitUntil(
            recordAudit(db, {
              requestId,
              actor: "student",
              action: "vault.unlock",
              status: "invalid_code",
              ipHash,
              userAgent,
            })
          );
          return reply({ detail: "کد اشتراک نامعتبر یا مسدود شده است." }, 401);
        }

        if (Number(lic.expires_at) < now) {
          return reply({ detail: "اعتبار این کد اشتراک به پایان رسیده است." }, 403);
        }

        // Compute deterministic device hash (client device token + UA family) to enforce max_devices
        const clientDevId = String(body.device_id || "").trim().slice(0, 80) || crypto.randomUUID();
        const deviceHash = (await hashIp(`${clientDevId}::${userAgent.slice(0, 60)}`, env)).slice(0, 16);

        const existingDev = await db
          .prepare("SELECT id FROM license_devices WHERE license_id = ? AND device_hash = ?")
          .bind(lic.id, deviceHash)
          .first();

        if (!existingDev) {
          const countRow = await db
            .prepare("SELECT COUNT(*) AS cnt FROM license_devices WHERE license_id = ?")
            .bind(lic.id)
            .first();
          const activeDevs = Number(countRow?.cnt || 0);
          if (activeDevs >= Number(lic.max_devices || 2)) {
            ctx.waitUntil(
              recordAudit(db, {
                requestId,
                actor: lic.student_name,
                action: "vault.device_limit_blocked",
                target: lic.code_preview,
                status: "blocked_max_devices",
                ipHash,
                userAgent,
                meta: { active_devices: activeDevs, max_devices: lic.max_devices },
              })
            );
            return reply(
              {
                detail: `سقف مجاز دستگاه‌های فعال برای این کد اشتراک (${lic.max_devices} دستگاه) پر شده است. برای جلوگیری از اشتراک‌گذاری کد، دستگاه جدید مسدود شد.`,
              },
              403
            );
          }

          await db
            .prepare(
              `INSERT INTO license_devices (id, license_id, device_hash, ip_hash, user_agent)
               VALUES (?, ?, ?, ?, ?)`
            )
            .bind(crypto.randomUUID(), lic.id, deviceHash, ipHash, userAgent.slice(0, 180))
            .run();
        } else {
          await db
            .prepare(
              "UPDATE license_devices SET ip_hash = ?, last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
            )
            .bind(ipHash, existingDev.id)
            .run();
        }

        await resetRateLimit(db, `unlock:${ipHash}`);
        const cookieVal = await createStudentSessionCookieValue(env, {
          licenseId: lic.id,
          studentName: lic.student_name,
          codePreview: lic.code_preview,
          deviceHash,
          scope: lic.allowed_scope || "*",
        });

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: lic.student_name,
            action: "vault.unlock",
            target: lic.code_preview,
            status: "success",
            ipHash,
            userAgent,
          })
        );

        return withBookmark(
          reply(
            {
              unlocked: true,
              student_name: lic.student_name,
              code_preview: lic.code_preview,
              allowed_scope: lic.allowed_scope || "*",
              expires_at: Number(lic.expires_at),
            },
            200,
            {},
            [buildStudentCookie(cookieVal, isSecure)]
          )
        );
      }

      if (pathname === "/api/student/me" && method === "GET") {
        const student = await verifyStudentSession(request, env, db);
        if (!student) return reply({ unlocked: false }, 200);
        return withBookmark(reply({ unlocked: true, student }));
      }

      if (pathname === "/api/student/logout" && method === "POST") {
        return withBookmark(reply({ logged_out: true }, 200, {}, [buildClearStudentCookie(isSecure)]));
      }

      // ==================== OWNER ACCESS CODE MANAGER ====================
      if (pathname === "/api/admin/access-codes" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const { results } = await db
          .prepare(
            `SELECT a.id, a.code_preview, a.student_name, a.student_note, a.allowed_scope,
                    a.max_devices, a.revoked, a.expires_at, a.created_at,
                    (SELECT COUNT(*) FROM license_devices d WHERE d.license_id = a.id) AS active_devices
             FROM access_codes a
             ORDER BY a.created_at DESC LIMIT 200`
          )
          .all();
        return withBookmark(reply({ codes: results || [] }));
      }

      if (pathname === "/api/admin/access-codes" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 16384);
        const studentName = String(body.student_name || "").trim().slice(0, 100);
        if (studentName.length < 2) {
          return reply({ detail: "نام دانش‌آموز باید حداقل ۲ کاراکتر باشد." }, 400);
        }
        const days = Math.max(1, Math.min(730, Number(body.valid_days || 90)));
        const maxDevices = Math.max(1, Math.min(10, Number(body.max_devices || 2)));
        const scope = String(body.allowed_scope || "*").trim().slice(0, 200) || "*";
        const note = String(body.student_note || "").trim().slice(0, 200);

        const plainCode = body.custom_code
          ? normalizeAccessCode(body.custom_code)
          : generateAccessCode();
        if (plainCode.length < 6) {
          return reply({ detail: "کد اختصاصی باید حداقل ۶ کاراکتر باشد." }, 400);
        }

        const codeHash = await hashAccessCode(env, plainCode);
        const codePreview = `${plainCode.slice(0, 4)}-****-${plainCode.slice(-4)}`;
        const id = crypto.randomUUID();
        const expiresAt = Math.floor(Date.now() / 1000) + days * 86400;

        await db
          .prepare(
            `INSERT INTO access_codes (id, code_hash, code_preview, student_name, student_note, allowed_scope, max_devices, revoked, expires_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
          )
          .bind(id, codeHash, codePreview, studentName, note, scope, maxDevices, expiresAt)
          .run();

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "access_code.create",
            target: codePreview,
            status: "success",
            ipHash,
            userAgent,
            meta: { student_name: studentName, max_devices: maxDevices, valid_days: days, scope },
          })
        );

        return withBookmark(
          reply(
            {
              code: {
                id,
                plain_code: plainCode,
                code_preview: codePreview,
                student_name: studentName,
                allowed_scope: scope,
                max_devices: maxDevices,
                expires_at: expiresAt,
              },
            },
            201
          )
        );
      }

      const revokeCodeMatch = pathname.match(/^\/api\/admin\/access-codes\/([^/]+)\/revoke$/);
      if (revokeCodeMatch && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const cid = decodeURIComponent(revokeCodeMatch[1]);
        await db.prepare("UPDATE access_codes SET revoked = 1 WHERE id = ?").bind(cid).run();
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "access_code.revoke",
            target: cid,
            status: "success",
            ipHash,
            userAgent,
          })
        );
        return withBookmark(reply({ revoked: cid }));
      }

      const resetDevMatch = pathname.match(/^\/api\/admin\/access-codes\/([^/]+)\/reset-devices$/);
      if (resetDevMatch && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const cid = decodeURIComponent(resetDevMatch[1]);
        await db.prepare("DELETE FROM license_devices WHERE license_id = ?").bind(cid).run();
        return withBookmark(reply({ devices_cleared: cid }));
      }

      // ==================== ENCRYPTED HLS VIDEO VAULT (100 GB/MO ARCHITECTURE) ====================
      if (pathname === "/api/vault/quota" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const monthly = await getMonthlyUploadUsage(db, env);
        const nodes = getStorageNodes(env);
        const usageMap = await getBucketUsageMap();
        const shards = nodes.map((n) => {
          const used = Number(usageMap[n.bucket]?.usedBytes || 0);
          return {
            name: n.name,
            provider: n.provider,
            bucket: n.bucket,
            quota_gb: n.quotaGb,
            used_gb: Math.round((used / 1024 ** 3) * 1000) / 1000,
            free_gb: Math.max(0, Math.round((n.quotaGb - used / 1024 ** 3) * 1000) / 1000),
            public_fast_mode: Boolean(n.publicBaseUrl),
          };
        });
        const tgCfg = getTelegramConfig(env);
        if (tgCfg.enabled) {
          const tgUsage = usageMap["telegram-private-channel"] || { usedBytes: 0 };
          shards.unshift({
            name: "telegram_vault",
            provider: `Telegram Vault (${tgCfg.tokens.length} Bot • Zero Signup • Unlimited)`,
            bucket: "telegram-private-channel",
            quota_gb: Number(env.MONTHLY_UPLOAD_QUOTA_GB || 100),
            used_gb: Math.round((tgUsage.usedBytes / 1024 ** 3) * 1000) / 1000,
            free_gb: monthly.remaining_gb,
            public_fast_mode: false,
          });
        }
        return withBookmark(reply({ monthly, shards }));
      }

      // Public catalog of ready vault videos (metadata ONLY — never exposes AES keys or segment URLs!)
      if (pathname === "/api/vault/videos" && method === "GET") {
        const student = await verifyStudentSession(request, env, db);
        const owner = student ? null : await verifyOwnerRequest(request, env, db);
        const { results } = await db
          .prepare(
            `SELECT id, title, topic, description, provider, encryption_mode, total_size_bytes,
                    duration_seconds, access_tier, created_at
             FROM video_vault
             WHERE status = 'ready'
             ORDER BY created_at DESC LIMIT 200`
          )
          .all();

        const videos = (results || []).map((v) => {
          const isLocked = v.access_tier !== "free";
          const unlocked =
            !isLocked ||
            Boolean(owner) ||
            Boolean(student && isScopeEntitled(student.allowed_scope, v.topic, v.id));
          return {
            id: v.id,
            title: v.title,
            topic: v.topic,
            description: v.description,
            provider: v.provider,
            encryption_mode: v.encryption_mode,
            size_mb: Math.round((Number(v.total_size_bytes || 0) / (1024 * 1024)) * 10) / 10,
            duration_seconds: Math.round(Number(v.duration_seconds || 0)),
            access_tier: v.access_tier,
            is_locked: isLocked,
            can_play: unlocked,
            created_at: v.created_at,
          };
        });
        return withBookmark(reply({ videos }));
      }

      // STEP 1 (Owner/CLI): Register an AES-128 Encrypted HLS Video & Receive Batch Presigned PUT URLs
      if (pathname === "/api/vault/admin/init-hls" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const nodes = getStorageNodes(env);
        if (!nodes.length) {
          return reply(
            { detail: "ابتدا حداقل یک فضای ابری S3 (R2 / Backblaze B2 / ابرآروان / Oracle OCI) متصل کنید." },
            400
          );
        }

        const body = await readJsonWithLimit(request, 256 * 1024);
        const title = String(body.title || "").trim().slice(0, 200);
        const topic = String(body.topic || "ریاضی").trim().slice(0, 80);
        const description = String(body.description || "").trim().slice(0, 2000);
        const aesKeyHex = String(body.aes_key_hex || "").trim();
        const aesIvHex = String(body.aes_iv_hex || "").trim().replace(/^0x/i, "");
        const totalSizeBytes = Math.max(1, Math.floor(Number(body.total_size_bytes || 0)));
        const durationSeconds = Math.max(0, Number(body.duration_seconds || 0));
        const targetDuration = Math.max(2, Math.min(30, Math.ceil(Number(body.target_duration || 12))));
        const accessTier = body.access_tier === "free" ? "free" : "locked";
        const segments = Array.isArray(body.segments) ? body.segments : [];

        if (title.length < 2) return reply({ detail: "عنوان ویدیو الزامی است." }, 400);
        if (!/^[0-9a-fA-F]{32}$/.test(aesKeyHex) || !/^[0-9a-fA-F]{32}$/.test(aesIvHex)) {
          return reply({ detail: "کلید AES-128 و IV باید هر دو ۳۲ کاراکتر هگز (۱۶ بایت) باشند." }, 400);
        }
        if (!segments.length || segments.length > 2000) {
          return reply({ detail: "تعداد سگمنت‌های HLS باید بین ۱ تا ۲۰۰۰ قطعه باشد." }, 400);
        }

        // Enforce 100 GB/month upload quota cleanly
        const monthly = await getMonthlyUploadUsage(db, env);
        if (monthly.used_bytes + totalSizeBytes > monthly.quota_bytes) {
          return reply(
            {
              detail: `سقف آپلود ماهانه (${monthly.quota_gb} گیگابایت) تکمیل می‌شود. مصرف فعلی ماه ${monthly.month}: ${monthly.used_gb} GB.`,
            },
            413
          );
        }

        const usageMap = await getBucketUsageMap();
        const rawSegments = segments.map((s, idx) => ({
          name: String(s.name || `seg_${String(idx).padStart(4, "0")}.ts`).replace(/[^a-zA-Z0-9._-]/g, "_"),
          duration: Number(s.duration || targetDuration),
          size_bytes: Math.max(0, Math.floor(Number(s.size_bytes || 0))),
        }));

        const alloc = allocateFloatingSegments(
          nodes,
          usageMap,
          rawSegments,
          totalSizeBytes,
          String(body.preferred_node || "")
        );
        const videoId = crypto.randomUUID();
        const monthKey = getCurrentMonthKey();
        const objectPrefix = `vault/${monthKey}/${videoId}`;
        const encryptedKey = await encryptVideoKeyForStorage(env, aesKeyHex);

        const isStriped = alloc.mode === "floating_striped";
        const storageNodeLabel = isStriped ? "floating_mesh" : alloc.primaryNode.name;
        const providerLabel = isStriped
          ? `Floating Mesh (${Object.keys(alloc.shardBytes).length} Shards)`
          : alloc.primaryNode.provider;
        const bucketLabel = isStriped
          ? Object.keys(alloc.shardBytes).join(",")
          : alloc.primaryNode.bucket;

        await db
          .prepare(
            `INSERT INTO video_vault (
              id, title, topic, description, storage_node, provider, bucket, object_prefix,
              encryption_mode, encrypted_aes_key, aes_iv_hex, target_duration, segments_json,
              total_size_bytes, duration_seconds, status, upload_month, access_tier
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'AES-128-HLS', ?, ?, ?, ?, ?, ?, 'uploading', ?, ?)`
          )
          .bind(
            videoId,
            title,
            topic,
            description,
            storageNodeLabel,
            providerLabel,
            bucketLabel,
            objectPrefix,
            encryptedKey,
            aesIvHex,
            targetDuration,
            JSON.stringify(alloc.segments),
            totalSizeBytes,
            durationSeconds,
            monthKey,
            accessTier
          )
          .run();

        // Sign first batch of segment PUT URLs grouped by assigned shard (supports cross-shard floating striping!)
        const firstBatch = alloc.segments.slice(0, 80);
        const nodeMap = new Map(nodes.map((n) => [n.name, n]));
        const byShard = new Map();
        firstBatch.forEach((seg, idx) => {
          const target = nodeMap.get(seg.node) || alloc.primaryNode;
          if (!byShard.has(target.name)) byShard.set(target.name, { node: target, items: [] });
          byShard.get(target.name).items.push({ idx, name: seg.name });
        });

        const signedBatch = new Array(firstBatch.length);
        await Promise.all(
          Array.from(byShard.values()).map(async ({ node: targetNode, items }) => {
            const urls = await presignS3UrlBatch(
              targetNode,
              "PUT",
              items.map((it) => `${objectPrefix}/${it.name}`),
              3600
            );
            items.forEach((it, j) => {
              signedBatch[it.idx] = { name: it.name, node: targetNode.name, upload_url: urls[j] };
            });
          })
        );

        return withBookmark(
          reply(
            {
              video_id: videoId,
              allocation_mode: alloc.mode,
              storage_node: storageNodeLabel,
              provider: providerLabel,
              bucket: bucketLabel,
              shard_bytes: alloc.shardBytes,
              object_prefix: objectPrefix,
              total_segments: alloc.segments.length,
              signed_batch: signedBatch,
            },
            201
          )
        );
      }

      // STEP 2 (Owner/CLI): Sign additional segment PUT URL batches (for long videos > 80 segments)
      if (pathname === "/api/vault/admin/sign-segments" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 32768);
        const videoId = String(body.video_id || "").trim();
        const names = Array.isArray(body.segment_names) ? body.segment_names.slice(0, 100) : [];
        if (!videoId || !names.length) return reply({ detail: "پارامترها ناقص است." }, 400);

        const row = await db
          .prepare("SELECT storage_node, object_prefix, segments_json FROM video_vault WHERE id = ?")
          .bind(videoId)
          .first();
        if (!row) return reply({ detail: "ویدیو پیدا نشد." }, 404);

        const nodes = getStorageNodes(env);
        const nodeMap = new Map(nodes.map((n) => [n.name, n]));
        const allSegs = safeJsonParse(row.segments_json, []);
        const segNodeLookup = new Map(allSegs.map((s) => [s.name, s.node || row.storage_node]));

        const cleanNames = names.map((n) => String(n).replace(/[^a-zA-Z0-9._-]/g, "_"));
        const byShard = new Map();
        cleanNames.forEach((name, idx) => {
          const targetName = segNodeLookup.get(name) || row.storage_node;
          const targetNode = nodeMap.get(targetName) || nodes[0];
          if (!targetNode) throw Object.assign(new Error("نود ذخیره‌سازی یافت نشد."), { status: 500 });
          if (!byShard.has(targetNode.name)) byShard.set(targetNode.name, { node: targetNode, items: [] });
          byShard.get(targetNode.name).items.push({ idx, name });
        });

        const signedBatch = new Array(cleanNames.length);
        await Promise.all(
          Array.from(byShard.values()).map(async ({ node: targetNode, items }) => {
            const urls = await presignS3UrlBatch(
              targetNode,
              "PUT",
              items.map((it) => `${row.object_prefix}/${it.name}`),
              3600
            );
            items.forEach((it, j) => {
              signedBatch[it.idx] = { name: it.name, node: targetNode.name, upload_url: urls[j] };
            });
          })
        );

        return withBookmark(reply({ signed_batch: signedBatch }));
      }

      // STEP 3 (Owner/CLI): Finalize encrypted HLS upload -> marks ready, updates 100GB monthly ledger & media_files
      if (pathname === "/api/vault/admin/finalize-hls" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 16384);
        const videoId = String(body.video_id || "").trim();
        const row = await db.prepare("SELECT * FROM video_vault WHERE id = ?").bind(videoId).first();
        if (!row) return reply({ detail: "ویدیو پیدا نشد." }, 404);

        const finalBytes = Math.max(
          Number(row.total_size_bytes || 0),
          Math.floor(Number(body.actual_size_bytes || 0))
        );

        await db
          .prepare("UPDATE video_vault SET status = 'ready', total_size_bytes = ? WHERE id = ?")
          .bind(finalBytes, videoId)
          .run();

        await addMonthlyUploadUsage(db, finalBytes, 1, row.upload_month || getCurrentMonthKey());

        // Track exact per-shard usage in media_files so Floating Mesh knows real free space on every shard!
        const allNodes = getStorageNodes(env);
        const nodeByName = new Map(allNodes.map((n) => [n.name, n]));
        const segs = safeJsonParse(row.segments_json, []);
        const perShardCounts = new Map();
        for (const s of segs) {
          const sn = s.node || row.storage_node;
          perShardCounts.set(sn, (perShardCounts.get(sn) || 0) + Math.max(1, Number(s.size_bytes || 1)));
        }
        const totalWeight = Array.from(perShardCounts.values()).reduce((a, b) => a + b, 0) || 1;
        const insertStmts = [];
        for (const [sn, w] of perShardCounts.entries()) {
          const nObj = nodeByName.get(sn);
          const shareBytes = Math.round((w / totalWeight) * finalBytes);
          insertStmts.push(
            db
              .prepare(
                `INSERT INTO media_files (id, filename, folder, provider, bucket, object_key, size_bytes, content_type, url, upload_month)
                 VALUES (?, ?, 'vault', ?, ?, ?, ?, 'application/vnd.apple.mpegurl', ?, ?)`
              )
              .bind(
                crypto.randomUUID(),
                `${row.title}.m3u8`,
                nObj ? nObj.provider : row.provider,
                nObj ? nObj.bucket : row.bucket,
                row.object_prefix,
                shareBytes,
                `/api/vault/videos/${videoId}/playlist.m3u8`,
                row.upload_month || getCurrentMonthKey()
              )
          );
        }
        if (insertStmts.length) await db.batch(insertStmts);

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "vault.video_published",
            target: videoId,
            status: "success",
            ipHash,
            userAgent,
            meta: { title: row.title, provider: row.provider, size_mb: Math.round(finalBytes / (1024 * 1024)) },
          })
        );

        ctx.waitUntil(purgeEdgeCache(url.origin, ["/api/bootstrap"]));
        return withBookmark(reply({ finalized: true, video_id: videoId, status: "ready" }));
      }

      const vaultDeleteMatch = pathname.match(/^\/api\/vault\/admin\/videos\/([^/]+)$/);
      if (vaultDeleteMatch && method === "DELETE") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const vid = decodeURIComponent(vaultDeleteMatch[1]);
        const purgeCloud = url.searchParams.get("purge_cloud") !== "false";

        const row = await db.prepare("SELECT * FROM video_vault WHERE id = ?").bind(vid).first();
        if (!row) return reply({ detail: "ویدیو پیدا نشد." }, 404);

        let purgedSegments = 0;
        let remainingSegments = 0;
        if (purgeCloud && row.storage_node === "telegram_vault") {
          const segs = safeJsonParse(row.segments_json, []);
          const msgIds = segs.map((s) => Number(s.tg_msg_id || 0)).filter((m) => m > 0);
          const tgDel = await deleteTelegramMessages(env, msgIds, 35);
          purgedSegments = tgDel.deleted;
          remainingSegments = tgDel.remaining;
        } else if (purgeCloud) {
          const allNodes = getStorageNodes(env);
          const nodeMap = new Map(allNodes.map((n) => [n.name, n]));
          const segs = safeJsonParse(row.segments_json, []);
          const byNode = new Map();
          for (const s of segs) {
            const sn = s.node || row.storage_node;
            if (!byNode.has(sn)) byNode.set(sn, []);
            byNode.get(sn).push(`${row.object_prefix}/${s.name}`);
          }
          let budget = 38; // Stay safely under Cloudflare Free 50-subrequest limit
          for (const [sn, keys] of byNode.entries()) {
            const target = nodeMap.get(sn);
            if (!target || budget <= 0) {
              remainingSegments += keys.length;
              continue;
            }
            const res = await purgeShardPrefixObjects(target, keys, budget);
            purgedSegments += res.deleted;
            remainingSegments += res.remaining;
            budget -= res.deleted;
          }
        }

        // Remove DB metadata & free tracked bucket space for the Rolling Monthly Floating Pool!
        await db.batch([
          db.prepare("DELETE FROM video_vault WHERE id = ?").bind(vid),
          db.prepare("DELETE FROM media_files WHERE object_key = ?").bind(row.object_prefix),
        ]);
        ctx.waitUntil(
          Promise.all([
            purgeEdgeCache(url.origin, ["/api/bootstrap"]),
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "vault.video_purged",
              target: vid,
              status: "success",
              ipHash,
              userAgent,
              meta: { purged_segments: purgedSegments, remaining_segments: remainingSegments },
            }),
          ])
        );
        return withBookmark(
          reply({
            deleted: vid,
            purged_segments: purgedSegments,
            remaining_segments: remainingSegments,
            freed_mb: Math.round((Number(row.total_size_bytes || 0) / (1024 * 1024)) * 10) / 10,
          })
        );
      }

      // PLAYBACK STEP 1: Issue Session-Bound Short-Lived Playback Token + Dynamic Watermark Payload
      const vaultSessionMatch = pathname.match(/^\/api\/vault\/videos\/([^/]+)\/session$/);
      if (vaultSessionMatch && method === "POST") {
        const videoId = decodeURIComponent(vaultSessionMatch[1]);
        const row = await db
          .prepare("SELECT id, title, topic, access_tier, status FROM video_vault WHERE id = ?")
          .bind(videoId)
          .first();
        if (!row || row.status !== "ready") {
          return reply({ detail: "ویدیوی مورد نظر آماده پخش نیست یا وجود ندارد." }, 404);
        }

        const owner = await verifyOwnerRequest(request, env, db);
        const student = owner ? null : await verifyStudentSession(request, env, db);

        let actorType = "guest";
        let actorId = "public";
        let deviceHash = ipHash;
        let watermarkText = `MATHLAB • ${ipHash.slice(0, 6)}`;

        if (owner) {
          actorType = "owner";
          actorId = String(owner.sid);
          deviceHash = ipHash;
          watermarkText = `مدرس (${owner.sub}) • پیش‌نمایش`;
        } else if (student) {
          if (row.access_tier !== "free" && !isScopeEntitled(student.allowed_scope, row.topic, row.id)) {
            return reply({ detail: "کد اشتراک شما شامل این مبحث/ویدیو نمی‌شود." }, 403);
          }
          actorType = "student";
          actorId = student.license_id;
          deviceHash = student.device_hash;
          watermarkText = `${student.student_name} • ${student.code_preview} • ${ipHash.slice(0, 6)}`;
        } else if (row.access_tier !== "free") {
          return reply({ detail: "این ویدیو قفل است؛ لطفاً ابتدا کد اشتراک دانش‌آموزی خود را وارد کنید." }, 401);
        }

        const pt = await createPlaybackToken(env, {
          videoId: row.id,
          actorType,
          actorId,
          deviceHash,
          watermarkText,
        });

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner ? owner.sub : student ? student.student_name : "public",
            action: "vault.play_session",
            target: row.id,
            status: "success",
            ipHash,
            userAgent,
          })
        );

        return withBookmark(
          reply({
            video_id: row.id,
            title: row.title,
            playlist_url: `${url.origin}/api/vault/videos/${encodeURIComponent(row.id)}/playlist.m3u8?pt=${encodeURIComponent(pt)}`,
            watermark: watermarkText,
            expires_in: 900,
          })
        );
      }

      // PLAYBACK STEP 2: Dynamically Serve Rewritten HLS .m3u8 Manifest (Same-Origin for iOS Safari & hls.js!)
      const vaultPlaylistMatch = pathname.match(/^\/api\/vault\/videos\/([^/]+)\/playlist\.m3u8$/);
      if (vaultPlaylistMatch && method === "GET") {
        const videoId = decodeURIComponent(vaultPlaylistMatch[1]);
        const pt = url.searchParams.get("pt") || "";
        const claim = await verifyPlaybackToken(env, pt, videoId);
        if (!claim) {
          return new Response("Playback token expired or invalid", { status: 403, headers: API_SECURITY_HEADERS });
        }

        // Enforce HttpOnly session binding so copied links fail in another browser/VLC/IDM!
        if (claim.at === "student") {
          const st = await verifyStudentSession(request, env, db);
          if (!st || st.license_id !== claim.aid || st.device_hash !== claim.dev) {
            return new Response("Session binding mismatch — link sharing blocked", {
              status: 403,
              headers: API_SECURITY_HEADERS,
            });
          }
        } else if (claim.at === "owner") {
          const ow = await verifyOwnerRequest(request, env, db);
          if (!ow || String(ow.sid) !== claim.aid) {
            return new Response("Owner session expired", { status: 403, headers: API_SECURITY_HEADERS });
          }
        }

        const row = await db.prepare("SELECT * FROM video_vault WHERE id = ? AND status = 'ready'").bind(videoId).first();
        if (!row) return new Response("Video not found", { status: 404, headers: API_SECURITY_HEADERS });

        const allNodes = getStorageNodes(env);
        if (row.storage_node !== "telegram_vault" && !allNodes.length) {
          return new Response("Floating storage pool offline", { status: 503, headers: API_SECURITY_HEADERS });
        }
        const manifest = await buildEncryptedHlsPlaylist(url.origin, row, allNodes, pt);
        return new Response(manifest, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
            "Cache-Control": "no-store, no-cache, must-revalidate",
            ...API_SECURITY_HEADERS,
            ...cors,
          },
        });
      }

      // PLAYBACK STEP 3 (EDGE KMS): Deliver Raw 16-Byte AES-128 Key ONLY to Verified Device Session
      const vaultKeyMatch = pathname.match(/^\/api\/vault\/videos\/([^/]+)\/key$/);
      if (vaultKeyMatch && method === "GET") {
        const fetchSite = request.headers.get("Sec-Fetch-Site") || "";
        if (fetchSite === "cross-site") {
          return new Response("Cross-site key request blocked", { status: 403, headers: API_SECURITY_HEADERS });
        }

        const videoId = decodeURIComponent(vaultKeyMatch[1]);
        const pt = url.searchParams.get("pt") || "";
        const claim = await verifyPlaybackToken(env, pt, videoId);
        if (!claim) {
          return new Response("Invalid or expired key token", { status: 403, headers: API_SECURITY_HEADERS });
        }

        if (claim.at === "student") {
          const st = await verifyStudentSession(request, env, db);
          if (!st || st.license_id !== claim.aid || st.device_hash !== claim.dev) {
            return new Response("Unauthorized key request (device/session mismatch)", {
              status: 403,
              headers: API_SECURITY_HEADERS,
            });
          }
        } else if (claim.at === "owner") {
          const ow = await verifyOwnerRequest(request, env, db);
          if (!ow || String(ow.sid) !== claim.aid) {
            return new Response("Unauthorized owner key request", {
              status: 403,
              headers: API_SECURITY_HEADERS,
            });
          }
        }

        const row = await db
          .prepare("SELECT encrypted_aes_key, status FROM video_vault WHERE id = ?")
          .bind(videoId)
          .first();
        if (!row || row.status !== "ready") {
          return new Response("Key unavailable", { status: 404, headers: API_SECURITY_HEADERS });
        }

        const rawKey16 = await decryptVideoKeyFromStorage(env, row.encrypted_aes_key);
        return new Response(rawKey16, {
          status: 200,
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Length": "16",
            "Cache-Control": "no-store, no-cache, must-revalidate, private",
            Pragma: "no-cache",
            ...API_SECURITY_HEADERS,
            ...cors,
          },
        });
      }

      // ==================== ZERO-SIGNUP TELEGRAM ENCRYPTED VAULT (v7) ====================
      // Public/Media route for PDF handouts & exam images stored in Telegram Vault
      const tgFileMatch = pathname.match(/^\/api\/tg-file\/([^/]+)$/);
      if (tgFileMatch && method === "GET") {
        const mediaId = decodeURIComponent(tgFileMatch[1]);
        const row = await db
          .prepare("SELECT filename, object_key, content_type FROM media_files WHERE id = ? AND bucket = 'telegram-private-channel'")
          .bind(mediaId)
          .first();
        if (!row) return new Response("File not found", { status: 404, headers: API_SECURITY_HEADERS });
        const [fileId, tokIdx] = String(row.object_key || "").split("|");
        const streamRes = await streamFileFromTelegram(
          env,
          fileId,
          Number(tokIdx || 0),
          row.content_type || "application/octet-stream"
        );
        const h = new Headers(streamRes.headers);
        Object.entries({ ...API_SECURITY_HEADERS, ...cors }).forEach(([k, v]) => h.set(k, v));
        h.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(row.filename || "file")}`);
        return new Response(streamRes.body, { status: streamRes.status, headers: h });
      }

      // STEP 1 (Telegram Vault): Initialize encrypted HLS video record
      if (pathname === "/api/vault/admin/tg-init-hls" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const tgCfg = getTelegramConfig(env);
        if (!tgCfg.enabled) {
          return reply(
            { detail: "ابتدا TG_BOT_TOKEN و TG_CHANNEL_ID را در Cloudflare Secrets تنظیم کنید." },
            400
          );
        }

        const body = await readJsonWithLimit(request, 65536);
        const title = String(body.title || "").trim().slice(0, 200);
        const topic = String(body.topic || "ریاضی").trim().slice(0, 80);
        const description = String(body.description || "").trim().slice(0, 2000);
        const aesKeyHex = String(body.aes_key_hex || "").trim();
        const aesIvHex = String(body.aes_iv_hex || "").trim().replace(/^0x/i, "");
        const totalSizeBytes = Math.max(1, Math.floor(Number(body.total_size_bytes || 0)));
        const durationSeconds = Math.max(0, Number(body.duration_seconds || 0));
        const targetDuration = Math.max(2, Math.min(30, Math.ceil(Number(body.target_duration || 12))));
        const accessTier = body.access_tier === "free" ? "free" : "locked";

        if (title.length < 2) return reply({ detail: "عنوان ویدیو الزامی است." }, 400);
        if (!/^[0-9a-fA-F]{32}$/.test(aesKeyHex) || !/^[0-9a-fA-F]{32}$/.test(aesIvHex)) {
          return reply({ detail: "کلید AES-128 و IV نامعتبر است." }, 400);
        }

        const monthly = await getMonthlyUploadUsage(db, env);
        if (monthly.used_bytes + totalSizeBytes > monthly.quota_bytes) {
          return reply(
            { detail: `سقف آپلود ماهانه (${monthly.quota_gb} گیگابایت) تکمیل می‌شود.` },
            413
          );
        }

        const videoId = crypto.randomUUID();
        const monthKey = getCurrentMonthKey();
        const encryptedKey = await encryptVideoKeyForStorage(env, aesKeyHex);

        await db
          .prepare(
            `INSERT INTO video_vault (
              id, title, topic, description, storage_node, provider, bucket, object_prefix,
              encryption_mode, encrypted_aes_key, aes_iv_hex, target_duration, segments_json,
              total_size_bytes, duration_seconds, status, upload_month, access_tier
            ) VALUES (?, ?, ?, ?, 'telegram_vault', 'Telegram Encrypted Vault (Zero Signup)', 'telegram-private-channel', ?, 'AES-128-HLS', ?, ?, ?, '[]', ?, ?, 'uploading', ?, ?)`
          )
          .bind(
            videoId,
            title,
            topic,
            description,
            `tg/${monthKey}/${videoId}`,
            encryptedKey,
            aesIvHex,
            targetDuration,
            totalSizeBytes,
            durationSeconds,
            monthKey,
            accessTier
          )
          .run();

        return withBookmark(
          reply(
            {
              video_id: videoId,
              bot_count: tgCfg.tokens.length,
              provider: "Telegram Encrypted Vault (Zero Signup)",
            },
            201
          )
        );
      }

      // STEP 2 (Telegram Vault): Upload one AES-128 encrypted .ts chunk via Worker -> Telegram (NO VPN needed on laptop!)
      if (pathname === "/api/vault/admin/tg-upload-chunk" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const videoId = String(request.headers.get("X-Video-Id") || "").trim();
        const segName = String(request.headers.get("X-Seg-Name") || "seg.ts").replace(/[^a-zA-Z0-9._-]/g, "_");
        const segIndex = Number(request.headers.get("X-Seg-Index") || 0);
        if (!videoId) return reply({ detail: "هدر X-Video-Id ارسال نشده است." }, 400);

        const bytes = new Uint8Array(await request.arrayBuffer());
        if (!bytes.byteLength) return reply({ detail: "قطعه خالی است." }, 400);

        try {
          const uploaded = await uploadBlobToTelegram(
            env,
            bytes,
            `${videoId.slice(0, 8)}_${segName}.bin`,
            `ML-ENC ${videoId.slice(0, 8)} #${segIndex}`,
            segIndex
          );
          return withBookmark(reply({ uploaded }));
        } catch (err) {
          if (err?.status === 429) {
            return reply(
              { detail: err.message, retry_after: err.retryAfter || 5 },
              429,
              { "Retry-After": String(err.retryAfter || 5) }
            );
          }
          throw err;
        }
      }

      // STEP 3 (Telegram Vault): Finalize encrypted HLS video with Telegram file_ids
      if (pathname === "/api/vault/admin/tg-finalize-hls" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 256 * 1024);
        const videoId = String(body.video_id || "").trim();
        const segments = Array.isArray(body.segments) ? body.segments : [];
        if (!videoId || !segments.length) return reply({ detail: "اطلاعات سگمنت‌ها ناقص است." }, 400);

        const row = await db.prepare("SELECT * FROM video_vault WHERE id = ?").bind(videoId).first();
        if (!row) return reply({ detail: "ویدیو پیدا نشد." }, 404);

        const cleanSegments = segments.map((s, idx) => ({
          name: String(s.name || `seg_${String(idx).padStart(4, "0")}.ts`).replace(/[^a-zA-Z0-9._-]/g, "_"),
          duration: Number(s.duration || row.target_duration || 12),
          size_bytes: Math.max(0, Math.floor(Number(s.size_bytes || 0))),
          tg_file_id: String(s.tg_file_id || ""),
          tg_msg_id: Number(s.tg_msg_id || 0),
          tg_tok_idx: Number(s.tg_tok_idx || 0),
        }));

        const actualBytes = cleanSegments.reduce((acc, s) => acc + s.size_bytes, 0) || Number(row.total_size_bytes || 0);
        const monthKey = row.upload_month || getCurrentMonthKey();

        await db.batch([
          db
            .prepare("UPDATE video_vault SET status = 'ready', segments_json = ?, total_size_bytes = ? WHERE id = ?")
            .bind(JSON.stringify(cleanSegments), actualBytes, videoId),
          db
            .prepare(
              `INSERT INTO media_files (id, filename, folder, provider, bucket, object_key, size_bytes, content_type, url, upload_month)
               VALUES (?, ?, 'vault', 'Telegram Encrypted Vault', 'telegram-private-channel', ?, ?, 'application/vnd.apple.mpegurl', ?, ?)`
            )
            .bind(
              crypto.randomUUID(),
              `${row.title}.m3u8`,
              row.object_prefix,
              actualBytes,
              `/api/vault/videos/${videoId}/playlist.m3u8`,
              monthKey
            ),
        ]);

        await addMonthlyUploadUsage(db, actualBytes, 1, monthKey);
        ctx.waitUntil(
          Promise.all([
            purgeEdgeCache(url.origin, ["/api/bootstrap"]),
            recordAudit(db, {
              requestId,
              actor: owner.sub,
              action: "vault.telegram_published",
              target: videoId,
              status: "success",
              ipHash,
              userAgent,
              meta: { title: row.title, chunks: cleanSegments.length, size_mb: Math.round(actualBytes / (1024 * 1024)) },
            }),
          ])
        );

        return withBookmark(reply({ finalized: true, video_id: videoId, status: "ready" }));
      }

      // PLAYBACK STREAMING PROXY (Telegram Vault): Streams AES-128 encrypted .ts chunk to verified session ONLY
      const tgSegMatch = pathname.match(/^\/api\/vault\/videos\/([^/]+)\/tg-seg\/(\d+)$/);
      if (tgSegMatch && method === "GET") {
        const videoId = decodeURIComponent(tgSegMatch[1]);
        const segIdx = Number(tgSegMatch[2]);
        const pt = url.searchParams.get("pt") || "";
        const claim = await verifyPlaybackToken(env, pt, videoId);
        if (!claim) {
          return new Response("Invalid or expired segment token", { status: 403, headers: API_SECURITY_HEADERS });
        }

        if (claim.at === "student") {
          const st = await verifyStudentSession(request, env, db);
          if (!st || st.license_id !== claim.aid || st.device_hash !== claim.dev) {
            return new Response("Session mismatch — link sharing blocked", {
              status: 403,
              headers: API_SECURITY_HEADERS,
            });
          }
        } else if (claim.at === "owner") {
          const ow = await verifyOwnerRequest(request, env, db);
          if (!ow || String(ow.sid) !== claim.aid) {
            return new Response("Owner session expired", { status: 403, headers: API_SECURITY_HEADERS });
          }
        }

        const row = await db
          .prepare("SELECT segments_json, status FROM video_vault WHERE id = ?")
          .bind(videoId)
          .first();
        if (!row || row.status !== "ready") {
          return new Response("Video unavailable", { status: 404, headers: API_SECURITY_HEADERS });
        }
        const segs = safeJsonParse(row.segments_json, []);
        const seg = segs[segIdx];
        if (!seg || !seg.tg_file_id) {
          return new Response("Segment not found", { status: 404, headers: API_SECURITY_HEADERS });
        }

        const streamRes = await streamFileFromTelegram(env, seg.tg_file_id, Number(seg.tg_tok_idx || 0), "video/mp2t");
        const h = new Headers(streamRes.headers);
        Object.entries({ ...API_SECURITY_HEADERS, ...cors }).forEach(([k, v]) => h.set(k, v));
        return new Response(streamRes.body, { status: streamRes.status, headers: h });
      }

      // ==================== FULL STUDENT ACCOUNT PORTAL (v8.0) ====================
      if (pathname === "/api/account/register" && method === "POST") {
        const rl = await checkRateLimit(db, `ureg:${ipHash}`, 8, 600, 600);
        if (!rl.allowed) {
          return reply({ detail: "تعداد تلاش‌های ثبت‌نام بیش از حد مجاز است؛ چند دقیقه بعد تلاش کنید." }, 429);
        }
        const body = await readJsonWithLimit(request, 16384);
        const fullName = String(body.full_name || "").trim().slice(0, 100);
        const phone = normalizeIranPhone(body.phone);
        const grade = String(body.grade || "دوازدهم تجربی").trim().slice(0, 60);
        const password = String(body.password || "");

        if (fullName.length < 3) return reply({ detail: "نام و نام خانوادگی باید حداقل ۳ حرف باشد." }, 400);
        if (!isValidIranPhone(phone)) return reply({ detail: "شماره موبایل معتبر وارد کنید (مثلاً 09123456789)." }, 400);
        if (password.length < 6 || password.length > 100) {
          return reply({ detail: "رمز عبور باید حداقل ۶ کاراکتر باشد." }, 400);
        }

        const exists = await db.prepare("SELECT id FROM student_accounts WHERE phone = ?").bind(phone).first();
        if (exists) {
          return reply({ detail: "این شماره موبایل قبلاً ثبت‌نام کرده است؛ لطفاً از تب ورود وارد شوید." }, 409);
        }

        const { salt, hash } = await hashUserPassword(password);
        const uid = crypto.randomUUID();
        const nowIso = new Date().toISOString();

        await db
          .prepare(
            `INSERT INTO student_accounts (id, full_name, phone, grade, password_hash, salt, status, created_at, last_login_at)
             VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`
          )
          .bind(uid, fullName, phone, grade, hash, salt, nowIso, nowIso)
          .run();

        if (body.ref_code) {
          await recordReferralOnRegister(db, uid, body.ref_code);
        }
        const userObj = { id: uid, full_name: fullName, phone, grade, status: "active", created_at: nowIso };
        const token = await createUserSessionToken(env, userObj);
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: phone,
            action: "student.register",
            target: uid,
            status: "success",
            ipHash,
            userAgent,
          })
        );
        return withBookmark(
          reply({ authenticated: true, user: userObj }, 201, {}, [buildUserCookie(token, isSecure)])
        );
      }

      if (pathname === "/api/account/login" && method === "POST") {
        const rl = await checkRateLimit(db, `ulogin:${ipHash}`, 10, 300, 600);
        if (!rl.allowed) {
          return reply({ detail: "تعداد تلاش‌های ورود بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید." }, 429);
        }
        const body = await readJsonWithLimit(request, 8192);
        const phone = normalizeIranPhone(body.phone);
        const password = String(body.password || "");
        if (!isValidIranPhone(phone) || !password) {
          return reply({ detail: "شماره موبایل یا رمز عبور نامعتبر است." }, 400);
        }

        const row = await db.prepare("SELECT * FROM student_accounts WHERE phone = ?").bind(phone).first();
        if (!row || row.status !== "active") {
          return reply({ detail: "حساب کاربری با این شماره موبایل یافت نشد یا غیرفعال است." }, 401);
        }
        const ok = await verifyUserPassword(password, row.salt, row.password_hash);
        if (!ok) {
          return reply({ detail: "شماره موبایل یا رمز عبور اشتباه است." }, 401);
        }

        await resetRateLimit(db, `ulogin:${ipHash}`);
        await db
          .prepare("UPDATE student_accounts SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
          .bind(row.id)
          .run();

        const userObj = {
          id: row.id,
          full_name: row.full_name,
          phone: row.phone,
          grade: row.grade,
          status: row.status,
          created_at: row.created_at,
        };
        const token = await createUserSessionToken(env, userObj);
        return withBookmark(
          reply({ authenticated: true, user: userObj }, 200, {}, [buildUserCookie(token, isSecure)])
        );
      }

      if (pathname === "/api/account/logout" && method === "POST") {
        return withBookmark(reply({ logged_out: true }, 200, {}, [buildClearUserCookie(isSecure)]));
      }

      if (pathname === "/api/account/me" && method === "GET") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ authenticated: false, user: null }, 200);

        const [enrollRes, ordersRes, subsRes] = await db.batch([
          db
            .prepare(
              `SELECT e.id, e.course_id, e.access_code_id, e.access_code_plain, e.expires_at, e.status, e.created_at,
                      c.title AS course_title, c.topic AS course_topic, c.is_paid, c.cover_theme, c.access_scope,
                      a.revoked AS code_revoked, a.max_devices,
                      (SELECT COUNT(*) FROM license_devices d WHERE d.license_id = e.access_code_id) AS active_devices
               FROM student_enrollments e
               JOIN courses c ON c.id = e.course_id
               LEFT JOIN access_codes a ON a.id = e.access_code_id
               WHERE e.user_id = ?
               ORDER BY e.created_at DESC`
            )
            .bind(user.id),
          db
            .prepare(
              `SELECT o.*, c.title AS course_title
               FROM payment_orders o
               LEFT JOIN courses c ON c.id = o.course_id
               WHERE o.user_id = ?
               ORDER BY o.created_at DESC LIMIT 50`
            )
            .bind(user.id),
          db
            .prepare(
              `SELECT s.id, s.exam_id, s.correct_count, s.wrong_count, s.blank_count,
                      s.percentage, s.estimated_taraz, s.created_at, e.title AS exam_title
               FROM submissions s
               LEFT JOIN exams e ON e.id = s.exam_id
               WHERE s.user_id = ? OR s.student_id = ?
               ORDER BY s.created_at DESC LIMIT 50`
            )
            .bind(user.id, user.phone),
        ]);

        const enrollments = (enrollRes.results || []).map((e) => ({
          id: e.id,
          course_id: e.course_id,
          course_title: e.course_title,
          course_topic: e.course_topic,
          is_paid: Boolean(Number(e.is_paid)),
          cover_theme: e.cover_theme || "blue",
          access_scope: e.access_scope || "*",
          access_code_plain: e.access_code_plain,
          expires_at: Number(e.expires_at || 0),
          revoked: Boolean(Number(e.code_revoked || 0)),
          active_devices: Number(e.active_devices || 0),
          max_devices: Number(e.max_devices || 2),
          status: e.status,
          created_at: e.created_at,
        }));

        const orders = ordersRes.results || [];
        const examHistory = subsRes.results || [];

        return withBookmark(
          reply({
            authenticated: true,
            user,
            enrollments,
            orders,
            exam_history: examHistory,
          })
        );
      }

      if (pathname === "/api/account/profile" && method === "PUT") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "ابتدا وارد حساب کاربری خود شوید." }, 401);

        const body = await readJsonWithLimit(request, 8192);
        const fullName = String(body.full_name || user.full_name).trim().slice(0, 100);
        const grade = String(body.grade || user.grade).trim().slice(0, 60);
        if (fullName.length < 3) return reply({ detail: "نام و نام خانوادگی حداقل ۳ حرف باشد." }, 400);

        if (body.new_password) {
          const curPass = String(body.current_password || "");
          const newPass = String(body.new_password || "");
          if (newPass.length < 6) return reply({ detail: "رمز جدید باید حداقل ۶ کاراکتر باشد." }, 400);
          const row = await db
            .prepare("SELECT password_hash, salt FROM student_accounts WHERE id = ?")
            .bind(user.id)
            .first();
          const ok = await verifyUserPassword(curPass, row.salt, row.password_hash);
          if (!ok) return reply({ detail: "رمز عبور فعلی اشتباه است." }, 400);
          const { salt, hash } = await hashUserPassword(newPass);
          await db
            .prepare("UPDATE student_accounts SET full_name = ?, grade = ?, password_hash = ?, salt = ? WHERE id = ?")
            .bind(fullName, grade, hash, salt, user.id)
            .run();
        } else {
          await db
            .prepare("UPDATE student_accounts SET full_name = ?, grade = ? WHERE id = ?")
            .bind(fullName, grade, user.id)
            .run();
        }

        return withBookmark(reply({ updated: true, full_name: fullName, grade }));
      }

      // ==================== ZERO-COST SMART WATERFALL OTP & TELEGRAM WEBHOOK (v8.5) ====================
      if (pathname === "/api/account/forgot-password" && method === "POST") {
        const out = await handleForgotPasswordRequest(request, env, db);
        return withBookmark(reply(out.body, out.status));
      }

      if (pathname === "/api/account/reset-password" && method === "POST") {
        const out = await handleResetPasswordConfirm(request, env, db, hashUserPassword);
        return withBookmark(reply(out.body, out.status));
      }

      if (pathname === "/api/account/recovery-email" && method === "POST") {
        const out = await handleSaveRecoveryEmail(request, env, db, verifyUserSession);
        return withBookmark(reply(out.body, out.status));
      }

      if (pathname === "/api/telegram/webhook" && method === "POST") {
        const expectedSecret = String(env.TG_WEBHOOK_SECRET || "").trim();
        if (!expectedSecret) {
          return reply({ detail: "متغیر TG_WEBHOOK_SECRET در Cloudflare Secrets تنظیم نشده است." }, 503);
        }
        const providedSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
        const secretOk = await constantTimeSecretMatch(expectedSecret, providedSecret);
        if (!secretOk) {
          return reply({ detail: "Invalid Telegram webhook secret." }, 401);
        }
        const update = await readJsonWithLimit(request, 65536);
        await handleTelegramOtpUpdate(update, env, db);
        return withBookmark(reply({ ok: true }));
      }

      if (pathname === "/api/admin/telegram/setup-otp-webhook" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const out = await setupTelegramOtpWebhook(env, url.origin);
        return withBookmark(reply(out.body, out.status));
      }

      // ==================== MATHLAB v9.0 SUPER GROWTH & LEARNING API ====================
      if (pathname.startsWith("/api/growth/") || pathname.startsWith("/api/admin/growth/")) {
        const growthOut = await handleGrowthApi(request, env, db, {
          pathname,
          method,
          verifyUserSession,
          verifyOwnerRequest,
        });
        if (growthOut) {
          return withBookmark(reply(growthOut.body, growthOut.status));
        }
      }

      // ==================== MATHLAB v10.0 SIGNATURE SUITE API ====================
      if (pathname.startsWith("/api/sig/") || pathname.startsWith("/api/admin/sig/")) {
        const sigOut = await handleSignatureApi(request, env, db, {
          pathname,
          method,
          verifyUserSession,
          verifyOwnerRequest,
        });
        if (sigOut) {
          return withBookmark(reply(sigOut.body, sigOut.status));
        }
      }

      // Upload payment receipt image (<= 5 MB) for Card-to-Card orders via Telegram Vault
      if (pathname === "/api/account/upload-receipt" && method === "POST") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "ابتدا وارد حساب کاربری خود شوید." }, 401);
        const tgCfg = getTelegramConfig(env);
        if (!tgCfg.enabled) {
          return reply({ detail: "آپلود تصویر فیش فعال نیست؛ کافی است کد پیگیری واریز را وارد کنید." }, 400);
        }
        const form = await request.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") return reply({ detail: "تصویری انتخاب نشده است." }, 400);
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.byteLength > 5 * 1024 * 1024) {
          return reply({ detail: "حجم تصویر فیش نباید بیشتر از ۵ مگابایت باشد." }, 413);
        }
        const mediaId = crypto.randomUUID();
        const tgRes = await uploadBlobToTelegram(
          env,
          bytes,
          `receipt_${user.phone}_${Date.now()}.jpg`,
          `فیش واریزی ${user.full_name} (${user.phone})`
        );
        const fileUrl = `${url.origin}/api/tg-file/${encodeURIComponent(mediaId)}`;
        await db
          .prepare(
            `INSERT INTO media_files (id, filename, folder, provider, bucket, object_key, size_bytes, content_type, url)
             VALUES (?, ?, 'receipts', 'Telegram Encrypted Vault', 'telegram-private-channel', ?, ?, ?, ?)`
          )
          .bind(
            mediaId,
            file.name || "receipt.jpg",
            `${tgRes.file_id}|${tgRes.token_index}|${tgRes.message_id}`,
            tgRes.size_bytes,
            file.type || "image/jpeg",
            fileUrl
          )
          .run();
        return withBookmark(reply({ receipt_url: fileUrl }));
      }

      // ==================== COURSES STOREFRONT & ENROLLMENT (FREE + PAID) ====================
      if (pathname === "/api/courses" && method === "GET") {
        const { results } = await db
          .prepare("SELECT * FROM courses WHERE status = 'published' ORDER BY featured DESC, created_at DESC LIMIT 100")
          .all();
        const payInfo = await getPaymentSettings(db, env);
        return withBookmark(
          reply({
            courses: (results || []).map(mapCourseRow),
            payment_config: payInfo.publicConfig,
          })
        );
      }

      // 1-Click Free Course Enrollment (syncs straight into Student Panel + issues free access code!)
      const freeEnrollMatch = pathname.match(/^\/api\/courses\/([^/]+)\/enroll-free$/);
      if (freeEnrollMatch && method === "POST") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "برای ثبت‌نام در دوره رایگان ابتدا وارد حساب کاربری شوید." }, 401);
        const courseId = decodeURIComponent(freeEnrollMatch[1]);
        const course = await db
          .prepare("SELECT * FROM courses WHERE id = ? AND status = 'published'")
          .bind(courseId)
          .first();
        if (!course) return reply({ detail: "دوره مورد نظر یافت نشد." }, 404);
        if (Number(course.is_paid) === 1 && Number(course.price_toman) > 0) {
          return reply({ detail: "این دوره رایگان نیست؛ لطفاً از طریق صفحه خرید اقدام کنید." }, 400);
        }

        const grant = await grantCourseMultiLicense(db, env, {
          user,
          course,
          orderId: null,
          quantity: 1,
          generateAccessCodeFn: generateAccessCode,
          hashAccessCodeFn: hashAccessCode,
        });
        return withBookmark(
          reply({
            enrolled: true,
            course_id: course.id,
            course_title: course.title,
            access_code: grant.access_code_plain,
            expires_at: grant.expires_at,
          })
        );
      }

      // ==================== PAYMENT CHECKOUT & GATEWAY CALLBACKS ====================
      if (pathname === "/api/payments/checkout" && method === "POST") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "برای خرید دوره ابتدا وارد پنل کاربری خود شوید." }, 401);

        const body = await readJsonWithLimit(request, 16384);
        const courseId = String(body.course_id || "").trim();
        const gateway = String(body.gateway || "").trim();
        const receiptNote = String(body.receipt_note || "").trim().slice(0, 300);
        const receiptUrl = body.receipt_url ? assertSafeHttpUrl(body.receipt_url, true) || "" : "";

        const courseRow = await db
          .prepare("SELECT * FROM courses WHERE id = ? AND status = 'published'")
          .bind(courseId)
          .first();
        if (!courseRow) return reply({ detail: "دوره انتخابی پیدا نشد." }, 404);

        const course = mapCourseRow(courseRow);
        if (!course.is_paid || course.effective_price_toman <= 0) {
          const grant = await grantCourseMultiLicense(db, env, {
            user,
            course: courseRow,
            orderId: null,
            quantity: 1,
            generateAccessCodeFn: generateAccessCode,
            hashAccessCodeFn: hashAccessCode,
          });
          return withBookmark(
            reply({
              mode: "free",
              enrolled: true,
              access_code: grant.access_code_plain,
            })
          );
        }

        const payInfo = await getPaymentSettings(db, env);
        const quantity = Math.max(1, Math.min(10, Math.floor(Number(body.quantity || 1))));
        const forceNew = Boolean(body.force_new);
        const useWallet = Boolean(body.use_wallet);
        const orderId = crypto.randomUUID();
        const orderCode = `ML-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        const rawAmountToman = course.effective_price_toman * quantity;

        const discountInfo = await applyWalletAndReferralDiscount(
          db,
          user.id,
          rawAmountToman,
          useWallet,
          orderCode
        );
        const amountToman = discountInfo.final_amount_toman;

        // If wallet + referral discount fully covered the purchase, issue codes immediately!
        if (amountToman <= 0) {
          await db
            .prepare(
              `INSERT INTO payment_orders (
                id, order_code, user_id, course_id, student_name, student_phone,
                amount_toman, quantity, gateway, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'wallet', 'pending')`
            )
            .bind(orderId, orderCode, user.id, course.id, user.full_name, user.phone, rawAmountToman, quantity)
            .run();
          const newOrderRow = await db.prepare("SELECT * FROM payment_orders WHERE id = ?").bind(orderId).first();
          const fulfilled = await fulfillPaidOrderMultiLicense(db, env, newOrderRow, "WALLET-FULL", {
            generateAccessCodeFn: generateAccessCode,
            hashAccessCodeFn: hashAccessCode,
          });
          return withBookmark(
            reply({
              mode: "free",
              wallet_paid: true,
              order_code: orderCode,
              wallet_used_toman: discountInfo.wallet_used_toman,
              referral_discount_toman: discountInfo.referral_discount_toman,
              access_code: fulfilled.issued_code_plain,
              issued_codes: fulfilled.issued_codes,
            })
          );
        }

        const allowedGw = payInfo.publicConfig.gateways.find((g) => g.id === gateway);
        if (!allowedGw) {
          return reply({ detail: "درگاه پرداخت انتخاب‌شده فعال نیست." }, 400);
        }

        if (gateway === "smart_c2c") {
          const nowSec = Math.floor(Date.now() / 1000);
          // Reuse existing unexpired pending_sms order ONLY if same quantity & not forcing a new one
          const existingPending = forceNew
            ? null
            : await db
                .prepare(
                  `SELECT * FROM payment_orders
                   WHERE user_id = ? AND course_id = ? AND gateway = 'smart_c2c'
                     AND status = 'pending_sms' AND expires_at_ts > ? AND COALESCE(quantity, 1) = ?
                   ORDER BY created_at DESC LIMIT 1`
                )
                .bind(user.id, course.id, nowSec + 60, quantity)
                .first();

          if (existingPending && Number(existingPending.payable_amount_toman) > 0) {
            return withBookmark(
              reply({
                mode: "smart_c2c",
                order_code: existingPending.order_code,
                quantity: Number(existingPending.quantity || 1),
                base_amount_toman: Number(existingPending.amount_toman),
                payable_amount_toman: Number(existingPending.payable_amount_toman),
                payable_amount_rial: Number(existingPending.payable_amount_toman) * 10,
                unique_offset_toman: Number(existingPending.unique_offset_toman || 0),
                expires_at_ts: Number(existingPending.expires_at_ts),
                card: payInfo.publicConfig.card_to_card,
                status: "pending_sms",
              })
            );
          }

          const { payableAmountToman, offsetToman } = await allocateUniquePayableAmount(db, amountToman);
          const expiryMin = payInfo.secrets.smartC2cExpiryMinutes || 30;
          const expiresAtTs = nowSec + expiryMin * 60;

          await db
            .prepare(
              `INSERT INTO payment_orders (
                id, order_code, user_id, course_id, student_name, student_phone,
                amount_toman, payable_amount_toman, unique_offset_toman, expires_at_ts,
                quantity, gateway, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'smart_c2c', 'pending_sms')`
            )
            .bind(
              orderId,
              orderCode,
              user.id,
              course.id,
              user.full_name,
              user.phone,
              amountToman,
              payableAmountToman,
              offsetToman,
              expiresAtTs,
              quantity
            )
            .run();

          return withBookmark(
            reply(
              {
                mode: "smart_c2c",
                order_code: orderCode,
                quantity,
                base_amount_toman: amountToman,
                payable_amount_toman: payableAmountToman,
                payable_amount_rial: payableAmountToman * 10,
                unique_offset_toman: offsetToman,
                expires_at_ts: expiresAtTs,
                card: payInfo.publicConfig.card_to_card,
                status: "pending_sms",
              },
              201
            )
          );
        }

        if (gateway === "card_to_card") {
          if (receiptNote.length < 4 && !receiptUrl) {
            return reply({ detail: "لطفاً کد پیگیری واریز (یا تصویر فیش) را وارد کنید." }, 400);
          }
          await db
            .prepare(
              `INSERT INTO payment_orders (
                id, order_code, user_id, course_id, student_name, student_phone,
                amount_toman, quantity, gateway, receipt_note, receipt_url, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'card_to_card', ?, ?, 'pending_review')`
            )
            .bind(
              orderId,
              orderCode,
              user.id,
              course.id,
              user.full_name,
              user.phone,
              amountToman,
              quantity,
              receiptNote,
              receiptUrl
            )
            .run();

          return withBookmark(
            reply(
              {
                mode: "card_to_card",
                order_code: orderCode,
                quantity,
                status: "pending_review",
                message:
                  quantity > 1
                    ? `فیش واریزی برای ${quantity} اشتراک ثبت شد! پس از تایید مدرس، هر ${quantity} کد اشتراک مستقل در پنل شما فعال می‌شود.`
                    : "فیش واریزی شما ثبت شد! پس از تایید مدرس در پنل مدیریت، کد اشتراک اختصاصی به‌صورت خودکار در بخش «دوره‌های من» ظاهر می‌شود.",
              },
              201
            )
          );
        }

        const callbackUrl = `${url.origin}/api/payments/callback/${encodeURIComponent(gateway)}?order=${encodeURIComponent(orderCode)}`;
        const desc = `خرید دوره ${course.title}${quantity > 1 ? ` (${quantity} عدد)` : ""} — ${user.full_name} (${orderCode})`;
        let gwRes;

        if (gateway === "zarinpal") {
          gwRes = await requestZarinpalPayment(env, payInfo.secrets, {
            amountToman,
            description: desc,
            callbackUrl,
            mobile: user.phone,
            orderCode,
          });
        } else if (gateway === "zibal") {
          gwRes = await requestZibalPayment(env, payInfo.secrets, {
            amountToman,
            description: desc,
            callbackUrl,
            mobile: user.phone,
            orderCode,
          });
        } else if (gateway === "payping") {
          gwRes = await requestPaypingPayment(env, payInfo.secrets, {
            amountToman,
            description: desc,
            callbackUrl,
            mobile: user.phone,
            payerName: user.full_name,
            orderCode,
          });
        } else {
          return reply({ detail: "درگاه پرداخت پشتیبانی نمی‌شود." }, 400);
        }

        await db
          .prepare(
            `INSERT INTO payment_orders (
              id, order_code, user_id, course_id, student_name, student_phone,
              amount_toman, quantity, gateway, gateway_authority, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
          )
          .bind(
            orderId,
            orderCode,
            user.id,
            course.id,
            user.full_name,
            user.phone,
            amountToman,
            quantity,
            gateway,
            gwRes.authority
          )
          .run();

        return withBookmark(
          reply({
            mode: "redirect",
            order_code: orderCode,
            payment_url: gwRes.paymentUrl,
          })
        );
      }

      // Payment Gateway Return Callbacks (ZarinPal GET, Zibal GET, PayPing POST/GET)
      const payCbMatch = pathname.match(/^\/api\/payments\/callback\/(zarinpal|zibal|payping)$/);
      if (payCbMatch && (method === "GET" || method === "POST")) {
        const gw = payCbMatch[1];
        let orderCode = url.searchParams.get("order") || "";
        let zpStatus = url.searchParams.get("Status") || "";
        let authority = url.searchParams.get("Authority") || "";
        let zbSuccess = url.searchParams.get("success") || "";
        let zbTrackId = url.searchParams.get("trackId") || "";
        let ppRefId = "";
        let ppCode = "";
        let ppStatus = "";

        if (gw === "payping" && method === "POST") {
          const ct = (request.headers.get("Content-Type") || "").toLowerCase();
          if (ct.includes("application/json")) {
            const j = await request.json().catch(() => ({}));
            ppStatus = String(j.status ?? "");
            const d = typeof j.data === "string" ? safeJsonParse(j.data, {}) : j.data || j;
            ppRefId = String(d.paymentRefId || "");
            ppCode = String(d.paymentCode || "");
            if (!orderCode && d.clientRefId) orderCode = String(d.clientRefId);
          } else {
            const fd = await request.formData().catch(() => null);
            if (fd) {
              ppStatus = String(fd.get("status") ?? "");
              const rawData = fd.get("data");
              const d = typeof rawData === "string" ? safeJsonParse(rawData, {}) : {};
              ppRefId = String(d.paymentRefId || fd.get("paymentRefId") || "");
              ppCode = String(d.paymentCode || fd.get("paymentCode") || "");
              if (!orderCode && d.clientRefId) orderCode = String(d.clientRefId);
            }
          }
        }

        const lookupAuth = gw === "zarinpal" ? authority : gw === "zibal" ? zbTrackId : ppCode;
        const orderRow = orderCode
          ? await db.prepare("SELECT * FROM payment_orders WHERE order_code = ?").bind(orderCode).first()
          : lookupAuth
          ? await db.prepare("SELECT * FROM payment_orders WHERE gateway_authority = ?").bind(lookupAuth).first()
          : null;

        if (!orderRow) {
          return Response.redirect(`${url.origin}/#payment-result?status=notfound`, 302);
        }

        const payInfo = await getPaymentSettings(db, env);
        let verification = { verified: false, error: "تراکنش توسط کاربر لغو شد." };

        if (gw === "zarinpal" && zpStatus === "OK" && authority) {
          verification = await verifyZarinpalPayment(env, payInfo.secrets, {
            authority,
            amountToman: Number(orderRow.amount_toman),
          });
        } else if (gw === "zibal" && zbSuccess === "1" && zbTrackId) {
          verification = await verifyZibalPayment(env, payInfo.secrets, {
            trackId: zbTrackId,
          });
        } else if (gw === "payping" && (ppStatus === "1" || ppRefId)) {
          verification = await verifyPaypingPayment(env, payInfo.secrets, {
            paymentRefId: ppRefId,
            paymentCode: ppCode || orderRow.gateway_authority,
            amountToman: Number(orderRow.amount_toman),
          });
        }

        if (verification.verified) {
          await fulfillPaidOrderMultiLicense(db, env, orderRow, verification.refId, {
            generateAccessCodeFn: generateAccessCode,
            hashAccessCodeFn: hashAccessCode,
          });
          ctx.waitUntil(creditReferralOnPaidOrder(db, env, orderRow));
          return Response.redirect(
            `${url.origin}/#payment-result?order=${encodeURIComponent(orderRow.order_code)}&status=paid`,
            302
          );
        }

        await db
          .prepare("UPDATE payment_orders SET status = 'failed', receipt_note = ? WHERE id = ? AND status != 'paid'")
          .bind(String(verification.error || "ناموفق").slice(0, 240), orderRow.id)
          .run();

        return Response.redirect(
          `${url.origin}/#payment-result?order=${encodeURIComponent(orderRow.order_code)}&status=failed`,
          302
        );
      }

      // Fetch verified receipt & issued code for the owning student
      const orderFetchMatch = pathname.match(/^\/api\/payments\/orders\/([^/]+)$/);
      if (orderFetchMatch && method === "GET") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "لطفاً وارد حساب کاربری خود شوید." }, 401);
        const oCode = decodeURIComponent(orderFetchMatch[1]);
        const row = await db
          .prepare(
            `SELECT o.*, c.title AS course_title, c.topic AS course_topic
             FROM payment_orders o
             LEFT JOIN courses c ON c.id = o.course_id
             WHERE o.order_code = ? AND o.user_id = ?`
          )
          .bind(oCode, user.id)
          .first();
        if (!row) return reply({ detail: "سفارش مورد نظر یافت نشد." }, 404);
        return withBookmark(reply({ order: row }));
      }

      // ==================== SMART CARD-TO-CARD SMS WEBHOOK & LIVE POLLING (v8.1) ====================
      // Shared processor used by BOTH live phone webhook AND Admin Simulator
      const processIncomingBankSms = async (sender, smsBody, isDryRun = false) => {
        const payInfo = await getPaymentSettings(db, env);
        const allowCheck = isSenderAllowed(sender, payInfo.secrets.smartC2cAllowedSenders);
        const parsed = parseIranianBankDepositSms(smsBody);
        const rawPreview = String(smsBody || "").trim().slice(0, 260);
        const normSender = normalizeSender(sender) || String(sender || "unknown").slice(0, 40);

        if (!allowCheck) {
          return {
            matched: false,
            status: "rejected_sender",
            note: `فرستنده (${normSender}) در لیست شماره‌های مجاز بانک نیست.`,
            parsed,
          };
        }

        if (!parsed.isDeposit || !parsed.candidateAmountsToman.length) {
          return {
            matched: false,
            status: "ignored_not_deposit",
            note: parsed.reason || "پیامک واریز معتبر نبود.",
            parsed,
          };
        }

        // Look up matching unexpired pending_sms order (also allows 10-min grace window after expiry)
        const nowSec = Math.floor(Date.now() / 1000);
        const placeholders = parsed.candidateAmountsToman.map(() => "?").join(",");
        const matchOrder = await db
          .prepare(
            `SELECT * FROM payment_orders
             WHERE status = 'pending_sms'
               AND gateway = 'smart_c2c'
               AND payable_amount_toman IN (${placeholders})
               AND expires_at_ts > ?
             ORDER BY created_at DESC LIMIT 1`
          )
          .bind(...parsed.candidateAmountsToman, nowSec - 600)
          .first();

        if (!matchOrder) {
          return {
            matched: false,
            status: "unmatched_amount",
            note: `واریز ${parsed.candidateAmountsToman[0].toLocaleString("en-US")} تومان تشخیص داده شد اما سفارش در انتظار با این مبلغ دقیق پیدا نشد.`,
            parsed,
          };
        }

        if (isDryRun) {
          return {
            matched: true,
            dry_run: true,
            status: "dry_run_matched",
            order_code: matchOrder.order_code,
            student_name: matchOrder.student_name,
            payable_amount_toman: Number(matchOrder.payable_amount_toman),
            note: `تطابق موفق (شبیه‌سازی)! سفارش ${matchOrder.order_code} متعلق به ${matchOrder.student_name} آماده تایید خودکار است.`,
            parsed,
          };
        }

        const fulfilled = await fulfillPaidOrderMultiLicense(
          db,
          env,
          matchOrder,
          `SMS-AUTO:${normSender}:${Number(matchOrder.payable_amount_toman)}`,
          { generateAccessCodeFn: generateAccessCode, hashAccessCodeFn: hashAccessCode }
        );
        ctx.waitUntil(creditReferralOnPaidOrder(db, env, matchOrder));

        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: "sms_webhook",
            action: "order.smart_c2c_auto_verified",
            target: matchOrder.order_code,
            status: "success",
            ipHash,
            userAgent,
            meta: {
              sender: normSender,
              payable_toman: Number(matchOrder.payable_amount_toman),
              code: fulfilled.issued_code_plain,
            },
          })
        );

        return {
          matched: true,
          status: "matched_paid",
          order_code: matchOrder.order_code,
          student_name: matchOrder.student_name,
          issued_code_plain: fulfilled.issued_code_plain,
          payable_amount_toman: Number(matchOrder.payable_amount_toman),
          note: `پرداخت سفارش ${matchOrder.order_code} تایید شد و کد اشتراک خودکار صادر گردید.`,
          parsed,
        };
      };

      // PUBLIC WEBHOOK FOR OWNER'S PHONE (iOS Shortcuts / Android SMS Forwarder)
      if (pathname === "/api/payments/sms-webhook" && method === "POST") {
        const rl = await checkRateLimit(db, `smswh:${ipHash}`, 60, 60, 60);
        if (!rl.allowed) return reply({ detail: "تعداد درخواست بیش از حد مجاز است." }, 429);

        const payInfo = await getPaymentSettings(db, env);
        const expectedSecret = payInfo.secrets.smsWebhookSecret;
        if (!expectedSecret) {
          return reply({ detail: "کلید امنیتی وبهوک پیامک هنوز تنظیم نشده است." }, 503);
        }

        const authHeader = request.headers.get("Authorization") || "";
        const providedSecret =
          request.headers.get("X-Webhook-Secret") ||
          (authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "") ||
          url.searchParams.get("secret") ||
          "";

        const secretOk = await constantTimeSecretMatch(expectedSecret, providedSecret);
        if (!secretOk) {
          return reply({ detail: "کلید امنیتی وبهوک (Secret) نامعتبر است." }, 401);
        }

        // Accept JSON, Form-URL-Encoded, or plain text from any iOS Shortcut or Android Forwarder app!
        const ct = (request.headers.get("Content-Type") || "").toLowerCase();
        let sender = url.searchParams.get("sender") || url.searchParams.get("from") || "";
        let smsBody = "";

        if (ct.includes("application/json")) {
          const j = await readJsonWithLimit(request, 32768);
          // Support flat JSON & nested { data: [{ body, from }] } structures
          const firstData = Array.isArray(j.data) ? j.data[0] : j.data;
          smsBody = String(
            j.message ?? j.text ?? j.body ?? j.sms ?? j.msg ?? j.content ??
            firstData?.message ?? firstData?.body ?? firstData?.text ?? ""
          );
          sender = String(
            j.sender ?? j.from ?? j.number ?? j.phone ??
            firstData?.sender ?? firstData?.from ?? firstData?.number ?? sender
          );
        } else if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
          const fd = await request.formData();
          smsBody = String(fd.get("message") || fd.get("text") || fd.get("body") || fd.get("sms") || fd.get("msg") || "");
          sender = String(fd.get("sender") || fd.get("from") || fd.get("number") || sender);
        } else {
          smsBody = await request.text();
        }

        if (!smsBody.trim()) {
          return reply({ detail: "متن پیامک خالی ارسال شده است." }, 400);
        }

        const dedupHash = await computeSmsDedupHash(sender, smsBody);
        const dup = await db
          .prepare("SELECT matched_order_code, result_status FROM sms_webhook_logs WHERE dedup_hash = ?")
          .bind(dedupHash)
          .first();
        if (dup) {
          return withBookmark(
            reply({ ok: true, duplicate: true, status: dup.result_status, order_code: dup.matched_order_code })
          );
        }

        const outcome = await processIncomingBankSms(sender, smsBody, false);
        const extractedToman = Number(outcome.parsed?.candidateAmountsToman?.[0] || 0);

        await db
          .prepare(
            `INSERT OR IGNORE INTO sms_webhook_logs (
              id, dedup_hash, sender, raw_preview, parsed_deposit, extracted_toman,
              matched_order_code, result_status, result_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            crypto.randomUUID(),
            dedupHash,
            String(sender || "").slice(0, 60),
            String(smsBody || "").trim().slice(0, 260),
            outcome.parsed?.isDeposit ? 1 : 0,
            extractedToman,
            outcome.order_code || "",
            outcome.status,
            String(outcome.note || "").slice(0, 260)
          )
          .run();

        return withBookmark(
          reply({
            ok: true,
            matched: outcome.matched,
            status: outcome.status,
            order_code: outcome.order_code || null,
            extracted_toman: extractedToman,
            note: outcome.note,
          })
        );
      }

      // LIVE ORDER STATUS POLL (Student Checkout Modal polls every 5s)
      const orderStatusMatch = pathname.match(/^\/api\/payments\/orders\/([^/]+)\/status$/);
      if (orderStatusMatch && method === "GET") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "وارد حساب کاربری شوید." }, 401);
        const oCode = decodeURIComponent(orderStatusMatch[1]);
        const row = await db
          .prepare(
            `SELECT o.order_code, o.status, o.payable_amount_toman, o.amount_toman, COALESCE(o.quantity, 1) AS quantity,
                    o.expires_at_ts, o.issued_code_plain, o.gateway_ref_id, c.title AS course_title
             FROM payment_orders o
             LEFT JOIN courses c ON c.id = o.course_id
             WHERE o.order_code = ? AND o.user_id = ?`
          )
          .bind(oCode, user.id)
          .first();
        if (!row) return reply({ detail: "سفارش پیدا نشد." }, 404);

        const nowSec = Math.floor(Date.now() / 1000);
        const expired =
          row.status === "pending_sms" &&
          Number(row.expires_at_ts || 0) > 0 &&
          Number(row.expires_at_ts) < nowSec;

        return withBookmark(
          reply({
            order_code: row.order_code,
            course_title: row.course_title || "",
            quantity: Number(row.quantity || 1),
            status: expired ? "expired" : row.status,
            payable_amount_toman: Number(row.payable_amount_toman || row.amount_toman || 0),
            expires_at_ts: Number(row.expires_at_ts || 0),
            remaining_seconds: Math.max(0, Number(row.expires_at_ts || 0) - nowSec),
            issued_code_plain: row.status === "paid" ? row.issued_code_plain : "",
            gateway_ref_id: row.gateway_ref_id || "",
          })
        );
      }

      // FALLBACK: Student submits manual receipt/tracking note if bank SMS was delayed
      const fallbackOrderMatch = pathname.match(/^\/api\/payments\/orders\/([^/]+)\/manual-receipt$/);
      if (fallbackOrderMatch && method === "POST") {
        const user = await verifyUserSession(request, env, db);
        if (!user) return reply({ detail: "وارد حساب کاربری شوید." }, 401);
        const oCode = decodeURIComponent(fallbackOrderMatch[1]);
        const body = await readJsonWithLimit(request, 8192);
        const receiptNote = String(body.receipt_note || "").trim().slice(0, 300);
        const receiptUrl = body.receipt_url ? assertSafeHttpUrl(body.receipt_url, true) || "" : "";
        if (receiptNote.length < 4 && !receiptUrl) {
          return reply({ detail: "کد پیگیری یا تصویر فیش را وارد کنید." }, 400);
        }
        const row = await db
          .prepare("SELECT id, status FROM payment_orders WHERE order_code = ? AND user_id = ?")
          .bind(oCode, user.id)
          .first();
        if (!row) return reply({ detail: "سفارش یافت نشد." }, 404);
        if (row.status === "paid") return reply({ detail: "این سفارش قبلاً تایید شده است!" }, 400);

        await db
          .prepare("UPDATE payment_orders SET status = 'pending_review', receipt_note = ?, receipt_url = ? WHERE id = ?")
          .bind(receiptNote, receiptUrl, row.id)
          .run();

        return withBookmark(
          reply({
            updated: true,
            status: "pending_review",
            message: "کد پیگیری شما برای بررسی مدرس ثبت شد.",
          })
        );
      }

      // ADMIN: Get Smart C2C SMS Webhook Logs
      if (pathname === "/api/admin/sms-logs" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const { results } = await db
          .prepare("SELECT * FROM sms_webhook_logs ORDER BY created_at DESC LIMIT 30")
          .all();
        return withBookmark(reply({ logs: results || [] }));
      }

      // ADMIN: Test / Simulate any Iranian bank SMS right inside Admin Panel!
      if (pathname === "/api/admin/sms-simulate" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const body = await readJsonWithLimit(request, 16384);
        const sender = String(body.sender || "700717").trim();
        const text = String(body.text || "").trim();
        const commitMatch = Boolean(body.commit_match);
        if (!text) return reply({ detail: "متن پیامک نمونه را وارد کنید." }, 400);
        const outcome = await processIncomingBankSms(sender, text, !commitMatch);
        return withBookmark(reply({ simulation: outcome }));
      }

      // ADMIN: Auto-generate a fresh cryptographically strong Webhook Secret
      if (pathname === "/api/admin/sms-rotate-secret" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const payInfo = await getPaymentSettings(db, env);
        const newSecret = generateWebhookSecret();
        const updatedSettings = { ...payInfo.settings, smart_c2c_secret: newSecret };
        await db
          .prepare(
            `INSERT INTO site_settings (key, value_json, updated_at)
             VALUES ('payment_settings', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          )
          .bind(JSON.stringify(updatedSettings))
          .run();
        ctx.waitUntil(purgeEdgeCache(url.origin, ["/api/bootstrap"]));
        return withBookmark(reply({ smart_c2c_secret: newSecret }));
      }

      // ==================== ADMIN: COURSES, ORDERS, STUDENTS & PAYMENT SETTINGS ====================
      if (pathname === "/api/admin/courses" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const { results } = await db
          .prepare(
            `SELECT c.*, (SELECT COUNT(*) FROM student_enrollments e WHERE e.course_id = c.id AND e.status = 'active') AS enrolled_count
             FROM courses c ORDER BY c.created_at DESC LIMIT 200`
          )
          .all();
        return withBookmark(
          reply({
            courses: (results || []).map((r) => ({
              ...mapCourseRow(r),
              enrolled_count: Number(r.enrolled_count || 0),
            })),
          })
        );
      }

      if (pathname === "/api/admin/courses" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);

        const body = await readJsonWithLimit(request, 65536);
        const title = String(body.title || "").trim().slice(0, 200);
        const topic = String(body.topic || "ریاضی کنکور").trim().slice(0, 80);
        const description = String(body.description || "").trim().slice(0, 2500);
        const syllabus = Array.isArray(body.syllabus)
          ? body.syllabus.map((s) => String(s).trim()).filter(Boolean).slice(0, 40)
          : String(body.syllabus || "")
              .split(/\n+/)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 40);
        const isPaid = body.is_paid ? 1 : 0;
        const priceToman = isPaid ? Math.max(0, Math.floor(Number(body.price_toman || 0))) : 0;
        const discountToman = isPaid ? Math.max(0, Math.floor(Number(body.discount_price_toman || 0))) : 0;
        const validDays = Math.max(1, Math.min(1825, Number(body.valid_days || 180)));
        const maxDevices = Math.max(1, Math.min(10, Number(body.max_devices || 2)));
        const accessScope = String(body.access_scope || topic || "*").trim().slice(0, 200) || "*";
        const coverTheme = ["blue", "emerald", "indigo", "amber", "slate"].includes(body.cover_theme)
          ? body.cover_theme
          : "blue";
        const featured = body.featured === false ? 0 : 1;
        const status = body.status === "draft" ? "draft" : "published";

        if (title.length < 2) return reply({ detail: "عنوان دوره باید حداقل ۲ حرف باشد." }, 400);
        const id = crypto.randomUUID();
        await db
          .prepare(
            `INSERT INTO courses (
              id, title, topic, description, syllabus_json, is_paid, price_toman, discount_price_toman,
              valid_days, max_devices, access_scope, cover_theme, featured, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            id,
            title,
            topic,
            description,
            JSON.stringify(syllabus),
            isPaid,
            priceToman,
            discountToman,
            validDays,
            maxDevices,
            accessScope,
            coverTheme,
            featured,
            status
          )
          .run();

        ctx.waitUntil(purgeEdgeCache(url.origin, ["/api/bootstrap"]));
        return withBookmark(reply({ created: true, id }, 201));
      }

      const adminCourseMatch = pathname.match(/^\/api\/admin\/courses\/([^/]+)$/);
      if (adminCourseMatch && (method === "PUT" || method === "DELETE")) {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const cid = decodeURIComponent(adminCourseMatch[1]);

        if (method === "DELETE") {
          await db.prepare("DELETE FROM courses WHERE id = ?").bind(cid).run();
          ctx.waitUntil(purgeEdgeCache(url.origin, ["/api/bootstrap"]));
          return withBookmark(reply({ deleted: cid }));
        }

        const existing = await db.prepare("SELECT * FROM courses WHERE id = ?").bind(cid).first();
        if (!existing) return reply({ detail: "دوره یافت نشد." }, 404);
        const body = await readJsonWithLimit(request, 65536);

        const isPaid = body.is_paid !== undefined ? (body.is_paid ? 1 : 0) : Number(existing.is_paid);
        const priceToman =
          isPaid === 0
            ? 0
            : body.price_toman !== undefined
            ? Math.max(0, Math.floor(Number(body.price_toman)))
            : Number(existing.price_toman);
        const discountToman =
          isPaid === 0
            ? 0
            : body.discount_price_toman !== undefined
            ? Math.max(0, Math.floor(Number(body.discount_price_toman)))
            : Number(existing.discount_price_toman);
        const status = body.status === "draft" || body.status === "published" ? body.status : existing.status;

        await db
          .prepare(
            `UPDATE courses SET
               title = ?, topic = ?, description = ?, is_paid = ?, price_toman = ?,
               discount_price_toman = ?, access_scope = ?, status = ?
             WHERE id = ?`
          )
          .bind(
            body.title !== undefined ? String(body.title).trim().slice(0, 200) : existing.title,
            body.topic !== undefined ? String(body.topic).trim().slice(0, 80) : existing.topic,
            body.description !== undefined ? String(body.description).trim().slice(0, 2500) : existing.description,
            isPaid,
            priceToman,
            discountToman,
            body.access_scope !== undefined ? String(body.access_scope).trim().slice(0, 200) : existing.access_scope,
            status,
            cid
          )
          .run();

        ctx.waitUntil(purgeEdgeCache(url.origin, ["/api/bootstrap"]));
        return withBookmark(reply({ updated: cid }));
      }

      // Admin Orders & Payment Approval
      if (pathname === "/api/admin/orders" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const { results } = await db
          .prepare(
            `SELECT o.*, c.title AS course_title
             FROM payment_orders o
             LEFT JOIN courses c ON c.id = o.course_id
             ORDER BY o.created_at DESC LIMIT 200`
          )
          .all();
        return withBookmark(reply({ orders: results || [] }));
      }

      const approveOrderMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/(approve|reject)$/);
      if (approveOrderMatch && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const oid = decodeURIComponent(approveOrderMatch[1]);
        const action = approveOrderMatch[2];
        const row = await db.prepare("SELECT * FROM payment_orders WHERE id = ?").bind(oid).first();
        if (!row) return reply({ detail: "سفارش پیدا نشد." }, 404);

        if (action === "reject") {
          await db.prepare("UPDATE payment_orders SET status = 'rejected' WHERE id = ? AND status != 'paid'").bind(oid).run();
          return withBookmark(reply({ rejected: oid }));
        }

        const fulfilled = await fulfillPaidOrderMultiLicense(
          db,
          env,
          row,
          row.receipt_note || "MANUAL-APPROVED",
          { generateAccessCodeFn: generateAccessCode, hashAccessCodeFn: hashAccessCode }
        );
        ctx.waitUntil(creditReferralOnPaidOrder(db, env, row));
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "order.approve_manual",
            target: row.order_code,
            status: "success",
            ipHash,
            userAgent,
            meta: { student_phone: row.student_phone, code: fulfilled.issued_code_plain },
          })
        );
        return withBookmark(reply({ approved: true, ...fulfilled }));
      }

      // Admin Students List & Manual Course Grant
      if (pathname === "/api/admin/students" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const { results } = await db
          .prepare(
            `SELECT u.id, u.full_name, u.phone, u.grade, u.status, u.created_at, u.last_login_at,
                    (SELECT COUNT(*) FROM student_enrollments e WHERE e.user_id = u.id AND e.status = 'active') AS courses_count
             FROM student_accounts u
             ORDER BY u.created_at DESC LIMIT 250`
          )
          .all();
        return withBookmark(reply({ students: results || [] }));
      }

      if (pathname === "/api/admin/students/grant-course" && method === "POST") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const body = await readJsonWithLimit(request, 8192);
        const phone = normalizeIranPhone(body.phone || "");
        const userId = String(body.user_id || "").trim();
        const courseId = String(body.course_id || "").trim();

        const user = userId
          ? await db.prepare("SELECT * FROM student_accounts WHERE id = ?").bind(userId).first()
          : await db.prepare("SELECT * FROM student_accounts WHERE phone = ?").bind(phone).first();
        if (!user) return reply({ detail: "دانش‌آموز با این مشخصات ثبت‌نام نکرده است." }, 404);

        const course = await db.prepare("SELECT * FROM courses WHERE id = ?").bind(courseId).first();
        if (!course) return reply({ detail: "دوره مورد نظر یافت نشد." }, 404);

        const grant = await grantCourseMultiLicense(db, env, {
          user,
          course,
          orderId: null,
          quantity: Math.max(1, Math.min(10, Math.floor(Number(body.quantity || 1)))),
          forceNew: true,
          generateAccessCodeFn: generateAccessCode,
          hashAccessCodeFn: hashAccessCode,
        });
        return withBookmark(
          reply({
            granted: true,
            student_name: user.full_name,
            course_title: course.title,
            access_code: grant.access_code_plain,
          })
        );
      }

      // Admin Payment Gateway Settings (stored in D1 + reads Secrets status)
      if (pathname === "/api/admin/payment-settings" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const payInfo = await getPaymentSettings(db, env);
        return withBookmark(
          reply({
            settings: payInfo.settings,
            secrets_status: {
              zarinpal_merchant_set: payInfo.secrets.hasZarinpalSecret,
              zibal_merchant_set: payInfo.secrets.hasZibalSecret,
              payping_token_set: payInfo.secrets.hasPaypingSecret,
              proxy_set: payInfo.secrets.hasProxy,
              sms_secret_from_env: payInfo.secrets.smsSecretFromEnv,
              sms_webhook_url: `${url.origin}/api/payments/sms-webhook`,
              sms_webhook_secret_active: payInfo.secrets.smsSecretFromEnv
                ? "(تنظیم‌شده در Cloudflare Secrets)"
                : payInfo.settings.smart_c2c_secret || "",
            },
            active_gateways: payInfo.publicConfig.gateways,
          })
        );
      }

      if (pathname === "/api/admin/payment-settings" && method === "PUT") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const body = await readJsonWithLimit(request, 16384);
        const existingPay = await getPaymentSettings(db, env);
        let smartSecret = String(body.smart_c2c_secret ?? existingPay.settings.smart_c2c_secret ?? "").trim().slice(0, 120);
        if (Boolean(body.smart_c2c_enabled) && smartSecret.length < 12 && !existingPay.secrets.smsSecretFromEnv) {
          smartSecret = generateWebhookSecret();
        }
        const clean = {
          zarinpal_enabled: Boolean(body.zarinpal_enabled),
          zarinpal_sandbox: Boolean(body.zarinpal_sandbox),
          zibal_enabled: Boolean(body.zibal_enabled),
          zibal_sandbox: Boolean(body.zibal_sandbox),
          payping_enabled: Boolean(body.payping_enabled),
          card_to_card_enabled: Boolean(body.card_to_card_enabled),
          card_number: String(body.card_number || "").trim().slice(0, 40),
          card_holder: String(body.card_holder || "").trim().slice(0, 80),
          card_bank: String(body.card_bank || "").trim().slice(0, 60),
          card_instructions: String(body.card_instructions || "").trim().slice(0, 500),
          smart_c2c_enabled: Boolean(body.smart_c2c_enabled),
          smart_c2c_secret: smartSecret,
          smart_c2c_allowed_senders: String(body.smart_c2c_allowed_senders || "").trim().slice(0, 400),
          smart_c2c_expiry_minutes: Math.max(10, Math.min(120, Number(body.smart_c2c_expiry_minutes || 30))),
        };
        await db
          .prepare(
            `INSERT INTO site_settings (key, value_json, updated_at)
             VALUES ('payment_settings', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
          )
          .bind(JSON.stringify(clean))
          .run();
        ctx.waitUntil(purgeEdgeCache(url.origin, ["/api/bootstrap"]));
        const updated = await getPaymentSettings(db, env);
        return withBookmark(reply({ saved: true, active_gateways: updated.publicConfig.gateways }));
      }

      // ==================== FULL JSON BACKUP (OWNER ONLY) ====================
      if (pathname === "/api/admin/backup" && method === "GET") {
        const owner = await verifyOwnerRequest(request, env, db);
        if (!owner) return reply({ detail: "فقط مالک سایت مجاز است." }, 401);
        const [ex, ls, sb, mf] = await db.batch([
          db.prepare("SELECT * FROM exams ORDER BY created_at DESC"),
          db.prepare("SELECT * FROM lessons ORDER BY created_at DESC"),
          db.prepare("SELECT * FROM submissions ORDER BY created_at DESC"),
          db.prepare("SELECT * FROM media_files ORDER BY created_at DESC"),
        ]);
        ctx.waitUntil(
          recordAudit(db, {
            requestId,
            actor: owner.sub,
            action: "admin.backup_export",
            status: "success",
            ipHash,
            userAgent,
          })
        );
        return withBookmark(
          reply({
            exported_at: new Date().toISOString(),
            engine: "mathlab-enterprise-v10.0-signature-suite",
            exams: (ex.results || []).map((r) => mapExamRow(r, false)),
            lessons: (ls.results || []).map(mapLessonRow),
            submissions: (sb.results || []).map(mapSubmissionRow),
            media_files: mf.results || [],
          })
        );
      }

      if (pathname.startsWith("/api/")) {
        return reply({ detail: "مسیر API مورد نظر پیدا نشد." }, 404);
      }

      if (env.ASSETS) {
        const assetRes = await env.ASSETS.fetch(request);
        const ct = (assetRes.headers.get("Content-Type") || "").toLowerCase();
        if (ct.includes("text/html") && typeof HTMLRewriter === "function") {
          return new HTMLRewriter()
            .on("body", {
              element(el) {
                el.append('<script src="/otp_ui.js" defer></script>', { html: true });
              },
            })
            .transform(assetRes);
        }
        return assetRes;
      }
      return new Response("Not Found", { status: 404, headers: API_SECURITY_HEADERS });
    } catch (err) {
      const status = Number(err?.status || 0);
      const msg = String(err?.message || err || "Internal Error");
      if (status >= 400 && status < 500) {
        return reply({ detail: msg }, status);
      }
      const isOverload = /overload|busy|locked|timeout|too many/i.test(msg);
      return reply(
        {
          detail: isOverload
            ? "ترافیک لحظه‌ای بالاست؛ اپلیکیشن به‌صورت خودکار تا لحظاتی دیگر دوباره ارسال می‌کند."
            : "خطای داخلی سرور رخ داد.",
          retryable: isOverload,
          request_id: requestId,
        },
        isOverload ? 503 : 500,
        isOverload ? { "Retry-After": "2" } : {}
      );
    }
  },

  // Cloudflare Cron Trigger: Weekly Telegram Analytics Report (e.g. 0 17 * * 4 -> Thu 20:30 Iran)
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runWeeklyTelegramReports(env));
  },
};
