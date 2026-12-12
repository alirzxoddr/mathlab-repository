/**
 * MATHLAB v8.5 — Native Live Support Chat, Smart Concierge & Two-Way Telegram Bridge
 * -----------------------------------------------------------------------------------------
 * Zero third-party scripts (No Raychat / Goftino bloat or monthly fees):
 *  - Ultra-fast delta cursor polling (`WHERE session_id = ? AND id > ?`) -> 0-1 D1 rows scanned!
 *  - Signed per-session visitor token (`X-Chat-Token`) stored as SHA-256 hash in D1.
 *  - Auto-recognizes logged-in MATHLAB students (zero friction!) & validates Iranian mobile for guests.
 *  - Instant Two-Way Telegram Bridge: Student messages appear in your private Telegram bot with
 *    `#CH_XXXX` tag; simply SWIPE/REPLY in Telegram to send a live reply directly to the site!
 */

import { sha256Hex } from "./auth.js";
import { getTelegramConfig } from "./telegram.js";
import { parseAdminChatIds, tgBotApi } from "./tg_orders.js";

export const CHAT_SETTINGS_DEFAULTS = {
  chat_enabled: true,
  chat_online: true,
  chat_title: "پشتیبانی مثلب",
  chat_subtitle: "پاسخگوی آنی سوالات شما هستیم",
  chat_welcome: "سلام! 👋 به پشتیبانی هوشمند آکادمی ریاضی مثلب خوش آمدی. از منوی زیر موضوع مورد نظرت رو انتخاب کن یا مستقیم با ما گفتگو کن:",
  chat_offline_note: "در حال حاضر پشتیبان آفلاین است؛ پیامت را بنویس تا بلافاصله پس از آنلاین شدن (و در تلگرام مدرس) پاسخ بدهیم.",
  chat_faq_items: [
    {
      id: "faq_schedule",
      label: "📅 برنامه آزمون‌ها و بودجه‌بندی جدید",
      reply: "آزمون‌های مبحثی و جامع مثلب مطابق آخرین بودجه‌بندی کنکور برگزار می‌شوند. از تب «آزمون‌های آنلاین» می‌تونی رایگان شرکت کنی و بلافاصله کارنامه مبحثی و تراز تخمینی بگیری!",
      action_tab: "exams",
      action_label: "ورود به بخش آزمون‌ها",
    },
    {
      id: "faq_channel",
      label: "📣 عضویت در کانال تلگرام مثلب",
      reply: "تمام جزوه‌های رایگان، تحلیل سوالات کنکور و اطلاعیه‌های کلاسی در کانال رسمی مثلب (mathxlabb@) منتشر می‌شه.",
      action_url: "https://t.me/mathxlabb",
      action_label: "باز کردن کانال تلگرام مثلب",
    },
  ],
};

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function generateChatToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return (
    "mlchat_" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function generateChatShortCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  let out = "CH-";
  for (let i = 0; i < 5; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export async function hashChatToken(env, rawToken) {
  const secret = env.JWT_SECRET || env.VAULT_MASTER_KEY || env.ADMIN_PASSWORD || "mlab-chat-v85";
  return sha256Hex(`mlab-chat-tok-v85::${secret}::${String(rawToken || "").trim()}`);
}

export async function getChatSettings(db) {
  let stored = {};
  try {
    const row = await db
      .prepare("SELECT value_json FROM site_settings WHERE key = 'chat_settings'")
      .first();
    if (row?.value_json) stored = JSON.parse(row.value_json);
  } catch {}
  const cfg = { ...CHAT_SETTINGS_DEFAULTS, ...stored };
  if (!Array.isArray(cfg.chat_faq_items)) cfg.chat_faq_items = CHAT_SETTINGS_DEFAULTS.chat_faq_items;
  return cfg;
}

export async function saveChatSettings(db, body) {
  const cleanFaqs = Array.isArray(body.chat_faq_items)
    ? body.chat_faq_items
        .slice(0, 10)
        .map((it, idx) => ({
          id: String(it?.id || `faq_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || `faq_${idx + 1}`,
          label: String(it?.label || "").trim().slice(0, 80),
          reply: String(it?.reply || "").trim().slice(0, 800),
          action_tab: ["home", "exams", "lessons", "account"].includes(it?.action_tab) ? it.action_tab : "",
          action_url: /^https?:\/\//i.test(String(it?.action_url || "")) ? String(it.action_url).trim().slice(0, 240) : "",
          action_label: String(it?.action_label || "").trim().slice(0, 50),
        }))
        .filter((it) => it.label.length >= 2 && it.reply.length >= 2)
    : CHAT_SETTINGS_DEFAULTS.chat_faq_items;

  const clean = {
    chat_enabled: body.chat_enabled !== false,
    chat_online: body.chat_online !== false,
    chat_title: String(body.chat_title || CHAT_SETTINGS_DEFAULTS.chat_title).trim().slice(0, 60) || CHAT_SETTINGS_DEFAULTS.chat_title,
    chat_subtitle: String(body.chat_subtitle || CHAT_SETTINGS_DEFAULTS.chat_subtitle).trim().slice(0, 90) || CHAT_SETTINGS_DEFAULTS.chat_subtitle,
    chat_welcome: String(body.chat_welcome || CHAT_SETTINGS_DEFAULTS.chat_welcome).trim().slice(0, 500) || CHAT_SETTINGS_DEFAULTS.chat_welcome,
    chat_offline_note: String(body.chat_offline_note || CHAT_SETTINGS_DEFAULTS.chat_offline_note).trim().slice(0, 400),
    chat_faq_items: cleanFaqs,
  };

  await db
    .prepare(
      `INSERT INTO site_settings (key, value_json, updated_at)
       VALUES ('chat_settings', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(JSON.stringify(clean))
    .run();

  return clean;
}

/**
 * Authenticates a visitor's chat session via `X-Chat-Token` header or logged-in `user` ownership.
 */
export async function verifyVisitorChatSession(request, env, db, loggedUser = null) {
  const token = String(request.headers.get("X-Chat-Token") || "").trim();
  if (token.length >= 16) {
    const tokenHash = await hashChatToken(env, token);
    const row = await db
      .prepare("SELECT * FROM chat_sessions WHERE session_token_hash = ? LIMIT 1")
      .bind(tokenHash)
      .first();
    if (row) return row;
  }
  if (loggedUser?.id) {
    const row = await db
      .prepare("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY last_message_at DESC LIMIT 1")
      .bind(loggedUser.id)
      .first();
    if (row) return row;
  }
  return null;
}

/**
 * Forwards an incoming website chat message to the teacher's Telegram with `#CH_XXXXX` tag
 * and returns the Telegram `message_id` so swiping/replying in Telegram routes right back!
 */
export async function pushChatMessageToAdminTelegram(env, db, paySettings, session, msgBody, attachmentUrl = "") {
  const tgCfg = getTelegramConfig(env);
  const token = tgCfg.tokens.length ? tgCfg.tokens[0] : "";
  const adminIds = parseAdminChatIds(paySettings, env);
  if (!token || !adminIds.length) return { sent: false, tgMsgId: 0 };

  const tag = `#${String(session.short_code || "CH").replace("-", "_")}`;
  const html = [
    `💬 <b>پیام جدید در چت آنلاین سایت مثلب</b>  <code>${escapeHtml(tag)}</code>`,
    ``,
    `👤 نام: <b>${escapeHtml(session.visitor_name)}</b>`,
    `📱 موبایل: <code>${escapeHtml(session.visitor_phone)}</code>`,
    `🏷 موضوع: ${escapeHtml(session.topic || "پشتیبانی آنلاین")}`,
    `━━━━━━━━━━`,
    msgBody ? escapeHtml(msgBody) : "<i>(تصویر پیوست شده)</i>",
    `━━━━━━━━━━`,
    `↩️ <i>برای پاسخ مستقیم به سایت، روی همین پیام Reply بزنید و جوابتان را بنویسید.</i>`,
  ].join("\n");

  const replyMarkup = {
    inline_keyboard: [
      [{ text: "🔒 بستن این گفتگو", callback_data: `chat:close:${session.short_code}` }],
    ],
  };

  let firstMsgId = 0;
  let anySent = false;

  for (const chatId of adminIds) {
    let res = null;
    if (attachmentUrl) {
      res = await tgBotApi(token, "sendPhoto", {
        chat_id: chatId,
        photo: attachmentUrl,
        caption: html,
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      });
    }
    if (!res || !res.ok) {
      const fullText = attachmentUrl
        ? `${html}\n\n🖼 <a href="${escapeHtml(attachmentUrl)}">مشاهده تصویر پیوست</a>`
        : html;
      res = await tgBotApi(token, "sendMessage", {
        chat_id: chatId,
        text: fullText,
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      });
    }
    if (res?.ok) {
      anySent = true;
      if (!firstMsgId && res.result?.message_id) firstMsgId = Number(res.result.message_id);
    }
  }

  return { sent: anySent, tgMsgId: firstMsgId };
}

/**
 * Handles an admin reply originating from Telegram (either via Swipe/Reply on a chat card
 * OR via `/reply CH-XXXXX <text>`).
 */
export async function handleTelegramAdminChatReply(db, { replyToMsgId, replyToText, explicitShortCode, replyText, adminLabel }) {
  let session = null;

  if (explicitShortCode) {
    const cleanCode = String(explicitShortCode).trim().toUpperCase().replace("_", "-");
    session = await db
      .prepare("SELECT * FROM chat_sessions WHERE short_code = ? LIMIT 1")
      .bind(cleanCode)
      .first();
  }

  if (!session && Number(replyToMsgId) > 0) {
    const msgRow = await db
      .prepare("SELECT session_id FROM chat_messages WHERE tg_msg_id = ? LIMIT 1")
      .bind(Number(replyToMsgId))
      .first();
    if (msgRow?.session_id) {
      session = await db
        .prepare("SELECT * FROM chat_sessions WHERE id = ? LIMIT 1")
        .bind(msgRow.session_id)
        .first();
    }
  }

  if (!session && replyToText) {
    const tagMatch = String(replyToText).match(/#(CH[_-][A-Z0-9]{4,8})/i);
    if (tagMatch) {
      const code = tagMatch[1].toUpperCase().replace("_", "-");
      session = await db
        .prepare("SELECT * FROM chat_sessions WHERE short_code = ? LIMIT 1")
        .bind(code)
        .first();
    }
  }

  if (!session) return { matched: false };

  const cleanBody = String(replyText || "").trim().slice(0, 2000);
  if (!cleanBody) return { matched: false };

  const nowIso = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO chat_messages (session_id, sender, sender_name, body, attachment_url, tg_msg_id, created_at)
         VALUES (?, 'admin', ?, ?, '', 0, ?)`
      )
      .bind(session.id, adminLabel || "پشتیبانی مثلب", cleanBody, nowIso),
    db
      .prepare(
        `UPDATE chat_sessions
         SET status = 'open',
             unread_admin = 0,
             unread_visitor = unread_visitor + 1,
             last_message_preview = ?,
             last_message_at = ?
         WHERE id = ?`
      )
      .bind(cleanBody.slice(0, 120), nowIso, session.id),
  ]);

  return {
    matched: true,
    session_id: session.id,
    short_code: session.short_code,
    visitor_name: session.visitor_name,
  };
}
