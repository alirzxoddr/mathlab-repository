/**
 * MATHLAB v7 — Zero-Signup Encrypted Telegram Vault Engine
 * Uses your existing Telegram account (1 Bot + 1 Private Channel) as an unlimited
 * encrypted ciphertext backend — ZERO external cloud signups, ZERO credit cards, ZERO hardware!
 *
 * Security Guarantees:
 *  - Only AES-128-CBC ciphertext (.ts) is stored in your private Telegram channel.
 *  - Bot tokens NEVER leave Cloudflare Workers (browsers only ever hit same-origin Worker URLs).
 *  - Enforces Telegram Bot API limits cleanly (<= 18 MB per chunk, < 20 MB getFile cap).
 */

const FILE_PATH_CACHE = new Map(); // file_id -> { path, exp }
const FILE_PATH_TTL_MS = 45 * 60 * 1000; // 45 min (Telegram getFile links last >= 60 min)
export const TG_MAX_CHUNK_BYTES = 18 * 1024 * 1024; // Safe ceiling under 20 MB getFile limit

export function getTelegramConfig(env) {
  const rawTokens = String(env.TG_BOT_TOKENS || env.TG_BOT_TOKEN || "").trim();
  const tokens = rawTokens
    .split(/[,\n]+/)
    .map((t) => t.trim())
    .filter((t) => t.includes(":"));
  const channelId = String(env.TG_CHANNEL_ID || "").trim();
  return {
    enabled: tokens.length > 0 && channelId.length > 0,
    tokens,
    channelId,
  };
}

function pickBotToken(tokens, seed = 0) {
  if (!tokens.length) throw new Error("توکن ربات تلگرام (TG_BOT_TOKEN) تنظیم نشده است.");
  return tokens[Math.abs(Number(seed) || 0) % tokens.length];
}

/**
 * Uploads one encrypted chunk or PDF/image (<= 18 MB) to the private Telegram storage channel.
 */
export async function uploadBlobToTelegram(env, bytes, filename, caption = "", tokenSeed = 0) {
  const cfg = getTelegramConfig(env);
  if (!cfg.enabled) {
    throw Object.assign(
      new Error("فضای تلگرام تنظیم نشده است (TG_BOT_TOKEN و TG_CHANNEL_ID را در Cloudflare Secrets وارد کنید)."),
      { status: 400 }
    );
  }
  if (bytes.byteLength > TG_MAX_CHUNK_BYTES) {
    throw Object.assign(
      new Error("حجم هر قطعه در فضای تلگرام نباید بیش از ۱۸ مگابایت باشد (محدودیت getFile تلگرام ۲۰ مگابایت است)."),
      { status: 413 }
    );
  }

  const token = pickBotToken(cfg.tokens, tokenSeed);
  const form = new FormData();
  form.append("chat_id", cfg.channelId);
  form.append("disable_notification", "true");
  if (caption) form.append("caption", String(caption).slice(0, 900));
  form.append("document", new Blob([bytes], { type: "application/octet-stream" }), filename);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));

  if (res.status === 429 || data?.error_code === 429) {
    const retryAfter = Math.max(2, Number(data?.parameters?.retry_after || 5));
    throw Object.assign(
      new Error(`محدودیت سرعت تلگرام؛ ${retryAfter} ثانیه صبر و تلاش مجدد خودکار.`),
      { status: 429, retryAfter }
    );
  }
  if (!res.ok || !data?.ok || !data?.result?.document?.file_id) {
    throw Object.assign(
      new Error(`خطای آپلود در تلگرام: ${data?.description || res.status}`),
      { status: 502 }
    );
  }

  return {
    file_id: data.result.document.file_id,
    file_unique_id: data.result.document.file_unique_id || "",
    message_id: Number(data.result.message_id || 0),
    size_bytes: Number(data.result.document.file_size || bytes.byteLength),
    token_index: Math.abs(Number(tokenSeed) || 0) % cfg.tokens.length,
  };
}

/**
 * Resolves a Telegram file_id to a fresh file_path (cached in Worker isolate for 45 min)
 * and streams the raw bytes directly back to the caller with ZERO RAM buffering.
 */
export async function streamFileFromTelegram(env, fileId, tokenIndex = 0, contentType = "video/mp2t") {
  const cfg = getTelegramConfig(env);
  if (!cfg.enabled) {
    return new Response("Telegram vault not configured", { status: 503 });
  }

  const token = pickBotToken(cfg.tokens, tokenIndex);
  const now = Date.now();
  let filePath = "";
  const cached = FILE_PATH_CACHE.get(fileId);
  if (cached && cached.exp > now) {
    filePath = cached.path;
  } else {
    const metaRes = await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`
    );
    const meta = await metaRes.json().catch(() => ({}));
    if (!metaRes.ok || !meta?.ok || !meta?.result?.file_path) {
      return new Response(`Telegram getFile failed: ${meta?.description || metaRes.status}`, {
        status: 502,
      });
    }
    filePath = meta.result.file_path;
    if (FILE_PATH_CACHE.size > 4000) FILE_PATH_CACHE.clear();
    FILE_PATH_CACHE.set(fileId, { path: filePath, exp: now + FILE_PATH_TTL_MS });
  }

  const fileRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
  if (!fileRes.ok) {
    // Evict stale cached path and retry once
    FILE_PATH_CACHE.delete(fileId);
    const retryMeta = await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`
    ).then((r) => r.json().catch(() => ({})));
    if (!retryMeta?.ok || !retryMeta?.result?.file_path) {
      return new Response("Telegram segment temporarily unavailable", { status: 502 });
    }
    const retryRes = await fetch(`https://api.telegram.org/file/bot${token}/${retryMeta.result.file_path}`);
    if (!retryRes.ok) {
      return new Response("Telegram stream failed", { status: 502 });
    }
    return new Response(retryRes.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store, private",
      },
    });
  }

  const headers = new Headers({
    "Content-Type": contentType,
    "Cache-Control": "no-store, private",
  });
  const cl = fileRes.headers.get("Content-Length");
  if (cl) headers.set("Content-Length", cl);

  return new Response(fileRes.body, {
    status: 200,
    headers,
  });
}

/**
 * Deletes uploaded messages from the private Telegram channel when a video is removed.
 */
export async function deleteTelegramMessages(env, messageIds, maxCount = 35) {
  const cfg = getTelegramConfig(env);
  if (!cfg.enabled || !messageIds.length) return { deleted: 0, remaining: messageIds.length };

  const token = pickBotToken(cfg.tokens, 0);
  const slice = messageIds.filter((id) => Number(id) > 0).slice(0, maxCount);
  let deleted = 0;

  for (let i = 0; i < slice.length; i += 8) {
    const batch = slice.slice(i, i + 8);
    const resList = await Promise.all(
      batch.map((msgId) =>
        fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: cfg.channelId, message_id: msgId }),
        })
          .then((r) => r.ok)
          .catch(() => false)
      )
    );
    deleted += resList.filter(Boolean).length;
  }

  return { deleted, remaining: Math.max(0, messageIds.length - slice.length) };
}
