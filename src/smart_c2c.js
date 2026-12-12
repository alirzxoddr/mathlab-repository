/**
 * MATHLAB v8.1 — Smart Card-to-Card Engine (Unique Amount + Automatic Bank SMS Verification)
 * -----------------------------------------------------------------------------------------
 * How it works (Zero eNamad, Zero Third-Party Fee, Zero Card Input on Site):
 *  1. Student clicks Buy -> Backend allocates a unique exact payable amount:
 *     base_price_toman + random_unused_offset (e.g. +101 to +999 Toman).
 *  2. Student transfers that EXACT amount in their own banking app to the owner's card.
 *  3. Owner's phone (iOS Shortcuts Automation or Android SMS Forwarder) forwards incoming
 *     bank deposit SMS to POST /api/payments/sms-webhook with X-Webhook-Secret.
 *  4. Server verifies secret + optional bank sender allowlist + parses Iranian bank deposit SMS
 *     (ignoring OTPs, withdrawals, and account balance lines) -> matches the exact unique
 *     quoted / pending_review / provisional order -> atomically fulfills order & generates device-locked Access Code!
 */

import { normalizeDigits } from "./accounts.js";
import { sha256Hex } from "./auth.js";

const enc = new TextEncoder();

export const SMART_C2C_DEFAULTS = {
  smart_c2c_enabled: false,
  smart_c2c_secret: "",
  smart_c2c_prev_secret: "",
  smart_c2c_allowed_senders: "",
  smart_c2c_expiry_minutes: 30,
};

export function generateWebhookSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return (
    "mlsms_" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

export async function constantTimeSecretMatch(expected, provided) {
  const a = String(expected || "").trim();
  const b = String(provided || "").trim();
  if (a.length < 12 || b.length < 12) return false;
  const ha = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(a)));
  const hb = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(b)));
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

export function normalizePersianText(str) {
  return normalizeDigits(String(str || ""))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\ufeff]/g, " ")
    .replace(/[٬،]/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSender(sender) {
  return normalizeDigits(String(sender || ""))
    .replace(/[\s\-+()]/g, "")
    .replace(/^0098/, "")
    .replace(/^98(?=9\d{9}$)/, "0")
    .toLowerCase();
}

export function isSenderAllowed(sender, allowlistCsv) {
  const raw = String(allowlistCsv || "").trim();
  if (!raw) return true; // No allowlist configured
  const allowed = raw
    .split(/[,\n،;]+/)
    .map((s) => normalizeSender(s))
    .filter(Boolean);
  if (!allowed.length) return true;
  const normSender = normalizeSender(sender);
  if (!normSender) return false;
  return allowed.some((a) => normSender === a || normSender.endsWith(a) || a.endsWith(normSender));
}

/**
 * Parses an Iranian bank SMS and determines:
 *  - isDeposit: true ONLY for incoming money transfers (rejects OTP, debit/withdrawal, ads)
 *  - unit: "rial" | "toman" | "unknown"
 *  - rawAmount: extracted transaction amount (strictly ignoring balance / مانده lines!)
 *  - candidateAmountsToman: array of exact integer Toman amounts to match against unique pending orders
 */
export function parseIranianBankDepositSms(rawBody) {
  const rawLines = String(rawBody || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => normalizePersianText(l))
    .filter(Boolean);
  const fullText = rawLines.join(" | ");

  if (fullText.length < 6) {
    return { isDeposit: false, reason: "متن پیامک خالی یا کوتاه است.", candidateAmountsToman: [] };
  }

  // 1) Reject OTP / security / loan reminder SMS immediately
  if (/(رمز\s*(دوم|پویا|یکبار|یک\s*بار)|کد\s*(تایید|تأیید|اعتبار|ورود)|otp|verification\s*code|محرمانه|در\s*اختیار\s*دیگران)/i.test(fullText)) {
    return { isDeposit: false, reason: "پیامک رمز پویا یا کد امنیتی (نادیده گرفته شد).", candidateAmountsToman: [] };
  }

  // 2) Separate out balance lines/clauses (مانده / موجودی / قابل برداشت) so balance is NEVER parsed as deposit!
  const balanceKeywordRe = /(مانده|موجودی|باقیمانده|باقی\s*مانده|قابل\s*برداشت|balance)/i;
  const nonBalanceLines = rawLines.map((line) => {
    const idx = line.search(balanceKeywordRe);
    return idx === -1 ? line : line.slice(0, idx).trim();
  }).filter(Boolean);
  const txText = nonBalanceLines.join(" \n ");

  if (!txText) {
    return { isDeposit: false, reason: "پیامک فقط شامل مانده حساب است.", candidateAmountsToman: [] };
  }

  // 3) Check direction: MUST be deposit/credit, NOT withdrawal/debit
  const debitRe = /(برداشت|بدهکار|کسر\s*از|خرید\s*از|خرید\s*اینترنتی|پرداخت\s*قبض|انتقال\s*از\s*حساب|خروج\s*وجه|debit|-\s*\d[\d,]{3,}|\d[\d,]{3,}\s*-)/i;
  const creditRe = /(واریز|بستانکار|افزایش\s*موجودی|به\s*حساب\s*شما|نشست|دریافت\s*وجه|انتقال\s*به\s*حساب|واریزی|credit|\+\s*\d[\d,]{3,}|\d[\d,]{3,}\s*\+)/i;

  const hasCredit = creditRe.test(txText);
  const hasDebit = debitRe.test(txText);

  if (hasDebit && !hasCredit) {
    return { isDeposit: false, reason: "پیامک برداشت/خرید است (واریز نیست).", candidateAmountsToman: [] };
  }
  if (!hasCredit) {
    return { isDeposit: false, reason: "نشانه واریز (+ یا واریز/بستانکار) در پیامک یافت نشد.", candidateAmountsToman: [] };
  }

  // 4) Detect explicit currency unit in transaction portion (fallback to full text)
  const hasToman = /تومان|تومن|irt/i.test(txText) || (!/ریال|irr/i.test(txText) && /تومان|تومن/i.test(fullText));
  const hasRial = /ریال|irr/i.test(txText) || /ریال|irr/i.test(fullText);
  const unit = hasToman && !hasRial ? "toman" : hasRial ? "rial" : "unknown";

  // 5) Extract transaction amount candidates (prioritize numbers right next to + / مبلغ / واریز / ریال / تومان)
  const extractedRaw = [];

  const pushNum = (numStr, priority) => {
    const clean = String(numStr || "").replace(/[^0-9]/g, "");
    if (!clean || clean.length < 4 || clean.length > 11) return;
    // Skip Iranian dates like 14050921 or card/account prefixes if unformatted 8-digit starting with 140
    if (!numStr.includes(",") && /^140\d{5}$/.test(clean)) return;
    const val = Number(clean);
    if (!Number.isFinite(val) || val < 1000) return;
    extractedRaw.push({ val, priority });
  };

  // High-priority Pattern A: explicit + sign before or after number (e.g. +20,003,470 or 20,003,470+)
  for (const m of txText.matchAll(/(?:\+\s*(\d{1,3}(?:,\d{3})+|\d{4,11}))|(?:(\d{1,3}(?:,\d{3})+|\d{4,11})\s*\+)/g)) {
    pushNum(m[1] || m[2], 1);
  }

  // High-priority Pattern B: right after مبلغ / واریز / بستانکار / انتقال
  for (const m of txText.matchAll(/(?:مبلغ|واریز(?:ی)?|بستانکار|دریافت)\s*[:：\-]?\s*\+?\s*(\d{1,3}(?:,\d{3})+|\d{4,11})/g)) {
    pushNum(m[1], 1);
  }

  // Medium-priority Pattern C: number directly before ریال or تومان
  for (const m of txText.matchAll(/(\d{1,3}(?:,\d{3})+|\d{4,11})\s*(?:ریال|تومان|تومن)/g)) {
    pushNum(m[1], 2);
  }

  // Fallback Pattern D: comma-formatted numbers in transaction lines (e.g. 20,003,470)
  for (const m of txText.matchAll(/\b(\d{1,3}(?:,\d{3})+)\b/g)) {
    pushNum(m[1], 3);
  }

  extractedRaw.sort((a, b) => a.priority - b.priority);
  const uniqueRaw = [];
  for (const item of extractedRaw) {
    if (!uniqueRaw.includes(item.val)) uniqueRaw.push(item.val);
  }

  if (!uniqueRaw.length) {
    return { isDeposit: false, reason: "مبلغ معتبری در بخش تراکنش پیامک پیدا نشد.", candidateAmountsToman: [] };
  }

  // Convert extracted raw values to Toman candidates
  const tomanSet = new Set();
  for (const rawVal of uniqueRaw) {
    if (unit === "toman") {
      tomanSet.add(rawVal);
    } else if (unit === "rial") {
      if (rawVal % 10 === 0 && rawVal >= 10000) tomanSet.add(Math.floor(rawVal / 10));
    } else {
      // Unknown unit: Iranian banks default to Rial (try /10 first), also allow exact Toman
      if (rawVal % 10 === 0 && rawVal >= 10000) tomanSet.add(Math.floor(rawVal / 10));
      tomanSet.add(rawVal);
    }
  }

  const candidateAmountsToman = Array.from(tomanSet).filter((v) => v >= 1000);
  if (!candidateAmountsToman.length) {
    return { isDeposit: false, reason: "مبلغ استخراج‌شده با واحد تومان سازگار نبود.", candidateAmountsToman: [] };
  }

  return {
    isDeposit: true,
    unit,
    rawAmount: uniqueRaw[0],
    candidateAmountsToman,
    reason: "واریز معتبر تشخیص داده شد.",
  };
}

/**
 * Allocates a collision-free unique payable amount in Toman for a Smart Card-to-Card order.
 * Adds a random non-round offset (+101..+999 Toman, avoiding multiples of 100) so the exact
 * amount uniquely identifies this student's payment within the active payment window.
 */
export async function allocateUniquePayableAmount(db, baseAmountToman) {
  const nowSec = Math.floor(Date.now() / 1000);
  const cutoff24hIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { results } = await db
    .prepare(
      `SELECT payable_amount_toman FROM payment_orders
       WHERE (status = 'quoted' AND expires_at_ts > ?)
          OR (status IN ('pending_review', 'provisional') AND created_at >= ?)`
    )
    .bind(nowSec, cutoff24hIso)
    .all();

  const busy = new Set((results || []).map((r) => Number(r.payable_amount_toman || 0)));

  // Try random offsets in [101..999] (skipping multiples of 100 so offset is unmistakable)
  for (let i = 0; i < 60; i++) {
    const offset = 101 + Math.floor(Math.random() * 899);
    if (offset % 100 === 0) continue;
    const candidate = Math.floor(baseAmountToman) + offset;
    if (!busy.has(candidate)) {
      return { payableAmountToman: candidate, offsetToman: offset };
    }
  }

  // Deterministic scan fallback if high concurrency
  for (let offset = 101; offset <= 1999; offset++) {
    if (offset % 100 === 0) continue;
    const candidate = Math.floor(baseAmountToman) + offset;
    if (!busy.has(candidate)) {
      return { payableAmountToman: candidate, offsetToman: offset };
    }
  }

  throw Object.assign(
    new Error("ترافیک پرداخت لحظه‌ای بالاست؛ لطفاً یک دقیقه دیگر دوباره تلاش کنید."),
    { status: 503 }
  );
}

/**
 * Computes a 5-minute deduplication hash for incoming bank SMS webhooks so retries never double-match.
 */
export async function computeSmsDedupHash(sender, rawBody) {
  const bucket5Min = Math.floor(Date.now() / (5 * 60 * 1000));
  const norm = `${normalizeSender(sender)}::${normalizePersianText(rawBody)}::${bucket5Min}`;
  return sha256Hex(norm);
}


/**
 * Production Webhook Authentication (Defense-in-Depth):
 * Supports:
 *  Mode A (Strongest): `X-Webhook-Timestamp` (±300s replay window) + `X-Webhook-Signature`
 *          (`sha256=<HMAC-SHA256(secret, timestamp + "." + rawBody)>`) with constant-time compare.
 *  Mode B (Backward-Compatible Mobile Forwarders): `X-Webhook-Secret` / `Bearer` / `?secret=`
 *  Supports Dual-Secret Zero-Downtime Rotation (`currentSecret` + `prevSecret`).
 */
export async function verifySmartWebhookAuth({
  rawBody,
  signatureHeader,
  timestampHeader,
  providedSecret,
  currentSecret,
  prevSecret,
}) {
  const validSecrets = [String(currentSecret || "").trim(), String(prevSecret || "").trim()].filter(
    (s) => s.length >= 12
  );
  if (!validSecrets.length) return { ok: false, mode: "none", error: "کلید امنیتی وبهوک تنظیم نشده است." };

  // Mode A: Full HMAC-SHA256 + ±300s Anti-Replay Timestamp
  const sigRaw = String(signatureHeader || "").trim().replace(/^sha256=/i, "");
  if (sigRaw) {
    const tsSec = Number(timestampHeader || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > 300) {
      return { ok: false, mode: "hmac", error: "مهر زمانی وبهوک منقضی یا نامعتبر است (Anti-Replay ±300s)." };
    }
    const signedPayload = enc.encode(`${tsSec}.${rawBody}`);
    for (const sec of validSecrets) {
      const key = await crypto.subtle.importKey(
        "raw",
        enc.encode(sec),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      const mac = await crypto.subtle.sign("HMAC", key, signedPayload);
      const expectedHex = Array.from(new Uint8Array(mac))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      if (await constantTimeSecretMatch(expectedHex, sigRaw.toLowerCase())) {
        return { ok: true, mode: "hmac_anti_replay" };
      }
    }
    return { ok: false, mode: "hmac", error: "امضای دیجیتال HMAC-SHA256 نامعتبر است." };
  }

  // Mode B: Shared Secret with Dual-Secret Rotation
  for (const sec of validSecrets) {
    if (await constantTimeSecretMatch(sec, providedSecret)) {
      return { ok: true, mode: "shared_secret" };
    }
  }
  return { ok: false, mode: "shared_secret", error: "کلید امنیتی وبهوک (Secret) نامعتبر است." };
}
