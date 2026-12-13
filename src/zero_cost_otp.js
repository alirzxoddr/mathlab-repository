/**
 * ============================================================================
 * MATHLAB v8.5 — Zero-Cost Smart Waterfall OTP & Multi-Purchase Engine
 * ============================================================================
 * Tailored specifically for MATHLAB Enterprise Edge worker.js (TEXT UUID schema,
 * D1 Sessions API, PBKDF2-SHA256 hashUserPassword, 3-arg verifyUserSession).
 *
 * Waterfall Delivery Order (Zero-Cost First):
 *   1. Bale Safir API v3 (https://safir.bale.ai/api/v3/send_message) — No VPN in Iran
 *   2. Telegram Direct Push (for students who previously shared contact once)
 *   3. Free Transactional Email: Brevo (300/day) or Resend (3,000/month, 100/day)
 *   4. Telegram Self-Service Deep Link (https://t.me/<BOT>?start=rst_<CODE> + request_contact)
 *   5. Admin Telegram Inline-Button Fallback (pwd:ok / pwd:no)
 */

const OTP_TTL_MS = 10 * 60 * 1000;          // 10 minutes OTP validity
const REQUEST_TTL_MS = 15 * 60 * 1000;      // 15 minutes pending deep-link validity
const COOLDOWN_MS = 2 * 60 * 1000;          // 2 minutes cooldown per phone
const MAX_OTP_PER_PHONE_DAY = 5;            // Max 5 requests per phone per 24h
const MAX_OTP_PER_IP_HOUR = 12;             // Max 12 requests per IP per 1h
const MAX_VERIFY_ATTEMPTS = 5;              // Max 5 wrong guesses per OTP
const HTTP_TIMEOUT_MS = 8500;

let _v85SchemaReady = false;

// ============================================================================
// 1. Utilities & Web Crypto Primitives
// ============================================================================

export function normalizeOtpPhone(raw) {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  const digits = String(raw || '')
    .replace(/[۰-۹]/g, (d) => String(fa.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ar.indexOf(d)))
    .replace(/\D/g, '');

  if (digits.startsWith('0098') && digits.length === 14) return '0' + digits.slice(4);
  if (digits.startsWith('98') && digits.length === 12) return '0' + digits.slice(2);
  if (digits.length === 10 && digits.startsWith('9')) return '0' + digits;
  return digits;
}

function isValidIranMobile(phone) {
  return /^09\d{9}$/.test(phone);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function generateSecure6DigitOtp() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

function generateRequestCode() {
  // Telegram deep-link safe chars: A-Z, a-z, 0-9, _, -
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  return 'R' + Array.from(buf).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Constant-time comparison following Cloudflare Workers timingSafeEqual guidance
async function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(String(a || ''))),
    crypto.subtle.digest('SHA-256', enc.encode(String(b || ''))),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(bytesA, bytesB);
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) diff |= bytesA[i] ^ bytesB[i];
  return diff === 0;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = HTTP_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function getPrimaryTelegramBotToken(env) {
  const multi = String(env.TG_BOT_TOKENS || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  if (multi.length > 0) return multi[0];
  return String(env.TG_BOT_TOKEN || '').trim();
}

function getAdminChatIds(env) {
  const raw = String(env.TG_ADMIN_CHAT_ID || env.TG_ADMIN_CHAT_IDS || '').trim();
  return raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function errRes(message, status = 400) {
  return { status, body: { error: message, detail: message } };
}

function okRes(body, status = 200) {
  return { status, body };
}

// ============================================================================
// 2. D1 Atomic Schema Upgrade (Matches worker.js TEXT UUIDs + created_at)
// ============================================================================

export async function ensureV85Schema(db) {
  if (_v85SchemaReady || !db) return;

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS password_reset_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_code TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        phone TEXT NOT NULL,
        code_hash TEXT,
        delivery_channel TEXT NOT NULL DEFAULT 'pending',
        status TEXT NOT NULL DEFAULT 'pending_verify',
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        request_ip_hash TEXT,
        created_at INTEGER NOT NULL,
        approved_at INTEGER,
        used_at INTEGER
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_pwd_reset_phone_status ON password_reset_requests(phone, status, created_at)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS student_recovery_contacts (
        user_id TEXT PRIMARY KEY,
        phone TEXT NOT NULL,
        telegram_chat_id TEXT,
        telegram_user_id TEXT,
        recovery_email TEXT,
        updated_at INTEGER NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_recovery_phone ON student_recovery_contacts(phone)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS otp_delivery_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_code TEXT NOT NULL,
        phone TEXT NOT NULL,
        channel TEXT NOT NULL,
        status TEXT NOT NULL,
        provider_msg_id TEXT,
        error_detail TEXT,
        ip_hash TEXT,
        latency_ms INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_otp_log_phone_time ON otp_delivery_log(phone, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_otp_log_ip_time ON otp_delivery_log(ip_hash, created_at)`),
  ]);

  // Atomically rebuild student_enrollments ONLY if UNIQUE(user_id, course_id) is still present.
  // Preserves EVERY exact column from worker.js (TEXT UUIDs + created_at).
  const meta = await db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'student_enrollments'`)
    .first();

  if (meta?.sql && /UNIQUE\s*\(\s*user_id\s*,\s*course_id\s*\)/i.test(meta.sql)) {
    await db.batch([
      db.prepare(`PRAGMA defer_foreign_keys = ON`),
      db.prepare(`
        CREATE TABLE student_enrollments_v85 (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          course_id TEXT NOT NULL,
          order_id TEXT,
          access_code_id TEXT,
          access_code_plain TEXT NOT NULL DEFAULT '',
          expires_at INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )
      `),
      db.prepare(`
        INSERT INTO student_enrollments_v85 (
          id, user_id, course_id, order_id, access_code_id, access_code_plain, expires_at, status, created_at
        )
        SELECT
          id, user_id, course_id, order_id, access_code_id, access_code_plain, expires_at, status, created_at
        FROM student_enrollments
      `),
      db.prepare(`DROP TABLE student_enrollments`),
      db.prepare(`ALTER TABLE student_enrollments_v85 RENAME TO student_enrollments`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_enroll_user ON student_enrollments (user_id, status)`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_enrollments_user_course ON student_enrollments (user_id, course_id)`),
      db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_order_unique ON student_enrollments (order_id) WHERE order_id IS NOT NULL`),
      db.prepare(`PRAGMA defer_foreign_keys = OFF`),
    ]);
  }

  _v85SchemaReady = true;
}

// ============================================================================
// 3. Multi-Purchase Course Helpers (For payments.js)
// ============================================================================

export async function insertMultiCourseEnrollment(db, {
  id = crypto.randomUUID(),
  userId,
  courseId,
  orderId = null,
  accessCodeId = null,
  accessCodePlain = '',
  expiresAt,
}) {
  if (orderId) {
    const existingForOrder = await db
      .prepare(`SELECT id, access_code_id, access_code_plain, expires_at FROM student_enrollments WHERE order_id = ? LIMIT 1`)
      .bind(orderId)
      .first();
    if (existingForOrder) return existingForOrder;
  }

  await db.prepare(`
    INSERT INTO student_enrollments (
      id, user_id, course_id, order_id, access_code_id, access_code_plain, expires_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
  `).bind(id, userId, courseId, orderId, accessCodeId, accessCodePlain, expiresAt).run();

  return {
    id,
    access_code_id: accessCodeId,
    access_code_plain: accessCodePlain,
    expires_at: expiresAt,
  };
}

// ============================================================================
// 4. Zero-Cost Channel Drivers
// ============================================================================

async function sendViaBaleSafir(env, { phone09, otpCode, requestCode }) {
  const apiKey = String(env.BALE_SAFIR_KEY || '').trim();
  const botId = Number(env.BALE_BOT_ID || 0);
  if (!apiKey || !botId) {
    return { ok: false, channel: 'bale_safir', error: 'NOT_CONFIGURED', latencyMs: 0 };
  }

  const started = Date.now();
  try {
    const res = await fetchWithTimeout('https://safir.bale.ai/api/v3/send_message', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-access-key': apiKey,
      },
      body: JSON.stringify({
        request_id: requestCode,
        bot_id: botId,
        phone_number: '98' + phone09.slice(1),
        message_data: {
          otp_message: { otp: String(otpCode) },
        },
      }),
    });

    const latencyMs = Date.now() - started;
    const data = await res.json().catch(() => ({}));
    if (res.ok && !data.error_data && data.message_id) {
      return { ok: true, channel: 'bale_safir', providerMsgId: String(data.message_id), latencyMs };
    }
    return {
      ok: false,
      channel: 'bale_safir',
      error: JSON.stringify(data.error_data || data || { http: res.status }).slice(0, 200),
      latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      channel: 'bale_safir',
      error: err?.name === 'AbortError' ? 'TIMEOUT' : String(err?.message || err).slice(0, 180),
      latencyMs: Date.now() - started,
    };
  }
}

async function sendTelegramApi(botToken, method, payload) {
  const started = Date.now();
  try {
    const res = await fetchWithTimeout(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data.ok),
      data,
      latencyMs: Date.now() - started,
      error: data.description || (res.ok ? null : `HTTP_${res.status}`),
    };
  } catch (err) {
    return {
      ok: false,
      data: null,
      latencyMs: Date.now() - started,
      error: err?.name === 'AbortError' ? 'TIMEOUT' : String(err?.message || err).slice(0, 180),
    };
  }
}

async function sendViaLinkedTelegram(env, { chatId, otpCode, fullName }) {
  const botToken = getPrimaryTelegramBotToken(env);
  if (!botToken || !chatId) {
    return { ok: false, channel: 'telegram_direct', error: 'NOT_LINKED', latencyMs: 0 };
  }

  const text = [
    `🔐 <b>کد بازیابی رمز عبور آکادمی مثلب</b>`,
    ``,
    `سلام ${escapeHtml(fullName || 'دانش‌آموز عزیز')}،`,
    `کد ۶ رقمی شما (اعتبار ۱۰ دقیقه):`,
    ``,
    `👉 <code>${otpCode}</code>`,
    ``,
    `روی کد بالا بزنید تا کپی شود. اگر این درخواست از طرف شما نبوده، نادیده بگیرید.`,
  ].join('\n');

  const r = await sendTelegramApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
  });

  return {
    ok: r.ok,
    channel: 'telegram_direct',
    providerMsgId: r.data?.result?.message_id ? String(r.data.result.message_id) : null,
    error: r.error,
    latencyMs: r.latencyMs,
  };
}

async function sendViaBrevoEmail(env, { toEmail, fullName, otpCode, host }) {
  const apiKey = String(env.BREVO_API_KEY || '').trim();
  const senderEmail = String(env.EMAIL_FROM || `noreply@${host}`).trim();
  if (!apiKey || !isValidEmail(toEmail)) {
    return { ok: false, channel: 'email_brevo', error: 'NOT_CONFIGURED', latencyMs: 0 };
  }

  const htmlContent = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:14px;background:#ffffff;color:#111827;">
      <h2 style="margin:0 0 12px;color:#2563eb;">آکادمی ریاضی مثلب</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.8;">سلام ${escapeHtml(fullName || 'دانش‌آموز عزیز')}، کد بازیابی رمز عبور شما در سایت <b>${escapeHtml(host)}</b>:</p>
      <div style="text-align:center;font-size:30px;font-weight:bold;letter-spacing:8px;padding:14px;background:#eff6ff;color:#1d4ed8;border-radius:10px;direction:ltr;">${otpCode}</div>
      <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">اعتبار این کد ۱۰ دقیقه و یک‌بارمصرف است.</p>
    </div>
  `;

  const started = Date.now();
  try {
    const res = await fetchWithTimeout('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'آکادمی مثلب', email: senderEmail },
        to: [{ email: toEmail, name: fullName || 'Student' }],
        subject: `کد بازیابی رمز عبور مثلب: ${otpCode}`,
        htmlContent,
      }),
    });
    const latencyMs = Date.now() - started;
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { ok: true, channel: 'email_brevo', providerMsgId: String(data.messageId || ''), latencyMs };
    }
    return { ok: false, channel: 'email_brevo', error: JSON.stringify(data).slice(0, 180), latencyMs };
  } catch (err) {
    return {
      ok: false,
      channel: 'email_brevo',
      error: err?.name === 'AbortError' ? 'TIMEOUT' : String(err?.message || err).slice(0, 180),
      latencyMs: Date.now() - started,
    };
  }
}

async function sendViaResendEmail(env, { toEmail, fullName, otpCode, host }) {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  const senderEmail = String(env.EMAIL_FROM || `noreply@${host}`).trim();
  if (!apiKey || !isValidEmail(toEmail)) {
    return { ok: false, channel: 'email_resend', error: 'NOT_CONFIGURED', latencyMs: 0 };
  }

  const html = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:14px;background:#ffffff;color:#111827;">
      <h2 style="margin:0 0 12px;color:#2563eb;">آکادمی ریاضی مثلب</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.8;">سلام ${escapeHtml(fullName || 'دانش‌آموز عزیز')}، کد بازیابی رمز عبور شما:</p>
      <div style="text-align:center;font-size:30px;font-weight:bold;letter-spacing:8px;padding:14px;background:#eff6ff;color:#1d4ed8;border-radius:10px;direction:ltr;">${otpCode}</div>
      <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">اعتبار کد: ۱۰ دقیقه.</p>
    </div>
  `;

  const started = Date.now();
  try {
    const res = await fetchWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'mathlab-worker/8.5',
      },
      body: JSON.stringify({
        from: `Mathlab Academy <${senderEmail}>`,
        to: [toEmail],
        subject: `کد بازیابی رمز عبور مثلب: ${otpCode}`,
        html,
      }),
    });
    const latencyMs = Date.now() - started;
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.id) {
      return { ok: true, channel: 'email_resend', providerMsgId: String(data.id), latencyMs };
    }
    return { ok: false, channel: 'email_resend', error: JSON.stringify(data).slice(0, 180), latencyMs };
  } catch (err) {
    return {
      ok: false,
      channel: 'email_resend',
      error: err?.name === 'AbortError' ? 'TIMEOUT' : String(err?.message || err).slice(0, 180),
      latencyMs: Date.now() - started,
    };
  }
}

async function notifyAdminTelegramFallback(env, { requestCode, fullName, phone, grade }) {
  const botToken = getPrimaryTelegramBotToken(env);
  const adminIds = getAdminChatIds(env);
  if (!botToken || adminIds.length === 0) {
    return { ok: false, channel: 'telegram_admin_fallback', error: 'ADMIN_CHAT_MISSING', latencyMs: 0 };
  }

  const text = [
    `🔐 <b>درخواست بازیابی رمز عبور (نیاز به تایید پشتیبانی)</b>`,
    `👤 نام: <b>${escapeHtml(fullName)}</b>`,
    `📱 شماره: <code>${escapeHtml(phone)}</code>`,
    `🎓 پایه: ${escapeHtml(grade || 'نامشخص')}`,
    `🆔 کد درخواست: <code>${requestCode}</code>`,
    ``,
    `کانال‌های خودکار برای این کاربر در دسترس نبود؛ با دکمه زیر کد ۶ رقمی صادر کنید:`,
  ].join('\n');

  const reply_markup = {
    inline_keyboard: [[
      { text: '✅ تایید و صدور کد ۶ رقمی', callback_data: `pwd:ok:${requestCode}` },
      { text: '❌ رد درخواست', callback_data: `pwd:no:${requestCode}` },
    ]],
  };

  let sentAny = false;
  let lastLatency = 0;
  for (const chatId of adminIds) {
    const r = await sendTelegramApi(botToken, 'sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup,
    });
    lastLatency = r.latencyMs;
    if (r.ok) sentAny = true;
  }

  return {
    ok: sentAny,
    channel: 'telegram_admin_fallback',
    error: sentAny ? null : 'ADMIN_SEND_FAILED',
    latencyMs: lastLatency,
  };
}

async function logOtpEvent(db, { requestCode, phone, channel, status, providerMsgId, errorDetail, ipHash, latencyMs }) {
  await db.prepare(`
    INSERT INTO otp_delivery_log (
      request_code, phone, channel, status, provider_msg_id, error_detail, ip_hash, latency_ms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    requestCode,
    phone,
    channel,
    status,
    providerMsgId || null,
    errorDetail || null,
    ipHash || null,
    latencyMs || 0,
    Date.now()
  ).run();
}

// ============================================================================
// 5. Rate Limiting
// ============================================================================

async function checkRateLimits(db, phone09, ipHash, now) {
  const [recentPhone, dailyPhone, hourlyIp] = await db.batch([
    db.prepare(`SELECT created_at FROM password_reset_requests WHERE phone = ? AND created_at > ? ORDER BY id DESC LIMIT 1`)
      .bind(phone09, now - COOLDOWN_MS),
    db.prepare(`SELECT COUNT(*) AS cnt FROM password_reset_requests WHERE phone = ? AND created_at > ?`)
      .bind(phone09, now - 24 * 60 * 60 * 1000),
    db.prepare(`SELECT COUNT(*) AS cnt FROM password_reset_requests WHERE request_ip_hash = ? AND created_at > ?`)
      .bind(ipHash, now - 60 * 60 * 1000),
  ]);

  const lastTs = recentPhone.results?.[0]?.created_at;
  if (lastTs) {
    const waitSec = Math.max(1, Math.ceil((COOLDOWN_MS - (now - Number(lastTs))) / 1000));
    return { allowed: false, status: 429, error: `درخواست شما ثبت شده است؛ لطفاً ${waitSec} ثانیه صبر کنید.` };
  }
  if (Number(dailyPhone.results?.[0]?.cnt || 0) >= MAX_OTP_PER_PHONE_DAY) {
    return { allowed: false, status: 429, error: 'سقف درخواست بازیابی رمز در ۲۴ ساعت گذشته پر شده است.' };
  }
  if (Number(hourlyIp.results?.[0]?.cnt || 0) >= MAX_OTP_PER_IP_HOUR) {
    return { allowed: false, status: 429, error: 'تعداد درخواست‌های شما بیش از حد مجاز است. ساعتی دیگر تلاش کنید.' };
  }
  return { allowed: true };
}

// ============================================================================
// 6. API Handlers (Return { status, body } so worker.js reply() adds full OWASP headers)
// ============================================================================

export async function handleForgotPasswordRequest(request, env, db) {
  const activeDb = db || env.DB;
  const body = await request.json().catch(() => ({}));
  const phone = normalizeOtpPhone(body.phone);
  const prefer = String(body.prefer_channel || 'auto').toLowerCase();

  if (!isValidIranMobile(phone)) {
    return errRes('لطفاً شماره موبایل معتبر وارد کنید (مثلاً 09123456789).', 400);
  }

  const now = Date.now();
  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  const pepper = String(env.JWT_SECRET || env.ADMIN_SECRET || 'mathlab-v85-pepper');
  const ipHash = await sha256Hex(`${pepper}:ip:${clientIp}`);

  const rateCheck = await checkRateLimits(activeDb, phone, ipHash, now);
  if (!rateCheck.allowed) {
    return errRes(rateCheck.error, rateCheck.status);
  }

  const botUsername = String(env.TG_BOT_USERNAME || '').replace(/^@/, '').trim();
  const requestCode = generateRequestCode();
  const fakeDeepLink = botUsername ? `https://t.me/${botUsername}?start=rst_${requestCode}` : null;

  const user = await activeDb.prepare(
    `SELECT id, full_name, phone, grade, status FROM student_accounts WHERE phone = ? LIMIT 1`
  ).bind(phone).first();

  // Generic anti-enumeration response
  if (!user || user.status !== 'active') {
    return okRes({
      ok: true,
      channel: fakeDeepLink ? 'telegram_self_service' : 'auto',
      telegram_link: fakeDeepLink,
      message: fakeDeepLink
        ? 'در صورت ثبت حساب با این شماره، کد تایید ارسال شد؛ یا می‌توانید با دکمه زیر کد ۶ رقمی را آنی از ربات تلگرام بگیرید.'
        : 'در صورت ثبت حساب با این شماره، کد بازیابی برای شما ارسال شد.',
    });
  }

  await activeDb.prepare(
    `UPDATE password_reset_requests SET status = 'expired' WHERE user_id = ? AND status IN ('pending_verify', 'approved')`
  ).bind(user.id).run();

  const insertRes = await activeDb.prepare(`
    INSERT INTO password_reset_requests (
      request_code, user_id, phone, delivery_channel, status, expires_at, request_ip_hash, created_at
    ) VALUES (?, ?, ?, 'pending', 'pending_verify', ?, ?, ?)
  `).bind(requestCode, user.id, user.phone, now + REQUEST_TTL_MS, ipHash, now).run();

  const reqRowId = insertRes.meta?.last_row_id;
  const otpCode = generateSecure6DigitOtp();
  const codeHash = await sha256Hex(`${pepper}:${reqRowId}:${otpCode}`);
  const host = new URL(request.url).hostname || 'mathlabb.website';

  const recovery = await activeDb.prepare(
    `SELECT telegram_chat_id, recovery_email FROM student_recovery_contacts WHERE user_id = ? LIMIT 1`
  ).bind(user.id).first();

  const markDelivered = async (channel, result) => {
    await activeDb.prepare(`
      UPDATE password_reset_requests
      SET status = 'approved', delivery_channel = ?, code_hash = ?, approved_at = ?, expires_at = ?, attempts = 0
      WHERE id = ?
    `).bind(channel, codeHash, now, now + OTP_TTL_MS, reqRowId).run();

    await logOtpEvent(activeDb, {
      requestCode,
      phone: user.phone,
      channel,
      status: 'sent',
      providerMsgId: result.providerMsgId,
      ipHash,
      latencyMs: result.latencyMs,
    });
  };

  // LAYER 1: Bale Safir v3 (Zero-cost, no VPN in Iran)
  if (prefer === 'auto' || prefer === 'bale') {
    const baleRes = await sendViaBaleSafir(env, { phone09: user.phone, otpCode, requestCode });
    if (baleRes.ok) {
      await markDelivered('bale_safir', baleRes);
      return okRes({
        ok: true,
        channel: 'bale_safir',
        telegram_link: botUsername ? `https://t.me/${botUsername}?start=rst_${requestCode}` : null,
        message: 'کد ۶ رقمی بازیابی به پیام‌رسان «بله» شما ارسال شد (اعتبار ۱۰ دقیقه).',
      });
    } else if (baleRes.error !== 'NOT_CONFIGURED') {
      await logOtpEvent(activeDb, {
        requestCode,
        phone: user.phone,
        channel: 'bale_safir',
        status: 'skipped',
        errorDetail: baleRes.error,
        ipHash,
        latencyMs: baleRes.latencyMs,
      });
    }
  }

  // LAYER 2: Linked Telegram Direct Push
  if ((prefer === 'auto' || prefer === 'telegram') && recovery?.telegram_chat_id) {
    const tgDirect = await sendViaLinkedTelegram(env, {
      chatId: recovery.telegram_chat_id,
      otpCode,
      fullName: user.full_name,
    });
    if (tgDirect.ok) {
      await markDelivered('telegram_direct', tgDirect);
      return okRes({
        ok: true,
        channel: 'telegram_direct',
        message: 'کد ۶ رقمی بازیابی مستقیم به ربات تلگرام شما ارسال شد (اعتبار ۱۰ دقیقه).',
      });
    }
  }

  // LAYER 3: Free Email (Brevo or Resend)
  if ((prefer === 'auto' || prefer === 'email') && recovery?.recovery_email) {
    let emailRes = await sendViaBrevoEmail(env, {
      toEmail: recovery.recovery_email,
      fullName: user.full_name,
      otpCode,
      host,
    });
    if (!emailRes.ok) {
      emailRes = await sendViaResendEmail(env, {
        toEmail: recovery.recovery_email,
        fullName: user.full_name,
        otpCode,
        host,
      });
    }
    if (emailRes.ok) {
      await markDelivered(emailRes.channel, emailRes);
      return okRes({
        ok: true,
        channel: emailRes.channel,
        telegram_link: botUsername ? `https://t.me/${botUsername}?start=rst_${requestCode}` : null,
        message: 'کد ۶ رقمی بازیابی به ایمیل ثبت‌شده شما ارسال شد (پوشه Spam را هم چک کنید).',
      });
    }
  }

  // LAYER 4: Self-Service Telegram Bot Deep Link (request_contact)
  if (botUsername) {
    await activeDb.prepare(
      `UPDATE password_reset_requests SET delivery_channel = 'telegram_self_service' WHERE id = ?`
    ).bind(reqRowId).run();

    await logOtpEvent(activeDb, {
      requestCode,
      phone: user.phone,
      channel: 'telegram_self_service',
      status: 'awaiting_contact_share',
      ipHash,
      latencyMs: 0,
    });

    return okRes({
      ok: true,
      channel: 'telegram_self_service',
      telegram_link: `https://t.me/${botUsername}?start=rst_${requestCode}`,
      message: 'برای دریافت فوری و خودکار کد ۶ رقمی، روی دکمه تلگرام زیر بزنید و دکمه «ارسال شماره موبایل من» را تایید کنید.',
    });
  }

  // LAYER 5: Admin Telegram Fallback
  const fallback = await notifyAdminTelegramFallback(env, {
    requestCode,
    fullName: user.full_name,
    phone: user.phone,
    grade: user.grade,
  });

  await logOtpEvent(activeDb, {
    requestCode,
    phone: user.phone,
    channel: 'telegram_admin_fallback',
    status: fallback.ok ? 'sent' : 'failed',
    errorDetail: fallback.error,
    ipHash,
    latencyMs: fallback.latencyMs,
  });

  return okRes({
    ok: true,
    channel: 'telegram_admin_fallback',
    message: 'درخواست بازیابی برای پشتیبانی مثلب ارسال شد. پس از دریافت کد ۶ رقمی، آن را وارد کنید.',
  });
}

export async function handleResetPasswordConfirm(request, env, db, hashUserPasswordFn) {
  const activeDb = db || env.DB;
  const body = await request.json().catch(() => ({}));
  const phone = normalizeOtpPhone(body.phone);
  const otp = normalizeOtpPhone(body.otp_code);
  const newPassword = String(body.new_password || '');

  if (!isValidIranMobile(phone) || !/^\d{6}$/.test(otp)) {
    return errRes('شماره موبایل یا کد ۶ رقمی نامعتبر است.', 400);
  }
  if (newPassword.length < 6 || newPassword.length > 100) {
    return errRes('رمز عبور جدید باید بین ۶ تا ۱۰۰ کاراکتر باشد.', 400);
  }

  const now = Date.now();
  const reqRow = await activeDb.prepare(`
    SELECT id, user_id, code_hash, attempts, expires_at
    FROM password_reset_requests
    WHERE phone = ? AND status = 'approved'
    ORDER BY id DESC LIMIT 1
  `).bind(phone).first();

  if (!reqRow || !reqRow.code_hash || now > Number(reqRow.expires_at || 0)) {
    return errRes('کد تایید نامعتبر است یا منقضی شده. لطفاً دوباره درخواست کد بدهید.', 400);
  }

  if (Number(reqRow.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
    await activeDb.prepare(`UPDATE password_reset_requests SET status = 'expired' WHERE id = ?`).bind(reqRow.id).run();
    return errRes('تعداد تلاش اشتباه بیش از حد مجاز بود. دوباره درخواست کد بدهید.', 429);
  }

  const pepper = String(env.JWT_SECRET || env.ADMIN_SECRET || 'mathlab-v85-pepper');
  const expectedHash = await sha256Hex(`${pepper}:${reqRow.id}:${otp}`);
  const valid = await timingSafeEqualStr(expectedHash, reqRow.code_hash);

  if (!valid) {
    await activeDb.prepare(`UPDATE password_reset_requests SET attempts = attempts + 1 WHERE id = ?`).bind(reqRow.id).run();
    return errRes('کد ۶ رقمی اشتباه است.', 400);
  }

  const hashed = await hashUserPasswordFn(newPassword);
  const passwordHash = hashed.hash || hashed.password_hash;
  const salt = hashed.salt;

  await activeDb.batch([
    activeDb.prepare(`UPDATE student_accounts SET password_hash = ?, salt = ? WHERE id = ?`)
      .bind(passwordHash, salt, reqRow.user_id),
    activeDb.prepare(`UPDATE password_reset_requests SET status = 'used', used_at = ? WHERE id = ?`)
      .bind(now, reqRow.id),
  ]);

  return okRes({ ok: true, message: 'رمز عبور شما با موفقیت تغییر کرد. حالا می‌توانید وارد حساب شوید.' });
}

export async function handleSaveRecoveryEmail(request, env, db, verifyUserSessionFn) {
  const activeDb = db || env.DB;
  const user = await verifyUserSessionFn(request, env, activeDb);
  if (!user) {
    return errRes('ابتدا وارد حساب کاربری خود شوید.', 401);
  }

  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    return errRes('آدرس ایمیل معتبر وارد کنید.', 400);
  }

  await activeDb.prepare(`
    INSERT INTO student_recovery_contacts (user_id, phone, recovery_email, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET recovery_email = excluded.recovery_email, updated_at = excluded.updated_at
  `).bind(user.id, user.phone, email, Date.now()).run();

  return okRes({ ok: true, message: 'ایمیل بازیابی با موفقیت ذخیره شد.' });
}

// ============================================================================
// 7. Telegram Bot Webhook Setup & Update Handler
// ============================================================================

export async function setupTelegramOtpWebhook(env, origin) {
  const botToken = getPrimaryTelegramBotToken(env);
  if (!botToken) {
    return errRes('متغیر TG_BOT_TOKEN یا TG_BOT_TOKENS در Cloudflare Secrets تنظیم نشده است.', 400);
  }
  const secretToken = String(env.TG_WEBHOOK_SECRET || '').trim();
  if (!/^[A-Za-z0-9_-]{16,256}$/.test(secretToken)) {
    return errRes('متغیر TG_WEBHOOK_SECRET باید ۱۶ تا ۲۵۶ کاراکتر شامل حروف انگلیسی، عدد، _ یا - باشد.', 400);
  }

  const webhookUrl = `${origin}/api/telegram/webhook`;
  const r = await sendTelegramApi(botToken, 'setWebhook', {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: false,
  });

  if (!r.ok) {
    return errRes(`خطا در ثبت وبهوک تلگرام: ${r.error || 'unknown'}`, 502);
  }
  return okRes({ ok: true, webhook_url: webhookUrl, telegram_response: r.data });
}

export async function handleTelegramOtpUpdate(update, env, db) {
  const activeDb = db || env.DB;
  const botToken = getPrimaryTelegramBotToken(env);
  if (!botToken || !update) return false;

  const now = Date.now();
  const pepper = String(env.JWT_SECRET || env.ADMIN_SECRET || 'mathlab-v85-pepper');

  // A) Deep-link /start rst_<CODE>
  const msg = update.message;
  if (msg && msg.chat?.type === 'private' && typeof msg.text === 'string') {
    const match = msg.text.trim().match(/^\/start(?:@\w+)?\s+rst_([A-Za-z0-9_-]{4,40})$/);
    if (match) {
      const requestCode = match[1];
      const reqRow = await activeDb.prepare(
        `SELECT id, phone, status, expires_at FROM password_reset_requests WHERE request_code = ? LIMIT 1`
      ).bind(requestCode).first();

      if (!reqRow || reqRow.status === 'used' || now > Number(reqRow.expires_at || 0)) {
        await sendTelegramApi(botToken, 'sendMessage', {
          chat_id: msg.chat.id,
          text: '⏳ این لینک بازیابی منقضی شده یا قبلاً استفاده شده است. لطفاً در سایت دوباره درخواست کد بدهید.',
        });
        return true;
      }

      await sendTelegramApi(botToken, 'sendMessage', {
        chat_id: msg.chat.id,
        text: [
          `🔐 <b>تایید هویت خودکار آکادمی مثلب</b>`,
          ``,
          `برای دریافت آنی کد ۶ رقمی بازیابی رمز عبور، فقط روی دکمه پایین صفحه <b>«📱 ارسال شماره موبایل من»</b> بزنید.`,
          `(شماره تلگرام شما باید با شماره ثبت‌نامی در سایت یکسان باشد.)`,
        ].join('\n'),
        parse_mode: 'HTML',
        reply_markup: {
          keyboard: [[{ text: '📱 ارسال شماره موبایل من', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      });
      return true;
    }
  }

  // B) Verified request_contact share (must match sender's own user_id!)
  if (msg && msg.chat?.type === 'private' && msg.contact) {
    const contactUserId = msg.contact.user_id;
    const senderUserId = msg.from?.id;

    if (!contactUserId || Number(contactUserId) !== Number(senderUserId)) {
      await sendTelegramApi(botToken, 'sendMessage', {
        chat_id: msg.chat.id,
        text: '⛔ لطفاً شماره دیگران را فوروارد نکنید؛ فقط با دکمه «ارسال شماره موبایل من» شماره خودتان را ارسال کنید.',
        reply_markup: { remove_keyboard: true },
      });
      return true;
    }

    const sharedPhone = normalizeOtpPhone(msg.contact.phone_number);
    const user = await activeDb.prepare(
      `SELECT id, full_name, phone, status FROM student_accounts WHERE phone = ? LIMIT 1`
    ).bind(sharedPhone).first();

    if (!user || user.status !== 'active') {
      await sendTelegramApi(botToken, 'sendMessage', {
        chat_id: msg.chat.id,
        text: `❌ هیچ حساب کاربری فعالی با شماره <code>${escapeHtml(sharedPhone)}</code> در سایت مثلب پیدا نشد.`,
        parse_mode: 'HTML',
        reply_markup: { remove_keyboard: true },
      });
      return true;
    }

    await activeDb.prepare(`
      INSERT INTO student_recovery_contacts (user_id, phone, telegram_chat_id, telegram_user_id, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        phone = excluded.phone,
        telegram_chat_id = excluded.telegram_chat_id,
        telegram_user_id = excluded.telegram_user_id,
        updated_at = excluded.updated_at
    `).bind(user.id, user.phone, String(msg.chat.id), String(senderUserId), now).run();

    let reqRow = await activeDb.prepare(`
      SELECT id, request_code, expires_at FROM password_reset_requests
      WHERE user_id = ? AND status IN ('pending_verify', 'approved') AND expires_at > ?
      ORDER BY id DESC LIMIT 1
    `).bind(user.id, now).first();

    if (!reqRow) {
      const requestCode = generateRequestCode();
      const ins = await activeDb.prepare(`
        INSERT INTO password_reset_requests (
          request_code, user_id, phone, delivery_channel, status, expires_at, created_at
        ) VALUES (?, ?, ?, 'telegram_self_service', 'pending_verify', ?, ?)
      `).bind(requestCode, user.id, user.phone, now + OTP_TTL_MS, now).run();
      reqRow = { id: ins.meta?.last_row_id, request_code: requestCode };
    }

    const otpCode = generateSecure6DigitOtp();
    const codeHash = await sha256Hex(`${pepper}:${reqRow.id}:${otpCode}`);

    await activeDb.prepare(`
      UPDATE password_reset_requests
      SET status = 'approved', delivery_channel = 'telegram_self_service', code_hash = ?, approved_at = ?, expires_at = ?, attempts = 0
      WHERE id = ?
    `).bind(codeHash, now, now + OTP_TTL_MS, reqRow.id).run();

    await logOtpEvent(activeDb, {
      requestCode: reqRow.request_code,
      phone: user.phone,
      channel: 'telegram_self_service',
      status: 'sent',
      latencyMs: 0,
    });

    await sendTelegramApi(botToken, 'sendMessage', {
      chat_id: msg.chat.id,
      text: [
        `✅ <b>شماره شما تایید و به حساب مثلب متصل شد!</b>`,
        ``,
        `🔑 کد ۶ رقمی بازیابی رمز عبور (اعتبار ۱۰ دقیقه):`,
        `👉 <code>${otpCode}</code>`,
        ``,
        `روی کد بالا ضربه بزنید تا کپی شود و آن را در سایت mathlabb.website وارد کنید.`,
      ].join('\n'),
      parse_mode: 'HTML',
      reply_markup: { remove_keyboard: true },
    });
    return true;
  }

  // C) Admin inline button fallback: pwd:ok:<CODE> / pwd:no:<CODE>
  const cb = update.callback_query;
  if (cb && typeof cb.data === 'string' && cb.data.startsWith('pwd:')) {
    const adminIds = getAdminChatIds(env);
    const callerId = String(cb.from?.id || cb.message?.chat?.id || '');
    if (adminIds.length > 0 && !adminIds.includes(callerId)) {
      await sendTelegramApi(botToken, 'answerCallbackQuery', {
        callback_query_id: cb.id,
        text: '⛔ دسترسی غیرمجاز.',
        show_alert: true,
      });
      return true;
    }

    const [, action, requestCode] = cb.data.split(':');
    const reqRow = await activeDb.prepare(
      `SELECT id, phone, status FROM password_reset_requests WHERE request_code = ? LIMIT 1`
    ).bind(requestCode).first();

    if (!reqRow || reqRow.status === 'used' || reqRow.status === 'expired') {
      await sendTelegramApi(botToken, 'answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'این درخواست قبلاً بررسی یا منقضی شده است.',
      });
      return true;
    }

    const chatId = cb.message?.chat?.id;
    const messageId = cb.message?.message_id;

    if (action === 'no') {
      await activeDb.prepare(`UPDATE password_reset_requests SET status = 'rejected' WHERE id = ?`).bind(reqRow.id).run();
      await sendTelegramApi(botToken, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'رد شد.' });
      if (chatId && messageId) {
        await sendTelegramApi(botToken, 'editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: `❌ درخواست بازیابی رمز <code>${escapeHtml(reqRow.phone)}</code> رد شد.`,
          parse_mode: 'HTML',
        });
      }
      return true;
    }

    if (action === 'ok') {
      const otpCode = generateSecure6DigitOtp();
      const codeHash = await sha256Hex(`${pepper}:${reqRow.id}:${otpCode}`);
      await activeDb.prepare(`
        UPDATE password_reset_requests
        SET status = 'approved', delivery_channel = 'telegram_admin_fallback', code_hash = ?, approved_at = ?, expires_at = ?, attempts = 0
        WHERE id = ?
      `).bind(codeHash, now, now + OTP_TTL_MS, reqRow.id).run();

      await sendTelegramApi(botToken, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'کد ۶ رقمی صادر شد!' });
      if (chatId && messageId) {
        await sendTelegramApi(botToken, 'editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: [
            `✅ <b>کد بازیابی رمز صادر شد</b>`,
            `📱 شماره: <code>${escapeHtml(reqRow.phone)}</code>`,
            `🔑 کد ۶ رقمی (اعتبار ۱۰ دقیقه): <code>${otpCode}</code>`,
            ``,
            `روی کد بزنید تا کپی شود و برای دانش‌آموز ارسال کنید.`,
          ].join('\n'),
          parse_mode: 'HTML',
        });
      }
      return true;
    }
  }

  return false;
}
