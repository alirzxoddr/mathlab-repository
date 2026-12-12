/**
 * MATHLAB Enterprise Edge v5 — Encrypted Video Vault & Edge KMS
 * Security Architecture:
 *  1. Envelope Encryption (AES-256-GCM): 16-byte video AES-128 keys are encrypted at rest in D1
 *     using a key derived from VAULT_MASTER_KEY / JWT_SECRET.
 *  2. Student License Binding: Access codes are stored as SHA-256 hashes (never plaintext) and
 *     bound to max_devices distinct browsers via HttpOnly; Secure; SameSite=Strict `ml_student` cookie.
 *  3. Session-Bound Playback Tokens: Short-lived (15-min) HMAC tokens tied to (videoId, licenseId, deviceHash).
 *     Copied .m3u8 or /key links fail with 403 in any other browser or VLC/IDM!
 *  4. Dynamic HLS Manifest Rewriting: Rewrites #EXT-X-KEY to same-origin Edge KMS and every encrypted
 *     .ts segment to either a fast direct public URL (ciphertext only!) or a short-lived SigV4 URL.
 */

import { parseCookies, sha256Hex } from "./auth.js";
import { buildPublicOrSignedUrl, presignS3UrlBatch } from "./s3.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

export const STUDENT_COOKIE = "ml_student";
const STUDENT_COOKIE_TTL = 60 * 60 * 24 * 30; // 30 days
const PLAYBACK_TOKEN_TTL = 60 * 15; // 15 minutes

function toHex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function fromHex(hex) {
  const clean = String(hex || "").trim().replace(/^0x/i, "");
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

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

function getVaultMasterSecret(env) {
  return (
    env.VAULT_MASTER_KEY ||
    env.JWT_SECRET ||
    env.ADMIN_PASSWORD ||
    "mathlab-vault-v5-default-master"
  );
}

async function deriveAesGcmKey(env) {
  const raw = await crypto.subtle.digest(
    "SHA-256",
    enc.encode(`mathlab-kek-v5::${getVaultMasterSecret(env)}`)
  );
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function importVaultHmacKey(env) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(`mathlab-playback-hmac-v5::${getVaultMasterSecret(env)}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Envelope-encrypts a 16-byte HLS AES-128 key (hex) using AES-256-GCM before storing in D1.
 */
export async function encryptVideoKeyForStorage(env, aes128Hex) {
  const rawKey = fromHex(aes128Hex);
  if (rawKey.byteLength !== 16) {
    throw new Error("کلید AES-128 باید دقیقاً ۱۶ بایت (۳۲ کاراکتر هگز) باشد.");
  }
  const kek = await deriveAesGcmKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, kek, rawKey);
  return `${toHex(iv)}:${toHex(ct)}`;
}

/**
 * Decrypts the envelope-encrypted HLS AES-128 key from D1 into raw 16 bytes for the player.
 */
export async function decryptVideoKeyFromStorage(env, storedValue) {
  const parts = String(storedValue || "").split(":");
  if (parts.length !== 2) throw new Error("Corrupted encrypted video key");
  const iv = fromHex(parts[0]);
  const ct = fromHex(parts[1]);
  const kek = await deriveAesGcmKey(env);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, kek, ct);
  return new Uint8Array(pt);
}

/**
 * Generates a human-friendly access code like MLAB-7K4P-9X2M-3Q8N
 */
export function generateAccessCode() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let raw = "";
  for (let i = 0; i < 12; i++) raw += alphabet[bytes[i] % alphabet.length];
  return `MLAB-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function normalizeAccessCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

export async function hashAccessCode(env, code) {
  const norm = normalizeAccessCode(code);
  return sha256Hex(`mlab-license-v5::${getVaultMasterSecret(env)}::${norm}`);
}

export function buildStudentCookie(token, isSecure) {
  const parts = [
    `${STUDENT_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${STUDENT_COOKIE_TTL}`,
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearStudentCookie(isSecure) {
  const parts = [`${STUDENT_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export async function signTokenPayload(env, payloadObj) {
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payloadObj)));
  const key = await importVaultHmacKey(env);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyTokenPayload(env, token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await importVaultHmacKey(env);
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigB64),
      enc.encode(payloadB64)
    );
    if (!ok) return null;
    const data = JSON.parse(dec.decode(fromBase64Url(payloadB64)));
    if (!data.exp || Number(data.exp) < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function createStudentSessionCookieValue(env, { licenseId, studentName, codePreview, deviceHash, scope }) {
  const now = Math.floor(Date.now() / 1000);
  return signTokenPayload(env, {
    typ: "student",
    lid: licenseId,
    name: studentName,
    cp: codePreview,
    dev: deviceHash,
    scope: scope || "*",
    iat: now,
    exp: now + STUDENT_COOKIE_TTL,
  });
}

export async function verifyStudentSession(request, env, db) {
  const cookies = parseCookies(request);
  const raw = cookies[STUDENT_COOKIE];
  if (!raw) return null;
  const payload = await verifyTokenPayload(env, raw);
  if (!payload || payload.typ !== "student" || !payload.lid) return null;

  const now = Math.floor(Date.now() / 1000);
  const lic = await db
    .prepare(
      "SELECT id, student_name, code_preview, allowed_scope, revoked, expires_at FROM access_codes WHERE id = ?"
    )
    .bind(payload.lid)
    .first();

  if (!lic || Number(lic.revoked) === 1 || Number(lic.expires_at) < now) {
    return null;
  }

  return {
    license_id: lic.id,
    student_name: lic.student_name,
    code_preview: lic.code_preview,
    allowed_scope: lic.allowed_scope || "*",
    device_hash: payload.dev,
    expires_at: Number(lic.expires_at),
  };
}

export function isScopeEntitled(allowedScope, videoTopic, videoId) {
  const sc = String(allowedScope || "*").trim();
  if (sc === "*" || sc.toLowerCase() === "all") return true;
  const items = sc
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return (
    items.includes(String(videoId || "").toLowerCase()) ||
    items.includes(String(videoTopic || "").toLowerCase())
  );
}

export async function createPlaybackToken(env, { videoId, actorType, actorId, deviceHash, watermarkText }) {
  const now = Math.floor(Date.now() / 1000);
  return signTokenPayload(env, {
    typ: "play",
    vid: videoId,
    at: actorType, // "owner" or "student"
    aid: actorId,
    dev: deviceHash,
    wm: watermarkText,
    iat: now,
    exp: now + PLAYBACK_TOKEN_TTL,
  });
}

export async function verifyPlaybackToken(env, token, expectedVideoId) {
  const payload = await verifyTokenPayload(env, token);
  if (!payload || payload.typ !== "play") return null;
  if (expectedVideoId && payload.vid !== expectedVideoId) return null;
  return payload;
}

/**
 * Generates an HLS VOD .m3u8 manifest on the fly:
 *  - Points #EXT-X-KEY to same-origin Edge KMS (/api/vault/videos/:id/key?pt=...)
 *  - Rewrites every encrypted .ts segment to either Public URL (0ms CPU, still AES-128 ciphertext!)
 *    or batched short-lived SigV4 presigned GET URLs for private buckets.
 */
export async function buildEncryptedHlsPlaylist(origin, videoRow, nodesOrNode, playbackToken) {
  const segments = JSON.parse(videoRow.segments_json || "[]");
  if (!Array.isArray(segments) || !segments.length) {
    throw new Error("ویدیو هنوز سگمنت‌های HLS ندارد.");
  }

  const keyUri = `${origin}/api/vault/videos/${encodeURIComponent(videoRow.id)}/key?pt=${encodeURIComponent(
    playbackToken
  )}`;
  const ivHex = String(videoRow.aes_iv_hex || "").replace(/^0x/i, "");
  const targetDur = Math.max(2, Math.ceil(Number(videoRow.target_duration || 12)));

  // Zero-Signup Telegram Encrypted Vault branch: streams ciphertext via same-origin Worker (zero bot-token leak!)
  if (videoRow.storage_node === "telegram_vault") {
    const lines = [
      "#EXTM3U",
      "#EXT-X-VERSION:3",
      `#EXT-X-TARGETDURATION:${targetDur}`,
      "#EXT-X-MEDIA-SEQUENCE:0",
      "#EXT-X-PLAYLIST-TYPE:VOD",
      `#EXT-X-KEY:METHOD=AES-128,URI="${keyUri}",IV=0x${ivHex}`,
    ];
    for (let i = 0; i < segments.length; i++) {
      const dur = Number(segments[i].duration || targetDur).toFixed(3);
      lines.push(`#EXTINF:${dur},`);
      lines.push(
        `${origin}/api/vault/videos/${encodeURIComponent(videoRow.id)}/tg-seg/${i}?pt=${encodeURIComponent(
          playbackToken
        )}`
      );
    }
    lines.push("#EXT-X-ENDLIST");
    return lines.join("\n") + "\n";
  }

  // Normalize node lookup map (supports both single-shard AND cross-shard floating_mesh videos!)
  const nodeList = Array.isArray(nodesOrNode) ? nodesOrNode : [nodesOrNode].filter(Boolean);
  const nodeMap = new Map(nodeList.map((n) => [n.name, n]));
  const fallbackNode = nodeMap.get(videoRow.storage_node) || nodeList[0];

  // Group segment indices by target shard so each shard only derives its SigV4 key ONCE (~1ms CPU)
  const grouped = new Map();
  for (let i = 0; i < segments.length; i++) {
    const segNodeName = segments[i].node || videoRow.storage_node;
    const targetNode = nodeMap.get(segNodeName) || fallbackNode;
    if (!targetNode) throw new Error(`شارد ذخیره‌سازی (${segNodeName}) متصل نیست.`);
    if (!grouped.has(targetNode.name)) grouped.set(targetNode.name, { node: targetNode, items: [] });
    grouped.get(targetNode.name).items.push({ index: i, key: `${videoRow.object_prefix}/${segments[i].name}` });
  }

  const segmentUrls = new Array(segments.length);
  await Promise.all(
    Array.from(grouped.values()).map(async ({ node, items }) => {
      if (node.publicBaseUrl) {
        const urls = await Promise.all(items.map((it) => buildPublicOrSignedUrl(node, it.key)));
        items.forEach((it, idx) => {
          segmentUrls[it.index] = urls[idx];
        });
      } else {
        const urls = await presignS3UrlBatch(
          node,
          "GET",
          items.map((it) => it.key),
          1200
        );
        items.forEach((it, idx) => {
          segmentUrls[it.index] = urls[idx];
        });
      }
    })
  );

  const lines = [
    "#EXTM3U",
    "#EXT-X-VERSION:3",
    `#EXT-X-TARGETDURATION:${targetDur}`,
    "#EXT-X-MEDIA-SEQUENCE:0",
    "#EXT-X-PLAYLIST-TYPE:VOD",
    `#EXT-X-KEY:METHOD=AES-128,URI="${keyUri}",IV=0x${ivHex}`,
  ];

  for (let i = 0; i < segments.length; i++) {
    const dur = Number(segments[i].duration || targetDur).toFixed(3);
    lines.push(`#EXTINF:${dur},`);
    lines.push(segmentUrls[i]);
  }
  lines.push("#EXT-X-ENDLIST");
  return lines.join("\n") + "\n";
}

/**
 * Tracks monthly upload quota (default 100 GB/month, configurable via MONTHLY_UPLOAD_QUOTA_GB).
 */
export function getMonthlyQuotaBytes(env) {
  const gb = Math.max(1, Number(env.MONTHLY_UPLOAD_QUOTA_GB || 100));
  return {
    quotaGb: gb,
    quotaBytes: Math.floor(gb * 1024 * 1024 * 1024),
  };
}

export function getCurrentMonthKey() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getMonthlyUploadUsage(db, env, monthKey = getCurrentMonthKey()) {
  const { quotaGb, quotaBytes } = getMonthlyQuotaBytes(env);
  const row = await db
    .prepare("SELECT uploaded_bytes, video_count FROM monthly_upload_ledger WHERE month_key = ?")
    .bind(monthKey)
    .first();
  const usedBytes = Number(row?.uploaded_bytes || 0);
  const videoCount = Number(row?.video_count || 0);
  return {
    month: monthKey,
    quota_gb: quotaGb,
    used_bytes: usedBytes,
    used_gb: Math.round((usedBytes / (1024 ** 3)) * 1000) / 1000,
    remaining_gb: Math.max(0, Math.round(((quotaBytes - usedBytes) / (1024 ** 3)) * 1000) / 1000),
    usage_percent: Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10),
    video_count: videoCount,
    quota_bytes: quotaBytes,
  };
}

export async function addMonthlyUploadUsage(db, addedBytes, videoDelta = 0, monthKey = getCurrentMonthKey()) {
  await db
    .prepare(
      `INSERT INTO monthly_upload_ledger (month_key, uploaded_bytes, video_count, updated_at)
       VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(month_key) DO UPDATE SET
         uploaded_bytes = uploaded_bytes + excluded.uploaded_bytes,
         video_count = video_count + excluded.video_count,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
    )
    .bind(monthKey, Math.max(0, Math.floor(addedBytes)), Math.max(0, Math.floor(videoDelta)))
    .run();
}
