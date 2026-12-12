/**
 * MATHLAB v8.4 — Pure-Telegram Fortress Anti-Fraud & Fail-Closed Provisional Engine
 * -----------------------------------------------------------------------------------------------
 * Zero Bale, Zero External Apps — 7-Layer Defense-in-Depth:
 *  L1. Global Fraud Blacklist (Phone + IP Hash) — blocks banned fraudsters across new accounts
 *  L2. SHA-256 Receipt Image Fingerprinting — global hard-block on reused screenshots
 *  L3. Unique Bank Tracking Code Deduplication (6–20 digit refs) — global hard-block on reuse
 *  L4. Deep Binary Image Forensics — Magic Bytes (JPEG/PNG/WebP), size sanity, EXIF/XMP & PNG
 *      tEXt/iTXt chunk scanning for photo editors & Telegram fake-receipt bot tags
 *  L5. Velocity, IP-Correlation & Account Reputation Risk Scoring (0–100)
 *  L6. Fail-Closed Autonomous Provisional Access (1 device, auto-expiring 24h TTL, moving watermark)
 *      — low-risk orders unlock 24/7 while teacher is offline; medium/high-risk orders auto-quarantine
 *  L7. 1-Click Telegram Kill-Switch (atomic revoke + device wipe + account suspend + blacklist)
 */

import { normalizeDigits } from "./accounts.js";
import { sha256Hex } from "./auth.js";
import { generateAccessCode, hashAccessCode } from "./vault.js";

export const ANTIFRAUD_DEFAULTS = {
  af_c2c_mode: "provisional", // "provisional" (autonomous guarded) | "strict" (manual-only)
  af_provisional_hours: 24,
  af_provisional_max_toman: 1500000,
  af_max_risk_score: 25,
  af_require_receipt_image: true,
  af_unique_amount_enabled: true,
  af_order_expiry_minutes: 30,
};

export async function sha256BytesHex(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Checks whether a phone or IP hash is permanently blacklisted in fraud_blacklist.
 */
export async function checkFraudBlacklist(db, phone, ipHash) {
  const normPhone = String(phone || "").trim();
  const normIp = String(ipHash || "").trim();
  if (!normPhone && !normIp) return null;
  const row = await db
    .prepare(
      `SELECT entry_type, entry_value, reason, created_at
       FROM fraud_blacklist
       WHERE (entry_type = 'phone' AND entry_value = ?)
          OR (entry_type = 'ip_hash' AND entry_value = ?)
       LIMIT 1`
    )
    .bind(normPhone || "__none__", normIp || "__none__")
    .first();
  return row || null;
}

/**
 * Deep Binary Image Forensics:
 * - Verifies true Magic Bytes (JPEG / PNG / WebP)
 * - Parses PNG ancillary text chunks (tEXt / iTXt) and scans EXIF/XMP headers & trailers
 * - Flags photo-editing software & Telegram fake-receipt bot tags
 */
export function inspectReceiptImageBinary(bytes, contentType = "") {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const size = arr.byteLength;
  const flags = [];
  let validMagic = false;
  let detectedType = "unknown";

  if (size >= 12) {
    if (arr[0] === 0xff && arr[1] === 0xd8 && arr[2] === 0xff) {
      validMagic = true;
      detectedType = "image/jpeg";
    } else if (arr[0] === 0x89 && arr[1] === 0x50 && arr[2] === 0x4e && arr[3] === 0x47) {
      validMagic = true;
      detectedType = "image/png";
    } else if (
      arr[0] === 0x52 && arr[1] === 0x49 && arr[2] === 0x46 && arr[3] === 0x46 &&
      arr[8] === 0x57 && arr[9] === 0x45 && arr[10] === 0x42 && arr[11] === 0x50
    ) {
      validMagic = true;
      detectedType = "image/webp";
    }
  }

  if (!validMagic) {
    flags.push("فرمت واقعی فایل تصویر معتبر نیست (Magic Bytes نامعتبر).");
  }
  if (size < 8 * 1024) {
    flags.push("حجم تصویر بیش از حد کم است (کمتر از ۸ کیلوبایت).");
  }

  // Extract printable ASCII from header (first 64KB), trailer (last 8KB), and PNG tEXt/iTXt chunks
  let metadataText = "";
  const appendAscii = (start, end) => {
    const s = Math.max(0, start);
    const e = Math.min(size, end);
    for (let i = s; i < e; i++) {
      const c = arr[i];
      metadataText += c >= 32 && c <= 126 ? String.fromCharCode(c) : " ";
    }
  };

  appendAscii(0, Math.min(size, 65536));
  if (size > 65536) appendAscii(Math.max(65536, size - 8192), size);

  // Explicit PNG chunk walker to catch tEXt / iTXt anywhere in the file (even past 64KB!)
  if (detectedType === "image/png" && size > 32) {
    let offset = 8;
    let chunksRead = 0;
    while (offset + 12 <= size && chunksRead < 40) {
      chunksRead++;
      const chunkLen =
        ((arr[offset] << 24) | (arr[offset + 1] << 16) | (arr[offset + 2] << 8) | arr[offset + 3]) >>> 0;
      const chunkType = String.fromCharCode(
        arr[offset + 4],
        arr[offset + 5],
        arr[offset + 6],
        arr[offset + 7]
      );
      if (chunkType === "tEXt" || chunkType === "iTXt" || chunkType === "eXIf") {
        appendAscii(offset + 8, Math.min(size, offset + 8 + Math.min(chunkLen, 8192)));
      }
      if (chunkType === "IEND") break;
      const next = offset + 12 + chunkLen;
      if (next <= offset || next > size) break;
      offset = next;
    }
  }

  const editorMatches = metadataText.match(
    /(Adobe\s*Photoshop|Photoshop|Adobe\s*ImageReady|GIMP|Canva|PicsArt|Snapseed|PixelLab|Photopea|CorelDRAW|Adobe\s*Illustrator|Fake\s*Receipt|InShot|Pixlr|Affinity\s*Photo|Lightroom|xmpMM:DocumentID|Stable\s*Diffusion|ComfyUI|Midjourney)/i
  );
  const editorDetected = editorMatches ? editorMatches[1] : "";
  if (editorDetected) {
    flags.push(`امضای نرم‌افزار ویرایش یا تولید تصویر در متادیتا شناسایی شد (${editorDetected}).`);
  }

  const tgTagMatches = metadataText.match(/(t\.me\/[a-z0-9_]{4,}|@[a-z0-9_]*bot\b)/i);
  const tgBotTagDetected = tgTagMatches ? tgTagMatches[1] : "";
  if (tgBotTagDetected) {
    flags.push(`نشانه ربات تلگرامی در متادیتای تصویر یافت شد (${tgBotTagDetected}).`);
  }

  return {
    validMagic,
    detectedType,
    sizeBytes: size,
    editorDetected,
    tgBotTagDetected,
    flags,
  };
}

/**
 * Extracts a normalized 6-20 digit tracking/reference number from student receipt note.
 */
export function extractNormalizedTrackingCode(receiptNote) {
  const norm = normalizeDigits(String(receiptNote || ""))
    .replace(/[\u200c\u200d]/g, " ")
    .trim();
  const allMatches = Array.from(norm.matchAll(/\d{6,20}/g)).map((m) => m[0]);
  if (!allMatches.length) return "";
  const nonCard = allMatches.filter((s) => s.length !== 16);
  return nonCard.length ? nonCard[0] : allMatches[0];
}

/**
 * Evaluates comprehensive fraud risk (0-100) for a Card-to-Card submission.
 */
export async function evaluateOrderRisk(
  db,
  { user, course, amountToman, receiptNote, receiptUrl, receiptSha256, imageForensics, ipHash, settings }
) {
  const reasons = [];
  let riskScore = 0;
  let hardBlock = false;
  let hardBlockMessage = "";

  // 0) Global Fraud Blacklist check (Phone or IP Hash)
  const bl = await checkFraudBlacklist(db, user.phone, ipHash);
  if (bl) {
    return {
      riskScore: 100,
      riskLevel: "high",
      hardBlock: true,
      hardBlockMessage: "امکان ثبت سفارش برای این حساب یا شبکه به‌دلیل مسدودیت امنیتی وجود ندارد.",
      eligibleForProvisional: false,
      trackingCode: "",
      trackingHash: "",
      reasons: [`مسدودشده در لیست سیاه ضدتقلب (${bl.entry_type}).`],
    };
  }

  const trackingCode = extractNormalizedTrackingCode(receiptNote);
  const trackingHash = trackingCode ? await sha256Hex(`mlab-trk-v83::${trackingCode}`) : "";

  // 1) Duplicate receipt image SHA-256 check (Hard Block!)
  if (receiptSha256) {
    const dupImg = await db
      .prepare("SELECT order_code, status FROM payment_orders WHERE receipt_sha256 = ? LIMIT 1")
      .bind(receiptSha256)
      .first();
    if (dupImg) {
      hardBlock = true;
      riskScore = 100;
      hardBlockMessage = "این تصویر فیش واریزی قبلاً در سفارش دیگری ثبت شده است و امکان استفاده مجدد ندارد.";
      reasons.push(`تصویر فیش تکراری است (قبلاً در سفارش ${dupImg.order_code} ثبت شده).`);
    }
  }

  // 2) Duplicate tracking code check (Hard Block!)
  if (trackingHash) {
    const dupTrk = await db
      .prepare("SELECT order_code, status FROM payment_orders WHERE tracking_hash = ? LIMIT 1")
      .bind(trackingHash)
      .first();
    if (dupTrk) {
      hardBlock = true;
      riskScore = 100;
      hardBlockMessage = "این شماره پیگیری بانکی قبلاً برای سفارش دیگری استفاده شده است.";
      reasons.push(`شماره پیگیری تکراری است (قبلاً در سفارش ${dupTrk.order_code} استفاده شده).`);
    }
  }

  // 3) Image presence & deep forensics checks
  if (!receiptUrl) {
    if (settings.af_require_receipt_image) {
      riskScore += 45;
      reasons.push("تصویر فیش واریزی بارگذاری نشده است.");
    } else {
      riskScore += 15;
      reasons.push("فقط کد پیگیری بدون تصویر فیش ارسال شده است.");
    }
  } else if (imageForensics) {
    if (!imageForensics.validMagic) {
      riskScore += 65;
      reasons.push("ساختار باینری فایل تصویر نامعتبر است.");
    }
    if (imageForensics.editorDetected) {
      riskScore += 75;
      reasons.push(`اثر نرم‌افزار ویرایش عکس (${imageForensics.editorDetected}) در فایل فیش یافت شد.`);
    }
    if (imageForensics.tgBotTagDetected) {
      riskScore += 80;
      reasons.push(`نشانه ربات تلگرامی (${imageForensics.tgBotTagDetected}) در متادیتای تصویر یافت شد.`);
    }
    if (imageForensics.sizeBytes > 0 && imageForensics.sizeBytes < 8192) {
      riskScore += 25;
      reasons.push("حجم فایل تصویر غیرعادی و بسیار کوچک است.");
    }
  }

  // 4) Tracking number structural check
  if (!trackingCode) {
    riskScore += 25;
    reasons.push("شماره پیگیری ۶ تا ۲۰ رقمی در متن یادداشت یافت نشد.");
  }

  // 5) Account history, IP correlation & velocity checks in D1
  const [histRes, burstRes, ipFraudRes] = await db.batch([
    db
      .prepare(
        `SELECT
           SUM(CASE WHEN status IN ('rejected', 'revoked_fraud') THEN 1 ELSE 0 END) AS bad_cnt,
           SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_cnt
         FROM payment_orders
         WHERE user_id = ? OR student_phone = ?`
      )
      .bind(user.id, user.phone),
    db
      .prepare(
        `SELECT COUNT(*) AS recent_cnt
         FROM payment_orders
         WHERE (user_id = ? OR student_phone = ?)
           AND status IN ('pending_review', 'provisional')
           AND created_at >= ?`
      )
      .bind(user.id, user.phone, new Date(Date.now() - 24 * 3600 * 1000).toISOString()),
    db
      .prepare(
        `SELECT COUNT(*) AS ip_bad_cnt
         FROM payment_orders
         WHERE submit_ip_hash = ? AND status IN ('rejected', 'revoked_fraud')`
      )
      .bind(ipHash || "__none__"),
  ]);

  const badCnt = Number(histRes.results?.[0]?.bad_cnt || 0);
  const paidCnt = Number(histRes.results?.[0]?.paid_cnt || 0);
  const recentCnt = Number(burstRes.results?.[0]?.recent_cnt || 0);
  const ipBadCnt = Number(ipFraudRes.results?.[0]?.ip_bad_cnt || 0);

  if (badCnt > 0) {
    riskScore += 80;
    reasons.push(`کاربر دارای ${badCnt} سابقه سفارش ردشده یا مشکوک است.`);
  }
  if (ipBadCnt > 0) {
    riskScore += 55;
    reasons.push(`از این شبکه/IP قبلاً ${ipBadCnt} سفارش ردشده یا جعلی ثبت شده است.`);
  }
  if (recentCnt >= 2) {
    riskScore += 40;
    reasons.push(`تعداد سفارش‌های باز ۲۴ ساعت اخیر (${recentCnt}) بیش از حد عادی است.`);
  }
  if (paidCnt > 0 && badCnt === 0 && ipBadCnt === 0) {
    riskScore = Math.max(0, riskScore - 10);
    reasons.push(`مشتری خوش‌سابقه (${paidCnt} خرید موفق قبلی).`);
  }

  // 6) Provisional price ceiling check
  const maxProvisionalToman = Math.max(0, Number(settings.af_provisional_max_toman || 0));
  if (settings.af_c2c_mode === "provisional" && maxProvisionalToman > 0 && amountToman > maxProvisionalToman) {
    riskScore += 50;
    reasons.push(`مبلغ سفارش از سقف مجاز دسترسی موقت (${maxProvisionalToman.toLocaleString("en-US")} تومان) بیشتر است.`);
  }

  riskScore = Math.max(0, Math.min(100, riskScore));
  const riskLevel = riskScore >= 55 ? "high" : riskScore >= 26 ? "medium" : "low";
  const maxAllowed = Math.max(0, Math.min(60, Number(settings.af_max_risk_score ?? 25)));
  const eligibleForProvisional =
    !hardBlock &&
    settings.af_c2c_mode === "provisional" &&
    riskScore <= maxAllowed &&
    badCnt === 0 &&
    ipBadCnt === 0;

  return {
    riskScore,
    riskLevel,
    hardBlock,
    hardBlockMessage,
    eligibleForProvisional,
    trackingCode,
    trackingHash,
    reasons,
  };
}

/**
 * Grants a Fail-Closed Provisional Access Code (1 device, short TTL e.g. 24h)
 * that automatically expires if the teacher doesn't finalize it, and can be revoked in 1 click.
 */
export async function grantProvisionalCourseAccess(db, env, { user, course, orderId, hours = 24 }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const safeHours = Math.max(1, Math.min(72, Number(hours || 24)));
  const provisionalUntil = nowSec + safeHours * 3600;
  const scope = String(course.access_scope || course.topic || "*").trim() || "*";

  const plainCode = generateAccessCode();
  const codeHash = await hashAccessCode(env, plainCode);
  const codePreview = `${plainCode.slice(0, 4)}-****-${plainCode.slice(-4)}`;
  const accessCodeId = crypto.randomUUID();
  const enrollmentId = crypto.randomUUID();

  await db.batch([
    db
      .prepare(
        `INSERT INTO access_codes (id, code_hash, code_preview, student_name, student_note, allowed_scope, max_devices, revoked, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)`
      )
      .bind(
        accessCodeId,
        codeHash,
        codePreview,
        `${user.full_name} [موقت]`,
        `دسترسی موقت ${safeHours} ساعته — دوره: ${course.title} (${user.phone})`,
        scope,
        provisionalUntil
      ),
    db
      .prepare(
        `INSERT INTO student_enrollments (id, user_id, course_id, order_id, access_code_id, access_code_plain, expires_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'provisional')
         ON CONFLICT(user_id, course_id) DO UPDATE SET
           order_id = excluded.order_id,
           access_code_id = excluded.access_code_id,
           access_code_plain = excluded.access_code_plain,
           expires_at = excluded.expires_at,
           status = 'provisional'`
      )
      .bind(enrollmentId, user.id, course.id, orderId, accessCodeId, plainCode, provisionalUntil),
  ]);

  return {
    enrollment_id: enrollmentId,
    access_code_id: accessCodeId,
    access_code_plain: plainCode,
    provisional_until_ts: provisionalUntil,
    hours: safeHours,
  };
}

/**
 * Upgrades an existing provisional license to full permanent course validity with ZERO interruption.
 */
export async function upgradeProvisionalToFull(db, env, orderRow, gatewayRefId = "") {
  const [user, course] = await Promise.all([
    db.prepare("SELECT * FROM student_accounts WHERE id = ?").bind(orderRow.user_id).first(),
    db.prepare("SELECT * FROM courses WHERE id = ?").bind(orderRow.course_id).first(),
  ]);
  if (!user || !course) {
    throw Object.assign(new Error("اطلاعات دانش‌آموز یا دوره یافت نشد."), { status: 404 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const validDays = Math.max(1, Math.min(1825, Number(course.valid_days || 180)));
  const maxDevices = Math.max(1, Math.min(10, Number(course.max_devices || 2)));
  const fullExpiresAt = nowSec + validDays * 86400;
  const paidAt = new Date().toISOString();

  await db.batch([
    db
      .prepare(
        `UPDATE access_codes
         SET student_name = ?, student_note = ?, max_devices = ?, revoked = 0, expires_at = ?
         WHERE id = ?`
      )
      .bind(
        user.full_name,
        `تایید نهایی دوره: ${course.title} (${user.phone})`,
        maxDevices,
        fullExpiresAt,
        orderRow.issued_code_id
      ),
    db
      .prepare(
        `UPDATE student_enrollments
         SET expires_at = ?, status = 'active'
         WHERE user_id = ? AND course_id = ?`
      )
      .bind(fullExpiresAt, user.id, course.id),
    db
      .prepare(
        `UPDATE payment_orders
         SET status = 'paid', gateway_ref_id = ?, paid_at = ?
         WHERE id = ?`
      )
      .bind(String(gatewayRefId || "FINAL-APPROVED"), paidAt, orderRow.id),
  ]);

  return {
    order_code: orderRow.order_code,
    status: "paid",
    issued_code_plain: orderRow.issued_code_plain,
    gateway_ref_id: String(gatewayRefId || "FINAL-APPROVED"),
    course_title: course.title,
    upgraded_from_provisional: true,
  };
}

/**
 * 1-Click Fraud Kill-Switch:
 * Atomically revokes access code (kills Edge KMS playback), wipes devices,
 * suspends user account, AND permanently blacklists phone + submit IP hash!
 */
export async function killSwitchFraudOrder(db, orderRow, { banUser = true } = {}) {
  const stmts = [
    db
      .prepare("UPDATE payment_orders SET status = 'revoked_fraud' WHERE id = ?")
      .bind(orderRow.id),
    db
      .prepare("UPDATE student_enrollments SET status = 'revoked_fraud' WHERE user_id = ? AND course_id = ?")
      .bind(orderRow.user_id, orderRow.course_id),
  ];

  if (orderRow.issued_code_id) {
    stmts.push(
      db.prepare("UPDATE access_codes SET revoked = 1 WHERE id = ?").bind(orderRow.issued_code_id),
      db.prepare("DELETE FROM license_devices WHERE license_id = ?").bind(orderRow.issued_code_id)
    );
  }
  if (banUser && orderRow.user_id) {
    stmts.push(
      db.prepare("UPDATE student_accounts SET status = 'suspended' WHERE id = ?").bind(orderRow.user_id)
    );
    if (orderRow.student_phone) {
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO fraud_blacklist (id, entry_type, entry_value, reason)
             VALUES (?, 'phone', ?, ?)`
          )
          .bind(crypto.randomUUID(), orderRow.student_phone, `فیش جعلی — سفارش ${orderRow.order_code}`)
      );
    }
    if (orderRow.submit_ip_hash) {
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO fraud_blacklist (id, entry_type, entry_value, reason)
             VALUES (?, 'ip_hash', ?, ?)`
          )
          .bind(crypto.randomUUID(), orderRow.submit_ip_hash, `فیش جعلی — سفارش ${orderRow.order_code}`)
      );
    }
  }

  await db.batch(stmts);
  return {
    revoked: true,
    banned_user: Boolean(banUser),
    order_code: orderRow.order_code,
  };
}

/**
 * Restores an accidentally banned phone number from fraud_blacklist & reactivates the student account.
 */
export async function unbanStudentPhone(db, phone) {
  const clean = String(phone || "").trim();
  if (!clean) return { unbanned: false };
  await db.batch([
    db.prepare("DELETE FROM fraud_blacklist WHERE entry_type = 'phone' AND entry_value = ?").bind(clean),
    db.prepare("UPDATE student_accounts SET status = 'active' WHERE phone = ?").bind(clean),
  ]);
  return { unbanned: true, phone: clean };
}
