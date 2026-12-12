/**
 * MATHLAB v8.0 — Multi-Gateway Iranian Payment & Auto-Fulfillment Engine
 * Supported Gateways (zero external packages):
 *   1. ZarinPal REST API v4 (Live: payment.zarinpal.com | Sandbox: sandbox.zarinpal.com | currency: IRT)
 *   2. Zibal API v1 (Live & Sandbox merchant="zibal": gateway.zibal.ir/v1/request & /verify | amount in Rial)
 *   3. PayPing API v3 (Live: api.payping.ir/v3/pay & /v3/pay/verify | Bearer Token | amount in Toman)
 *   4. Built-in Card-to-Card Receipt Flow (works immediately before eNamad / .ir domain!)
 * Optional: PAYMENT_PROXY_URL + PAYMENT_PROXY_SECRET to route gateway calls via an Iranian static IP.
 */

import { generateAccessCode, hashAccessCode } from "./vault.js";
import { SMART_C2C_DEFAULTS } from "./smart_c2c.js";

const DEFAULT_SETTINGS = {
  zarinpal_enabled: true,
  zarinpal_sandbox: false,
  zibal_enabled: true,
  zibal_sandbox: false,
  payping_enabled: false,
  card_to_card_enabled: true,
  card_number: "",
  card_holder: "",
  card_bank: "",
  card_instructions: "مبلغ دوره را به شماره کارت زیر واریز کرده و کد پیگیری (یا تصویر فیش) را ثبت کنید تا پس از تایید مدرس، کد اشتراک به‌صورت خودکار در پنل شما صادر شود.",
  ...SMART_C2C_DEFAULTS,
};

export async function getPaymentSettings(db, env) {
  let stored = {};
  try {
    const row = await db
      .prepare("SELECT value_json FROM site_settings WHERE key = 'payment_settings'")
      .first();
    if (row?.value_json) stored = JSON.parse(row.value_json);
  } catch {}

  const cfg = { ...DEFAULT_SETTINGS, ...stored };

  if (!cfg.card_number && env.CARD_TO_CARD_NUMBER) cfg.card_number = String(env.CARD_TO_CARD_NUMBER).trim();
  if (!cfg.card_holder && env.CARD_TO_CARD_HOLDER) cfg.card_holder = String(env.CARD_TO_CARD_HOLDER).trim();
  if (!cfg.card_bank && env.CARD_TO_CARD_BANK) cfg.card_bank = String(env.CARD_TO_CARD_BANK).trim();

  const zarinpalMerchant = String(env.ZARINPAL_MERCHANT_ID || "").trim();
  const zibalMerchant = String(env.ZIBAL_MERCHANT || "").trim();
  const paypingToken = String(env.PAYPING_TOKEN || "").trim();

  const zpSandbox = Boolean(cfg.zarinpal_sandbox || String(env.ZARINPAL_SANDBOX || "").toLowerCase() === "true");
  const zbSandbox = Boolean(cfg.zibal_sandbox || String(env.ZIBAL_SANDBOX || "").toLowerCase() === "true");

  const zarinpalReady = Boolean(cfg.zarinpal_enabled && (zarinpalMerchant.length >= 16 || zpSandbox));
  const zibalReady = Boolean(cfg.zibal_enabled && (zibalMerchant.length >= 4 || zbSandbox));
  const paypingReady = Boolean(cfg.payping_enabled && paypingToken.length >= 10);
  const cardReady = Boolean(cfg.card_to_card_enabled && cfg.card_number.length >= 12);
  const smsWebhookSecret = String(env.SMS_WEBHOOK_SECRET || cfg.smart_c2c_secret || "").trim();
  const smartC2cReady = Boolean(cfg.smart_c2c_enabled && cfg.card_number.length >= 12 && smsWebhookSecret.length >= 12);

  return {
    settings: cfg,
    secrets: {
      zarinpalMerchant: zarinpalMerchant || (zpSandbox ? "00000000-0000-0000-0000-000000000000" : ""),
      zarinpalSandbox: zpSandbox,
      zibalMerchant: zbSandbox ? "zibal" : zibalMerchant,
      zibalSandbox: zbSandbox,
      paypingToken,
      hasZarinpalSecret: zarinpalMerchant.length >= 16,
      hasZibalSecret: zibalMerchant.length >= 4,
      hasPaypingSecret: paypingToken.length >= 10,
      hasProxy: Boolean(env.PAYMENT_PROXY_URL),
      smsWebhookSecret,
      smsSecretFromEnv: Boolean(String(env.SMS_WEBHOOK_SECRET || "").trim().length >= 12),
      smartC2cAllowedSenders: String(cfg.smart_c2c_allowed_senders || "").trim(),
      smartC2cExpiryMinutes: Math.max(10, Math.min(120, Number(cfg.smart_c2c_expiry_minutes || 30))),
    },
    publicConfig: {
      gateways: [
        ...(smartC2cReady
          ? [{ id: "smart_c2c", label: "کارت‌به‌کارت هوشمند (تایید خودکار و آنی)", sandbox: false }]
          : []),
        ...(zarinpalReady
          ? [{ id: "zarinpal", label: zpSandbox ? "زرین‌پال (آزمایشی / Sandbox)" : "درگاه امن زرین‌پال", sandbox: zpSandbox }]
          : []),
        ...(zibalReady
          ? [{ id: "zibal", label: zbSandbox ? "زیبال (آزمایشی / Sandbox)" : "درگاه پرداخت زیبال", sandbox: zbSandbox }]
          : []),
        ...(paypingReady
          ? [{ id: "payping", label: "درگاه پرداخت پی‌پینگ", sandbox: false }]
          : []),
        ...(cardReady
          ? [{ id: "card_to_card", label: "کارت‌به‌کارت مستقیم (تایید مدرس)", sandbox: false }]
          : []),
      ],
      card_to_card:
        cardReady || smartC2cReady
          ? {
            card_number: cfg.card_number,
            card_holder: cfg.card_holder,
            card_bank: cfg.card_bank,
            instructions: cfg.card_instructions,
          }
        : null,
    },
  };
}

async function postGatewayJson(env, targetUrl, bodyObj, extraHeaders = {}) {
  const proxyUrl = String(env.PAYMENT_PROXY_URL || "").trim();
  const proxySecret = String(env.PAYMENT_PROXY_SECRET || "").trim();

  if (proxyUrl) {
    const res = await fetch(proxyUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(proxySecret ? { "X-Proxy-Secret": proxySecret } : {}),
      },
      body: JSON.stringify({
        url: targetUrl,
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...extraHeaders },
        body: bodyObj,
      }),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }

  const res = await fetch(targetUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify(bodyObj),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

// ==================== ZARINPAL REST API v4 ====================
export async function requestZarinpalPayment(env, secrets, { amountToman, description, callbackUrl, mobile, orderCode }) {
  const host = secrets.zarinpalSandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
  const payload = {
    merchant_id: secrets.zarinpalMerchant,
    amount: Math.floor(amountToman),
    currency: "IRT",
    description: String(description || "خرید دوره آموزشی مثلب").slice(0, 250),
    callback_url: callbackUrl,
    metadata: {
      ...(mobile ? { mobile } : {}),
      order_id: orderCode,
    },
  };

  const { data } = await postGatewayJson(env, `${host}/pg/v4/payment/request.json`, payload);
  const code = Number(data?.data?.code || 0);
  const authority = String(data?.data?.authority || "");
  if (code !== 100 || !authority) {
    const errMsg = data?.errors?.message || data?.errors?.code || "خطا در اتصال به درگاه زرین‌پال";
    throw Object.assign(new Error(`زرین‌پال: ${errMsg}`), { status: 502 });
  }
  return {
    authority,
    paymentUrl: `${host}/pg/StartPay/${encodeURIComponent(authority)}`,
  };
}

export async function verifyZarinpalPayment(env, secrets, { authority, amountToman }) {
  const host = secrets.zarinpalSandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
  const { data } = await postGatewayJson(env, `${host}/pg/v4/payment/verify.json`, {
    merchant_id: secrets.zarinpalMerchant,
    amount: Math.floor(amountToman),
    authority,
  });
  const code = Number(data?.data?.code || 0);
  if (code === 100 || code === 101) {
    return {
      verified: true,
      alreadyVerified: code === 101,
      refId: String(data?.data?.ref_id || ""),
      cardPan: String(data?.data?.card_pan || ""),
    };
  }
  return {
    verified: false,
    error: String(data?.errors?.message || data?.data?.message || `کد خطا: ${code}`),
  };
}

// ==================== ZIBAL API v1 ====================
export async function requestZibalPayment(env, secrets, { amountToman, description, callbackUrl, mobile, orderCode }) {
  // Zibal strictly expects Rial (1 Toman = 10 Rials)
  const payload = {
    merchant: secrets.zibalMerchant,
    amount: Math.floor(amountToman) * 10,
    callbackUrl,
    description: String(description || "خرید دوره آموزشی مثلب").slice(0, 250),
    orderId: orderCode,
    ...(mobile ? { mobile } : {}),
  };

  const { data } = await postGatewayJson(env, "https://gateway.zibal.ir/v1/request", payload);
  if (Number(data?.result) !== 100 || !data?.trackId) {
    throw Object.assign(
      new Error(`زیبال: ${data?.message || "خطا در ایجاد تراکنش"} (کد ${data?.result || "?"})`),
      { status: 502 }
    );
  }
  const trackId = String(data.trackId);
  return {
    authority: trackId,
    paymentUrl: `https://gateway.zibal.ir/start/${encodeURIComponent(trackId)}`,
  };
}

export async function verifyZibalPayment(env, secrets, { trackId }) {
  const { data } = await postGatewayJson(env, "https://gateway.zibal.ir/v1/verify", {
    merchant: secrets.zibalMerchant,
    trackId: Number(trackId),
  });
  const resCode = Number(data?.result || 0);
  if (resCode === 100 || resCode === 201) {
    return {
      verified: true,
      alreadyVerified: resCode === 201,
      refId: String(data?.refNumber || trackId),
      cardPan: String(data?.cardNumber || ""),
    };
  }
  return {
    verified: false,
    error: String(data?.message || `کد خطای زیبال: ${resCode}`),
  };
}

// ==================== PAYPING API v3 ====================
export async function requestPaypingPayment(env, secrets, { amountToman, description, callbackUrl, mobile, payerName, orderCode }) {
  const payload = {
    amount: Math.floor(amountToman),
    returnUrl: callbackUrl,
    payerIdentity: mobile || undefined,
    payerName: payerName || undefined,
    description: String(description || "خرید دوره آموزشی مثلب").slice(0, 250),
    clientRefId: orderCode,
  };

  const { ok, status, data } = await postGatewayJson(
    env,
    "https://api.payping.ir/v3/pay",
    payload,
    { Authorization: `Bearer ${secrets.paypingToken}` }
  );
  const paymentCode = String(data?.paymentCode || "");
  if (!ok || !paymentCode) {
    throw Object.assign(
      new Error(`پی‌پینگ (${status}): ${data?.message || JSON.stringify(data || {}).slice(0, 140)}`),
      { status: 502 }
    );
  }
  return {
    authority: paymentCode,
    paymentUrl: String(data?.url || `https://api.payping.ir/v3/pay/start/${encodeURIComponent(paymentCode)}`),
  };
}

export async function verifyPaypingPayment(env, secrets, { paymentRefId, paymentCode, amountToman }) {
  const { ok, status, data } = await postGatewayJson(
    env,
    "https://api.payping.ir/v3/pay/verify",
    {
      paymentRefId: Number(paymentRefId),
      paymentCode: String(paymentCode),
      amount: Math.floor(amountToman),
    },
    { Authorization: `Bearer ${secrets.paypingToken}` }
  );
  if (ok || (status === 409 && Number(data?.metaData?.code) === 110)) {
    return {
      verified: true,
      alreadyVerified: status === 409,
      refId: String(paymentRefId || data?.paymentRefId || paymentCode),
      cardPan: String(data?.cardNumber || ""),
    };
  }
  return {
    verified: false,
    error: String(data?.metaData?.message || data?.message || `کد خطای پی‌پینگ: ${status}`),
  };
}

// ==================== ATOMIC ORDER FULFILLMENT -> AUTO ACCESS CODE ====================
export async function grantCourseToStudent(db, env, { user, course, orderId = null }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const validDays = Math.max(1, Math.min(1825, Number(course.valid_days || 180)));
  const maxDevices = Math.max(1, Math.min(10, Number(course.max_devices || 2)));
  const expiresAt = nowSec + validDays * 86400;
  const scope = String(course.access_scope || course.topic || "*").trim() || "*";

  const existing = await db
    .prepare("SELECT * FROM student_enrollments WHERE user_id = ? AND course_id = ?")
    .bind(user.id, course.id)
    .first();

  if (existing && existing.status === "active" && existing.access_code_plain) {
    return {
      enrollment_id: existing.id,
      access_code_id: existing.access_code_id,
      access_code_plain: existing.access_code_plain,
      expires_at: Number(existing.expires_at),
      already_enrolled: true,
    };
  }

  const plainCode = generateAccessCode();
  const codeHash = await hashAccessCode(env, plainCode);
  const codePreview = `${plainCode.slice(0, 4)}-****-${plainCode.slice(-4)}`;
  const accessCodeId = crypto.randomUUID();
  const enrollmentId = existing ? existing.id : crypto.randomUUID();

  await db.batch([
    db
      .prepare(
        `INSERT INTO access_codes (id, code_hash, code_preview, student_name, student_note, allowed_scope, max_devices, revoked, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .bind(
        accessCodeId,
        codeHash,
        codePreview,
        user.full_name,
        `خودکار دوره: ${course.title} (${user.phone})`,
        scope,
        maxDevices,
        expiresAt
      ),
    db
      .prepare(
        `INSERT INTO student_enrollments (id, user_id, course_id, order_id, access_code_id, access_code_plain, expires_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
         ON CONFLICT(user_id, course_id) DO UPDATE SET
           order_id = excluded.order_id,
           access_code_id = excluded.access_code_id,
           access_code_plain = excluded.access_code_plain,
           expires_at = excluded.expires_at,
           status = 'active'`
      )
      .bind(enrollmentId, user.id, course.id, orderId, accessCodeId, plainCode, expiresAt),
  ]);

  return {
    enrollment_id: enrollmentId,
    access_code_id: accessCodeId,
    access_code_plain: plainCode,
    expires_at: expiresAt,
    already_enrolled: false,
  };
}

export async function fulfillPaidOrder(db, env, orderRow, gatewayRefId = "") {
  if (orderRow.status === "paid" && orderRow.issued_code_plain) {
    return {
      order_code: orderRow.order_code,
      status: "paid",
      issued_code_plain: orderRow.issued_code_plain,
      gateway_ref_id: orderRow.gateway_ref_id || gatewayRefId,
      already_fulfilled: true,
    };
  }

  const [user, course] = await Promise.all([
    db.prepare("SELECT * FROM student_accounts WHERE id = ?").bind(orderRow.user_id).first(),
    db.prepare("SELECT * FROM courses WHERE id = ?").bind(orderRow.course_id).first(),
  ]);

  if (!user || !course) {
    throw Object.assign(new Error("اطلاعات دانش‌آموز یا دوره مربوط به سفارش یافت نشد."), { status: 404 });
  }

  const grant = await grantCourseToStudent(db, env, { user, course, orderId: orderRow.id });
  const paidAt = new Date().toISOString();

  await db
    .prepare(
      `UPDATE payment_orders
       SET status = 'paid', gateway_ref_id = ?, issued_code_id = ?, issued_code_plain = ?, paid_at = ?
       WHERE id = ?`
    )
    .bind(
      String(gatewayRefId || orderRow.gateway_ref_id || "APPROVED"),
      grant.access_code_id,
      grant.access_code_plain,
      paidAt,
      orderRow.id
    )
    .run();

  return {
    order_code: orderRow.order_code,
    status: "paid",
    issued_code_plain: grant.access_code_plain,
    gateway_ref_id: String(gatewayRefId || orderRow.gateway_ref_id || "APPROVED"),
    course_title: course.title,
    already_fulfilled: false,
  };
}
