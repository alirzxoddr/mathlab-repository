/**
 * MATHLAB v8.4 — Pure-Telegram Fortress Approval & Autonomous Bank-Text Reconciliation Engine
 * -----------------------------------------------------------------------------------------------
 * Zero Bale, Zero External Apps, Maximum Telegram Webhook Security:
 *  1. Mandatory 48-char `secret_token` verified in constant time via `X-Telegram-Bot-Api-Secret-Token`.
 *  2. Atomic `update_id` deduplication in D1 (`tg_processed_updates`) prevents duplicate retry execution.
 *  3. Optional strict Telegram IPv4 CIDR enforcement (`149.154.160.0/20` & `91.108.4.0/22`).
 *  4. 1-Click Pairing via single-use rotating deep link (`https://t.me/<bot>?start=PAIR_...`).
 *  5. Pure-Telegram Auto-Reconciliation: Forward or paste any Iranian bank deposit text directly
 *     into your private Telegram bot chat -> parses deposit amount (ignoring balance & OTPs) ->
 *     matches exact unique payable amount -> auto-upgrades order to permanent full access!
 *  6. 1-Click Glass Buttons: [ ✅ تایید نهایی ] [ ❌ رد ] [ 🚨 فیش جعلی! ابطال + بن + بلک‌لیست ].
 */

import { getTelegramConfig } from "./telegram.js";
import { constantTimeSecretMatch, parseIranianBankDepositSms } from "./smart_c2c.js";
import { fulfillPaidOrder, getPaymentSettings } from "./payments.js";
import { killSwitchFraudOrder, unbanStudentPhone, upgradeProvisionalToFull } from "./antifraud.js";
import { normalizeIranPhone } from "./accounts.js";
import { recordAudit } from "./security.js";
import { handleTelegramAdminChatReply } from "./chat.js";

export const TG_APPROVAL_DEFAULTS = {
  tg_approval_enabled: true,
  tg_admin_chat_id: "",
  tg_webhook_secret: "",
  tg_pair_code: "",
  tg_bot_username: "",
  tg_strict_ip_filter: false,
};

export function generateTgSecretToken(len = 48) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function generateTgPairCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let out = "PAIR_";
  for (let i = 0; i < 16; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function ipv4ToInt(ip) {
  const parts = String(ip || "").trim().split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v < 0 || v > 255) return null;
    num = ((num << 8) | v) >>> 0;
  }
  return num;
}

/**
 * Checks if IPv4 falls within Telegram's official webhook ranges:
 *  - 149.154.160.0/20 (mask 0xFFFFF000)
 *  - 91.108.4.0/22    (mask 0xFFFFFC00)
 */
export function isTelegramOfficialIp(ip) {
  const n = ipv4ToInt(ip);
  if (n === null) return false;
  const r1 = (n & 0xfffff000) >>> 0 === ipv4ToInt("149.154.160.0");
  const r2 = (n & 0xfffffc00) >>> 0 === ipv4ToInt("91.108.4.0");
  return r1 || r2;
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatTomanFa(n) {
  const v = Math.floor(Number(n || 0));
  return v.toLocaleString("en-US") + " تومان";
}

function getPrimaryBotToken(env) {
  const cfg = getTelegramConfig(env);
  return cfg.tokens.length ? cfg.tokens[0] : "";
}

export async function tgBotApi(token, methodName, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${methodName}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
}

export function parseAdminChatIds(settings, env) {
  const raw = String(settings?.tg_admin_chat_id || env?.TG_ADMIN_CHAT_ID || "").trim();
  return raw
    .split(/[,\s،;]+/)
    .map((s) => s.trim())
    .filter((s) => /^-?\d{5,20}$/.test(s));
}

export function isAuthorizedAdminChat(chatOrUserId, settings, env) {
  const id = String(chatOrUserId || "").trim();
  if (!id) return false;
  return parseAdminChatIds(settings, env).includes(id);
}

export async function setupTelegramOrderWebhook(env, origin, secretToken) {
  const token = getPrimaryBotToken(env);
  if (!token) {
    throw Object.assign(
      new Error("توکن ربات تلگرام (TG_BOT_TOKENS یا TG_BOT_TOKEN) در Cloudflare Secrets تنظیم نشده است."),
      { status: 400 }
    );
  }

  const meRes = await tgBotApi(token, "getMe", {});
  if (!meRes?.ok || !meRes?.result?.username) {
    throw Object.assign(
      new Error(`خطا در ارتباط با ربات تلگرام: ${meRes?.description || "توکن نامعتبر است"}`),
      { status: 502 }
    );
  }

  const webhookUrl = `${origin}/api/telegram/webhook`;
  const whRes = await tgBotApi(token, "setWebhook", {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });

  if (!whRes?.ok) {
    throw Object.assign(
      new Error(`ثبت وبهوک تلگرام ناموفق بود: ${whRes?.description || "خطای نامشخص"}`),
      { status: 502 }
    );
  }

  return {
    ok: true,
    bot_username: String(meRes.result.username),
    bot_name: String(meRes.result.first_name || "MATHLAB Bot"),
    webhook_url: webhookUrl,
  };
}

export async function getTelegramWebhookStatus(env) {
  const token = getPrimaryBotToken(env);
  if (!token) return { configured: false, reason: "missing_token" };
  const info = await tgBotApi(token, "getWebhookInfo", {});
  return {
    configured: Boolean(info?.ok && info?.result?.url),
    url: info?.result?.url || "",
    pending_update_count: Number(info?.result?.pending_update_count || 0),
    last_error_message: info?.result?.last_error_message || "",
  };
}

function buildOrderMessageHtml(order) {
  const isProv = order.status === "provisional";
  const riskScore = Number(order.risk_score || 0);
  const riskBadge =
    riskScore >= 55 ? "🔴 ریسک بالا (قرنطینه امنیتی)" : riskScore >= 26 ? "🟡 ریسک متوسط (نیازمند بررسی)" : "🟢 ریسک پایین";

  let reasons = [];
  try {
    if (Array.isArray(order.risk_reasons)) reasons = order.risk_reasons;
    else if (order.risk_reasons_json) reasons = JSON.parse(order.risk_reasons_json);
  } catch {}

  const payableToman = Number(order.payable_amount_toman || order.amount_toman || 0);
  const lines = [
    isProv
      ? `⚡ <b>سفارش فعال‌شده موقت (خودکار ضدتقلب) — آکادمی مثلب</b>`
      : `💳 <b>سفارش جدید در انتظار تایید — آکادمی مثلب</b>`,
    ``,
    `📚 دوره: <b>${escapeHtml(order.course_title || "دوره آموزشی")}</b>`,
    `👤 دانش‌آموز: <b>${escapeHtml(order.student_name)}</b>`,
    `📱 موبایل: <code>${escapeHtml(order.student_phone)}</code>`,
    `💰 مبلغ دقیق فاکتور: <b>${escapeHtml(formatTomanFa(payableToman))}</b>`,
    `🧾 کد سفارش: <code>${escapeHtml(order.order_code)}</code>`,
    `🛡 تحلیل امنیتی: <b>${riskBadge}</b> (امتیاز ریسک: ${riskScore}/100)`,
  ];
  if (order.receipt_note) {
    lines.push(`📝 کد پیگیری / یادداشت: <code>${escapeHtml(order.receipt_note)}</code>`);
  }
  if (reasons.length) {
    lines.push(`🔎 جزئیات فارنزیک: ${escapeHtml(reasons.slice(0, 3).join(" • "))}`);
  }
  if (isProv && order.issued_code_plain) {
    lines.push(`⏱ کد موقت ۱دستگاهه (انقضای خودکار): <code>${escapeHtml(order.issued_code_plain)}</code>`);
  }
  lines.push(``);
  lines.push(
    isProv
      ? `پس از چک کردن واریز در بلوبانک، برای تبدیل به اشتراک کامل روی «تایید نهایی» (یا فوروارد متن واریز بانک به ربات) و در صورت جعلی بودن فیش روی «ابطال فوری + بن» بزنید:`
      : `پس از چک کردن واریز در بلوبانک، وضعیت سفارش را با یک لمس مشخص کنید (یا متن واریز بانک را به همین ربات بفرستید تا خودکار تایید شود):`
  );
  return lines.join("\n");
}

function buildOrderInlineKeyboard(orderCode, isProvisional = false) {
  if (isProvisional) {
    return {
      inline_keyboard: [
        [{ text: "✅ تایید نهایی (ارتقا به اشتراک کامل)", callback_data: `ord:ok:${orderCode}` }],
        [{ text: "🚨 فیش جعلی! ابطال فوری + بن + بلک‌لیست", callback_data: `ord:ban:${orderCode}` }],
      ],
    };
  }
  return {
    inline_keyboard: [
      [
        { text: "✅ تایید و صدور کد اشتراک", callback_data: `ord:ok:${orderCode}` },
        { text: "❌ رد سفارش", callback_data: `ord:no:${orderCode}` },
      ],
      [{ text: "🚨 فیش جعلی! رد + بن دائمی + بلک‌لیست", callback_data: `ord:ban:${orderCode}` }],
    ],
  };
}

export async function sendOrderToAdminTelegram(env, db, settings, order) {
  if (!settings?.tg_approval_enabled) return { sent: false, reason: "disabled" };
  const token = getPrimaryBotToken(env);
  const adminIds = parseAdminChatIds(settings, env);
  if (!token || !adminIds.length) return { sent: false, reason: "not_paired" };

  const htmlText = buildOrderMessageHtml(order);
  const replyMarkup = buildOrderInlineKeyboard(order.order_code, order.status === "provisional");

  let tgDocFileId = "";
  if (order.receipt_url && order.receipt_url.includes("/api/tg-file/")) {
    try {
      const mediaId = decodeURIComponent(order.receipt_url.split("/api/tg-file/")[1].split("?")[0]);
      const mediaRow = await db
        .prepare("SELECT object_key FROM media_files WHERE id = ?")
        .bind(mediaId)
        .first();
      if (mediaRow?.object_key) tgDocFileId = String(mediaRow.object_key).split("|")[0] || "";
    } catch {}
  }

  let anySent = false;
  let lastErr = "";

  for (const chatId of adminIds) {
    let res = null;
    if (order.receipt_url) {
      res = await tgBotApi(token, "sendPhoto", {
        chat_id: chatId,
        photo: order.receipt_url,
        caption: htmlText,
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      });
      if (!res?.ok && tgDocFileId) {
        res = await tgBotApi(token, "sendDocument", {
          chat_id: chatId,
          document: tgDocFileId,
          caption: htmlText,
          parse_mode: "HTML",
          reply_markup: replyMarkup,
        });
      }
    }
    if (!res || !res.ok) {
      const fallbackText = order.receipt_url
        ? `${htmlText}\n\n🖼 <a href="${escapeHtml(order.receipt_url)}">مشاهده تصویر فیش واریزی</a>`
        : htmlText;
      res = await tgBotApi(token, "sendMessage", {
        chat_id: chatId,
        text: fallbackText,
        parse_mode: "HTML",
        disable_web_page_preview: false,
        reply_markup: replyMarkup,
      });
    }
    if (res?.ok) anySent = true;
    else lastErr = res?.description || "Telegram API error";
  }

  return { sent: anySent, error: lastErr };
}

export async function sendTestApprovalCard(env, settings) {
  const token = getPrimaryBotToken(env);
  const adminIds = parseAdminChatIds(settings, env);
  if (!token) throw Object.assign(new Error("توکن ربات تلگرام تنظیم نشده است."), { status: 400 });
  if (!adminIds.length) {
    throw Object.assign(
      new Error("ابتدا روی لینک اتصال ربات کلیک کنید و در تلگرام دکمه Start را بزنید تا چت شما متصل شود."),
      { status: 400 }
    );
  }

  const text = [
    `🧪 <b>تست اتصال امن ربات تایید سفارش آکادمی مثلب (v8.4)</b>`,
    ``,
    `✅ احراز هویت وبهوک با توکن مخفی ۲۵۶ بیتی و ضدبازپخش update_id فعال است.`,
    `برای تست کامل پاسخگویی، روی دکمه شیشه‌ای زیر ضربه بزنید:`,
  ].join("\n");

  const res = await tgBotApi(token, "sendMessage", {
    chat_id: adminIds[0],
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [[{ text: "✅ تست دکمه شیشه‌ای (کلیک کنید)", callback_data: "ord:test" }]],
    },
  });
  if (!res?.ok) {
    throw Object.assign(
      new Error(`ارسال پیام تست ناموفق بود: ${res?.description || "مطمئن شوید ربات را Start زده‌اید."}`),
      { status: 502 }
    );
  }
  return { sent: true, chat_id: adminIds[0] };
}

async function savePaymentSettingsJson(db, obj) {
  await db
    .prepare(
      `INSERT INTO site_settings (key, value_json, updated_at)
       VALUES ('payment_settings', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(JSON.stringify(obj))
    .run();
}

/**
 * Main handler for POST /api/telegram/webhook (Ultra-Hardened v8.4)
 */
export async function handleTelegramWebhookUpdate(request, env, db, ctx, meta) {
  const token = getPrimaryBotToken(env);
  if (!token) return new Response("Bot not configured", { status: 200 });

  const payInfo = await getPaymentSettings(db, env);
  const settings = payInfo.settings || {};

  // 1) Optional Strict Telegram Official IP Range Check (149.154.160.0/20 & 91.108.4.0/22)
  if (settings.tg_strict_ip_filter && meta.clientIp && !isTelegramOfficialIp(meta.clientIp)) {
    return new Response("Forbidden IP", { status: 403 });
  }

  // 2) Mandatory Constant-Time Secret Token Verification (X-Telegram-Bot-Api-Secret-Token)
  const expectedSecret = String(env.TG_WEBHOOK_SECRET || settings.tg_webhook_secret || "").trim();
  if (!expectedSecret) return new Response("Webhook secret not configured", { status: 403 });

  const providedSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
  if (!(await constantTimeSecretMatch(expectedSecret, providedSecret))) {
    return new Response("Forbidden", { status: 403 });
  }

  const update = await request.json().catch(() => null);
  if (!update || typeof update !== "object") return new Response("OK", { status: 200 });

  // 3) Atomic Idempotent update_id Deduplication (prevents Telegram retry double-processing)
  const updateId = Number(update.update_id || 0);
  if (Number.isInteger(updateId) && updateId > 0) {
    const ins = await db
      .prepare("INSERT OR IGNORE INTO tg_processed_updates (update_id) VALUES (?)")
      .bind(updateId)
      .run();
    if (Number(ins?.meta?.changes || 0) === 0) {
      return new Response("OK (Duplicate Ignored)", { status: 200 });
    }
  }

  // ---- A) INCOMING PRIVATE TEXT MESSAGES & ADMIN COMMANDS ----
  if (update.message && update.message.chat?.type === "private") {
    const msg = update.message;
    const chatId = String(msg.chat.id);
    const fromId = String(msg.from?.id || chatId);
    const text = String(msg.text || "").trim();

    // 1-Click Single-Use Pairing Command: `/start PAIR_XXXX`
    const pairMatch = text.match(/^\/(?:start|link)\s+(PAIR_[A-Z0-9]+)$/i);
    if (pairMatch && settings.tg_pair_code) {
      const providedCode = pairMatch[1].trim();
      if (await constantTimeSecretMatch(settings.tg_pair_code, providedCode)) {
        const updated = {
          ...settings,
          tg_admin_chat_id: chatId,
          tg_approval_enabled: true,
          card_to_card_enabled: true,
          tg_pair_code: generateTgPairCode(), // Immediately invalidate used code!
        };
        await savePaymentSettingsJson(db, updated);

        await tgBotApi(token, "sendMessage", {
          chat_id: chatId,
          text: [
            `✅ <b>تلگرام شما با امنیت کامل به سامانه فروش مثلب (v8.4) متصل شد!</b>`,
            ``,
            `🆔 شناسه ادمین قفل‌شده: <code>${chatId}</code>`,
            `🛡 لایه ضدتقلب، مبلغ یکتا، دسترسی موقت ۲۴ ساعته و Kill-Switch آماده به کار هستند.`,
            ``,
            `<b>دستورات سریع شما در این ربات:</b>`,
            `• /pending — مشاهده سفارش‌های موقت و در انتظار تایید`,
            `• /stats — آمار فروش، اعضا و فیش‌های مسدودشده`,
            `• <code>/unban 09123456789</code> — رفع مسدودیت یک شماره موبایل`,
            `• همچنین هر متن پیامک/اعلان واریز بانک را به اینجا بفرستید، سفارش هم‌مبلغش <b>خودکار تایید نهایی</b> می‌شود!`,
          ].join("\n"),
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [[{ text: "✅ تست دکمه شیشه‌ای", callback_data: "ord:test" }]],
          },
        });
        return new Response("OK", { status: 200 });
      }
    }

    // Authorized Admin Commands, Two-Way LiveChat Reply & Bank Text Reconciliation
    if (isAuthorizedAdminChat(chatId, settings, env) && isAuthorizedAdminChat(fromId, settings, env)) {
      // 1) Instant Two-Way LiveChat Reply via Swipe/Reply on any forwarded chat notification!
      if (msg.reply_to_message && text && !text.startsWith("/")) {
        const rep = await handleTelegramAdminChatReply(db, {
          replyToMsgId: Number(msg.reply_to_message.message_id || 0),
          replyToText: String(msg.reply_to_message.text || msg.reply_to_message.caption || ""),
          explicitShortCode: "",
          replyText: text,
          adminLabel: "پشتیبانی مثلب",
        });
        if (rep.matched) {
          await tgBotApi(token, "sendMessage", {
            chat_id: chatId,
            reply_to_message_id: msg.message_id,
            text: `✅ پاسخ شما برای <b>${escapeHtml(rep.visitor_name)}</b> (<code>${escapeHtml(rep.short_code)}</code>) در چت زنده سایت ارسال شد.`,
            parse_mode: "HTML",
          });
          return new Response("OK", { status: 200 });
        }
      }

      // 2) Direct `/reply CH-XXXXX <message>` command
      const directReplyMatch = text.match(/^\/reply\s+(CH[-_][A-Z0-9]{4,8})\s+([\s\S]+)$/i);
      if (directReplyMatch) {
        const rep = await handleTelegramAdminChatReply(db, {
          replyToMsgId: 0,
          replyToText: "",
          explicitShortCode: directReplyMatch[1],
          replyText: directReplyMatch[2],
          adminLabel: "پشتیبانی مثلب",
        });
        await tgBotApi(token, "sendMessage", {
          chat_id: chatId,
          text: rep.matched
            ? `✅ پاسخ برای <b>${escapeHtml(rep.visitor_name)}</b> (<code>${escapeHtml(rep.short_code)}</code>) در سایت نمایش داده شد.`
            : `❌ گفتگویی با کد <code>${escapeHtml(directReplyMatch[1])}</code> پیدا نشد.`,
          parse_mode: "HTML",
        });
        return new Response("OK", { status: 200 });
      }

      // 3) `/chats` command -> Lists active open live chats
      if (text === "/chats") {
        const { results } = await db
          .prepare(
            `SELECT short_code, visitor_name, visitor_phone, unread_admin, last_message_preview
             FROM chat_sessions WHERE status = 'open'
             ORDER BY unread_admin DESC, last_message_at DESC LIMIT 10`
          )
          .all();
        const rows = results || [];
        if (!rows.length) {
          await tgBotApi(token, "sendMessage", { chat_id: chatId, text: "✅ هیچ گفتگوی باز فعالی در چت سایت وجود ندارد." });
        } else {
          const lines = [`💬 <b>گفتگوهای باز چت زنده سایت:</b>`, ``];
          for (const r of rows) {
            const unread = Number(r.unread_admin || 0) > 0 ? ` 🔴 (${r.unread_admin} جدید)` : "";
            lines.push(`• <code>${escapeHtml(r.short_code)}</code> — <b>${escapeHtml(r.visitor_name)}</b> (<code>${escapeHtml(r.visitor_phone)}</code>)${unread}`);
            if (r.last_message_preview) lines.push(`  <i>«${escapeHtml(r.last_message_preview.slice(0, 70))}»</i>`);
          }
          lines.push(``, `برای پاسخ سریع: روی پیام دانش‌آموز Reply بزنید یا بنویسید: <code>/reply CH-XXXXX متن پاسخ</code>`);
          await tgBotApi(token, "sendMessage", { chat_id: chatId, text: lines.join("\n"), parse_mode: "HTML" });
        }
        return new Response("OK", { status: 200 });
      }
      if (text === "/pending") {
        const { results } = await db
          .prepare(
            `SELECT o.*, c.title AS course_title
             FROM payment_orders o
             LEFT JOIN courses c ON c.id = o.course_id
             WHERE o.status IN ('pending_review', 'provisional')
             ORDER BY o.created_at DESC LIMIT 8`
          )
          .all();
        const rows = results || [];
        if (!rows.length) {
          await tgBotApi(token, "sendMessage", {
            chat_id: chatId,
            text: "✅ هیچ سفارش موقت یا در انتظار تاییدی وجود ندارد.",
          });
        } else {
          for (const r of rows) {
            await sendOrderToAdminTelegram(env, db, { ...settings, tg_admin_chat_id: chatId, tg_approval_enabled: true }, r);
          }
        }
        return new Response("OK", { status: 200 });
      }

      if (text === "/stats") {
        const [stRes, ordRes, blRes] = await db.batch([
          db.prepare("SELECT COUNT(*) AS cnt FROM student_accounts"),
          db.prepare(
            `SELECT
               SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_cnt,
               SUM(CASE WHEN status = 'paid' THEN amount_toman ELSE 0 END) AS revenue,
               SUM(CASE WHEN status = 'provisional' THEN 1 ELSE 0 END) AS prov_cnt,
               SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) AS pend_cnt,
               SUM(CASE WHEN status = 'revoked_fraud' THEN 1 ELSE 0 END) AS fraud_cnt
             FROM payment_orders`
          ),
          db.prepare("SELECT COUNT(*) AS cnt FROM fraud_blacklist"),
        ]);
        const studentsCnt = Number(stRes.results?.[0]?.cnt || 0);
        const oStats = ordRes.results?.[0] || {};
        const blCnt = Number(blRes.results?.[0]?.cnt || 0);
        await tgBotApi(token, "sendMessage", {
          chat_id: chatId,
          text: [
            `📊 <b>آمار زنده آکادمی مثلب (v8.4)</b>`,
            ``,
            `👥 دانش‌آموزان عضو: <b>${studentsCnt}</b> نفر`,
            `✅ تایید نهایی‌شده: <b>${Number(oStats.paid_cnt || 0)}</b> سفارش`,
            `⚡ فعال موقت (نیازمند چک): <b>${Number(oStats.prov_cnt || 0)}</b> سفارش`,
            `⏳ قرنطینه / در انتظار: <b>${Number(oStats.pend_cnt || 0)}</b> سفارش`,
            `🚨 فیش جعلی مسدودشده: <b>${Number(oStats.fraud_cnt || 0)}</b> مورد (لیست سیاه: ${blCnt})`,
            `💰 مجموع فروش تاییدشده: <b>${escapeHtml(formatTomanFa(oStats.revenue || 0))}</b>`,
          ].join("\n"),
          parse_mode: "HTML",
        });
        return new Response("OK", { status: 200 });
      }

      const unbanMatch = text.match(/^\/unban\s+([0-9+\-\s۰-۹]{10,16})$/);
      if (unbanMatch) {
        const phone = normalizeIranPhone(unbanMatch[1]);
        await unbanStudentPhone(db, phone);
        await tgBotApi(token, "sendMessage", {
          chat_id: chatId,
          text: `✅ شماره <code>${escapeHtml(phone)}</code> از لیست سیاه ضدتقلب خارج و حسابش مجدداً فعال شد.`,
          parse_mode: "HTML",
        });
        return new Response("OK", { status: 200 });
      }

      if (text.startsWith("/start") || text === "/help") {
        await tgBotApi(token, "sendMessage", {
          chat_id: chatId,
          text: [
            `🛡 <b>مرکز فرماندهی امن مثلب (v8.4) آماده است.</b>`,
            ``,
            `• /pending — سفارش‌های موقت و در انتظار`,
            `• /chats — لیست گفتگوهای باز چت زنده سایت`,
            `• /stats — آمار فروش و امنیت`,
            `• <code>/unban 0912...</code> — رفع مسدودیت شماره`,
            `• <b>تایید خودکار با فوروارد متن بانک:</b> هر پیام واریز بلوبانک/بانک را به همینجا بفرستید تا سفارش هم‌مبلغش خودکار تایید نهایی شود.`,
          ].join("\n"),
          parse_mode: "HTML",
        });
        return new Response("OK", { status: 200 });
      }

      // Pure-Telegram Auto-Reconciliation: Admin forwarded/pasted a bank deposit text!
      const parsed = parseIranianBankDepositSms(text);
      if (parsed.isDeposit && parsed.candidateAmountsToman.length) {
        const placeholders = parsed.candidateAmountsToman.map(() => "?").join(",");
        const matchOrder = await db
          .prepare(
            `SELECT o.*, c.title AS course_title
             FROM payment_orders o
             LEFT JOIN courses c ON c.id = o.course_id
             WHERE o.status IN ('provisional', 'pending_review')
               AND (o.payable_amount_toman IN (${placeholders}) OR o.amount_toman IN (${placeholders}))
             ORDER BY o.created_at DESC LIMIT 1`
          )
          .bind(...parsed.candidateAmountsToman, ...parsed.candidateAmountsToman)
          .first();

        if (matchOrder) {
          const fulfilled =
            matchOrder.status === "provisional" && matchOrder.issued_code_id
              ? await upgradeProvisionalToFull(db, env, matchOrder, `TG-BANK-MATCH:${parsed.candidateAmountsToman[0]}`)
              : await fulfillPaidOrder(db, env, matchOrder, `TG-BANK-MATCH:${parsed.candidateAmountsToman[0]}`);

          await tgBotApi(token, "sendMessage", {
            chat_id: chatId,
            text: [
              `⚡ <b>تطبیق خودکار واریز بانکی موفق بود!</b>`,
              ``,
              `💰 مبلغ تشخیص‌داده‌شده: <b>${escapeHtml(formatTomanFa(parsed.candidateAmountsToman[0]))}</b>`,
              `🧾 سفارش: <code>${escapeHtml(matchOrder.order_code)}</code>`,
              `👤 دانش‌آموز: <b>${escapeHtml(matchOrder.student_name)}</b>`,
              `📚 دوره: <b>${escapeHtml(matchOrder.course_title || "")}</b>`,
              `🔑 کد اشتراک کامل: <code>${escapeHtml(fulfilled.issued_code_plain)}</code>`,
            ].join("\n"),
            parse_mode: "HTML",
          });
          ctx.waitUntil(
            recordAudit(db, {
              requestId: meta.requestId,
              actor: `tg:${fromId}`,
              action: "order.tg_bank_text_auto_matched",
              target: matchOrder.order_code,
              status: "success",
              ipHash: meta.ipHash,
              userAgent: meta.userAgent,
              meta: { amount_toman: parsed.candidateAmountsToman[0], code: fulfilled.issued_code_plain },
            })
          );
        } else {
          await tgBotApi(token, "sendMessage", {
            chat_id: chatId,
            text: `🔎 واریز <b>${escapeHtml(formatTomanFa(parsed.candidateAmountsToman[0]))}</b> از متن شما تشخیص داده شد، اما سفارش باز (موقت/در انتظار) با این مبلغ دقیق پیدا نشد.`,
            parse_mode: "HTML",
          });
        }
        return new Response("OK", { status: 200 });
      }

      return new Response("OK", { status: 200 });
    }

    await tgBotApi(token, "sendMessage", {
      chat_id: chatId,
      text: "این ربات اختصاصی سامانه مدیریت آکادمی ریاضی مثلب است.",
    });
    return new Response("OK", { status: 200 });
  }

  // ---- B) INLINE GLASS BUTTON CALLBACKS (ord:ok / ord:no / ord:ban / ord:test) ----
  if (update.callback_query) {
    const cq = update.callback_query;
    const cqId = String(cq.id || "");
    const data = String(cq.data || "");
    const fromId = String(cq.from?.id || "");
    const chatId = String(cq.message?.chat?.id || "");
    const messageId = cq.message?.message_id;
    const isMediaMsg = Boolean(cq.message?.photo || cq.message?.document);

    if (!isAuthorizedAdminChat(fromId, settings, env) || !isAuthorizedAdminChat(chatId, settings, env)) {
      await tgBotApi(token, "answerCallbackQuery", {
        callback_query_id: cqId,
        text: "⛔ شما مجوز مدیریت سفارش‌های مثلب را ندارید.",
        show_alert: true,
      });
      return new Response("OK", { status: 200 });
    }

    const editOriginalMessage = async (newHtml) => {
      if (!chatId || !messageId) return;
      if (isMediaMsg) {
        await tgBotApi(token, "editMessageCaption", {
          chat_id: chatId,
          message_id: messageId,
          caption: newHtml,
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: [] },
        });
      } else {
        await tgBotApi(token, "editMessageText", {
          chat_id: chatId,
          message_id: messageId,
          text: newHtml,
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: [] },
        });
      }
    };

    if (data === "ord:test") {
      await tgBotApi(token, "answerCallbackQuery", {
        callback_query_id: cqId,
        text: "✅ اتصال امن دوطرفه تلگرام و کلادفلر کاملاً سالم است!",
        show_alert: true,
      });
      await editOriginalMessage(
        `✅ <b>تست دکمه شیشه‌ای با موفقیت انجام شد!</b>\nتمامی لایه‌های امنیتی (Secret Token، ضدبازپخش update_id و لیست سیاه ضدتقلب) فعال هستند.`
      );
      return new Response("OK", { status: 200 });
    }

    const chatCloseMatch = data.match(/^chat:close:(CH-[A-Z0-9]{4,8})$/i);
    if (chatCloseMatch) {
      const scode = chatCloseMatch[1].toUpperCase();
      await db
        .prepare("UPDATE chat_sessions SET status = 'closed', unread_admin = 0 WHERE short_code = ?")
        .bind(scode)
        .run();
      await tgBotApi(token, "answerCallbackQuery", {
        callback_query_id: cqId,
        text: `🔒 گفتگوی ${scode} بسته شد.`,
        show_alert: false,
      });
      await editOriginalMessage(`🔒 <b>گفتگوی چت زنده <code>${escapeHtml(scode)}</code> بسته شد.</b>`);
      return new Response("OK", { status: 200 });
    }

    const match = data.match(/^ord:(ok|no|ban):([A-Za-z0-9_-]{4,40})$/);
    if (!match) {
      await tgBotApi(token, "answerCallbackQuery", { callback_query_id: cqId, text: "عملیات نامعتبر" });
      return new Response("OK", { status: 200 });
    }

    const action = match[1];
    const orderCode = match[2];

    const orderRow = await db
      .prepare(
        `SELECT o.*, c.title AS course_title
         FROM payment_orders o
         LEFT JOIN courses c ON c.id = o.course_id
         WHERE o.order_code = ?`
      )
      .bind(orderCode)
      .first();

    if (!orderRow) {
      await tgBotApi(token, "answerCallbackQuery", {
        callback_query_id: cqId,
        text: "سفارش در دیتابیس پیدا نشد.",
        show_alert: true,
      });
      return new Response("OK", { status: 200 });
    }

    const baseSummary = [
      `📚 دوره: <b>${escapeHtml(orderRow.course_title || "")}</b>`,
      `👤 دانش‌آموز: <b>${escapeHtml(orderRow.student_name)}</b> (<code>${escapeHtml(orderRow.student_phone)}</code>)`,
      `💰 مبلغ: <b>${escapeHtml(formatTomanFa(orderRow.payable_amount_toman || orderRow.amount_toman))}</b>`,
      `🧾 کد سفارش: <code>${escapeHtml(orderRow.order_code)}</code>`,
    ].join("\n");

    if (action === "ok") {
      try {
        const fulfilled =
          orderRow.status === "provisional" && orderRow.issued_code_id
            ? await upgradeProvisionalToFull(db, env, orderRow, `TG-ADMIN:${fromId}`)
            : await fulfillPaidOrder(db, env, orderRow, `TG-ADMIN:${fromId}`);
        await tgBotApi(token, "answerCallbackQuery", {
          callback_query_id: cqId,
          text: fulfilled.already_fulfilled
            ? `قبلاً تایید شده! کد: ${fulfilled.issued_code_plain}`
            : `✅ تایید نهایی شد! کد اشتراک: ${fulfilled.issued_code_plain}`,
          show_alert: false,
        });
        await editOriginalMessage(
          `${baseSummary}\n\n━━━━━━━━━━\n✅ <b>تایید نهایی شد از طریق تلگرام</b>\n🔑 کد اشتراک کامل: <code>${escapeHtml(fulfilled.issued_code_plain)}</code>\n⚡ دسترسی کامل دانش‌آموز فعال است.`
        );
        ctx.waitUntil(
          recordAudit(db, {
            requestId: meta.requestId,
            actor: `tg:${fromId}`,
            action: "order.approve_telegram",
            target: orderRow.order_code,
            status: "success",
            ipHash: meta.ipHash,
            userAgent: meta.userAgent,
            meta: { code: fulfilled.issued_code_plain },
          })
        );
      } catch (err) {
        await tgBotApi(token, "answerCallbackQuery", {
          callback_query_id: cqId,
          text: `خطا: ${String(err?.message || "نامشخص").slice(0, 160)}`,
          show_alert: true,
        });
      }
      return new Response("OK", { status: 200 });
    }

    if (action === "no") {
      if (orderRow.status === "paid") {
        await tgBotApi(token, "answerCallbackQuery", {
          callback_query_id: cqId,
          text: "این سفارش قبلاً تایید نهایی شده و قابل رد نیست.",
          show_alert: true,
        });
        return new Response("OK", { status: 200 });
      }
      if (orderRow.status === "provisional") {
        await killSwitchFraudOrder(db, orderRow, { banUser: false });
      } else {
        await db
          .prepare("UPDATE payment_orders SET status = 'rejected' WHERE id = ? AND status != 'paid'")
          .bind(orderRow.id)
          .run();
      }
      await tgBotApi(token, "answerCallbackQuery", {
        callback_query_id: cqId,
        text: "❌ سفارش رد شد.",
        show_alert: false,
      });
      await editOriginalMessage(`${baseSummary}\n\n━━━━━━━━━━\n❌ <b>این سفارش توسط مدرس رد شد.</b>`);
      ctx.waitUntil(
        recordAudit(db, {
          requestId: meta.requestId,
          actor: `tg:${fromId}`,
          action: "order.reject_telegram",
          target: orderRow.order_code,
          status: "success",
          ipHash: meta.ipHash,
          userAgent: meta.userAgent,
        })
      );
      return new Response("OK", { status: 200 });
    }

    if (action === "ban") {
      await killSwitchFraudOrder(db, orderRow, { banUser: true });
      await tgBotApi(token, "answerCallbackQuery", {
        callback_query_id: cqId,
        text: "🚨 کد ابطال شد، دستگاه‌ها پاک شدند و موبایل + IP به لیست سیاه رفتند!",
        show_alert: true,
      });
      await editOriginalMessage(
        `${baseSummary}\n\n━━━━━━━━━━\n🚨 <b>فیش جعلی — ابطال فوری + بن دائمی انجام شد!</b>\n• کد اشتراک فوراً باطل و پخش ویدیو قطع شد.\n• حساب کاربر مسدود و موبایل + IP به لیست سیاه ضدتقلب اضافه شدند.\n• برای رفع اشتباهی: <code>/unban ${escapeHtml(orderRow.student_phone)}</code>`
      );
      ctx.waitUntil(
        recordAudit(db, {
          requestId: meta.requestId,
          actor: `tg:${fromId}`,
          action: "order.fraud_killswitch_telegram",
          target: orderRow.order_code,
          status: "success",
          ipHash: meta.ipHash,
          userAgent: meta.userAgent,
        })
      );
      return new Response("OK", { status: 200 });
    }
  }

  return new Response("OK", { status: 200 });
}
