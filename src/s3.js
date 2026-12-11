/**
 * MATHLAB Enterprise Edge v4.1 — Zero-Dep AWS SigV4 Multi-Cloud Pool + Multipart Upload Engine
 * Supports:
 *  - Backblaze B2 (10 GB free forever, no card)
 *  - ArvanCloud Object Storage (5 GB free, 20 GB traffic, fast in Iran)
 *  - Cloudflare R2 (10 GB/mo free, zero egress)
 *  - Custom S3 slots (S3_EXTRA_* + EXTRA_S3_NODES_JSON for unlimited horizontal pool expansion)
 *  - Full S3 Multipart Upload lifecycle (CreateMultipartUpload, Presigned UploadPart, CompleteMultipartUpload, AbortMultipartUpload)
 *    allowing reliable 300 MB -> 5 GB browser-direct video uploads with 0 MB Worker RAM consumption!
 */

const enc = new TextEncoder();
const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

function toHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(data) {
  if (!data || (typeof data === "string" && data.length === 0) || data.byteLength === 0) {
    return EMPTY_SHA256;
  }
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  return toHex(await crypto.subtle.digest("SHA-256", bytes));
}

async function hmacRaw(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    typeof keyBytes === "string" ? enc.encode(keyBytes) : keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

async function getSigningKey(secretKey, dateStamp, region, service = "s3") {
  const kDate = await hmacRaw("AWS4" + secretKey, dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, service);
  return hmacRaw(kService, "aws4_request");
}

function encodeRfc3986(str) {
  return encodeURIComponent(String(str)).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

function encodeS3Path(path) {
  return path.split("/").map((seg) => encodeRfc3986(seg)).join("/");
}

/**
 * AWS SigV4 requires strict ASCII code-point sorting (NOT localeCompare!)
 */
function buildCanonicalQuery(entries) {
  return entries
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v ?? "")])
    .sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

export function sanitizeFilename(name) {
  const base = (name || "file.bin").split(/[\\/]/).pop() || "file.bin";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file.bin";
}

export function buildObjectKey(folder, filename) {
  const cleanFolder = (folder || "handouts").replace(/[^a-zA-Z0-9_-]/g, "") || "handouts";
  const now = new Date();
  const ym = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const uid = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  return `${cleanFolder}/${ym}/${uid}_${sanitizeFilename(filename)}`;
}

export function getStorageNodes(env) {
  const nodes = [];

  if (env.R2_ENDPOINT_URL && env.R2_BUCKET && env.R2_ACCESS_KEY && env.R2_SECRET_KEY) {
    nodes.push({
      name: "cloudflare_r2",
      provider: "Cloudflare R2 (Zero Egress)",
      endpointUrl: env.R2_ENDPOINT_URL.replace(/\/+$/, ""),
      bucket: env.R2_BUCKET.trim(),
      accessKey: env.R2_ACCESS_KEY.trim(),
      secretKey: env.R2_SECRET_KEY.trim(),
      region: "auto",
      publicBaseUrl: (env.R2_PUBLIC_URL || "").replace(/\/+$/, ""),
      quotaGb: Number(env.R2_QUOTA_GB || 10),
      priority: 1,
    });
  }

  if (env.OCI_ENDPOINT_URL && env.OCI_BUCKET && env.OCI_ACCESS_KEY && env.OCI_SECRET_KEY) {
    nodes.push({
      name: "oracle_oci",
      provider: "Oracle OCI (20GB + 10TB Egress)",
      endpointUrl: env.OCI_ENDPOINT_URL.replace(/\/+$/, ""),
      bucket: env.OCI_BUCKET.trim(),
      accessKey: env.OCI_ACCESS_KEY.trim(),
      secretKey: env.OCI_SECRET_KEY.trim(),
      region: (env.OCI_REGION || "eu-frankfurt-1").trim(),
      publicBaseUrl: (env.OCI_PUBLIC_URL || "").replace(/\/+$/, ""),
      quotaGb: Number(env.OCI_QUOTA_GB || 20),
      priority: 2,
    });
  }

  if (env.B2_ENDPOINT_URL && env.B2_BUCKET && env.B2_KEY_ID && env.B2_APP_KEY) {
    nodes.push({
      name: "backblaze_b2",
      provider: "Backblaze B2 (10GB Free)",
      endpointUrl: env.B2_ENDPOINT_URL.replace(/\/+$/, ""),
      bucket: env.B2_BUCKET.trim(),
      accessKey: env.B2_KEY_ID.trim(),
      secretKey: env.B2_APP_KEY.trim(),
      region: (env.B2_REGION || "us-west-004").trim(),
      publicBaseUrl: (env.B2_PUBLIC_URL || "").replace(/\/+$/, ""),
      quotaGb: Number(env.B2_QUOTA_GB || 10),
      priority: 2,
    });
  }

  if (env.ARVAN_ENDPOINT_URL && env.ARVAN_BUCKET && env.ARVAN_ACCESS_KEY && env.ARVAN_SECRET_KEY) {
    nodes.push({
      name: "arvan_s3",
      provider: "ArvanCloud S3 (Iran Fast)",
      endpointUrl: env.ARVAN_ENDPOINT_URL.replace(/\/+$/, ""),
      bucket: env.ARVAN_BUCKET.trim(),
      accessKey: env.ARVAN_ACCESS_KEY.trim(),
      secretKey: env.ARVAN_SECRET_KEY.trim(),
      region: (env.ARVAN_REGION || "ir-thr-at1").trim(),
      publicBaseUrl: (env.ARVAN_PUBLIC_URL || "").replace(/\/+$/, ""),
      quotaGb: Number(env.ARVAN_QUOTA_GB || 5),
      priority: 3,
    });
  }

  if (env.S3_EXTRA_ENDPOINT_URL && env.S3_EXTRA_BUCKET && env.S3_EXTRA_ACCESS_KEY && env.S3_EXTRA_SECRET_KEY) {
    nodes.push({
      name: "extra_s3",
      provider: env.S3_EXTRA_NAME || "Custom S3",
      endpointUrl: env.S3_EXTRA_ENDPOINT_URL.replace(/\/+$/, ""),
      bucket: env.S3_EXTRA_BUCKET.trim(),
      accessKey: env.S3_EXTRA_ACCESS_KEY.trim(),
      secretKey: env.S3_EXTRA_SECRET_KEY.trim(),
      region: (env.S3_EXTRA_REGION || "us-east-1").trim(),
      publicBaseUrl: (env.S3_EXTRA_PUBLIC_URL || "").replace(/\/+$/, ""),
      quotaGb: Number(env.S3_EXTRA_QUOTA_GB || 10),
      priority: 4,
    });
  }

  // Unlimited dynamic S3 pool via JSON array secret (EXTRA_S3_NODES_JSON)
  if (env.EXTRA_S3_NODES_JSON) {
    try {
      const extra = JSON.parse(env.EXTRA_S3_NODES_JSON);
      if (Array.isArray(extra)) {
        extra.forEach((item, idx) => {
          if (item && item.endpointUrl && item.bucket && item.accessKey && item.secretKey) {
            nodes.push({
              name: String(item.name || `pool_node_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "_"),
              provider: String(item.provider || "Pool S3 Node"),
              endpointUrl: String(item.endpointUrl).replace(/\/+$/, ""),
              bucket: String(item.bucket).trim(),
              accessKey: String(item.accessKey).trim(),
              secretKey: String(item.secretKey).trim(),
              region: String(item.region || "us-east-1").trim(),
              publicBaseUrl: String(item.publicBaseUrl || "").replace(/\/+$/, ""),
              quotaGb: Number(item.quotaGb || 10),
              priority: Number(item.priority || 10 + idx),
            });
          }
        });
      }
    } catch {}
  }

  return nodes.sort((a, b) => a.priority - b.priority);
}

/**
 * Picks requested node or automatically chooses the highest-priority node that can fit incomingBytes (<95% quota).
 */
export function selectBestNode(nodes, usageByBucket, incomingBytes = 0, preferredName = "") {
  if (!nodes.length) return null;
  if (preferredName) {
    const exact = nodes.find((n) => n.name === preferredName);
    if (exact) return exact;
  }
  for (const n of nodes) {
    const used = Number(usageByBucket?.[n.bucket]?.usedBytes || 0);
    const limit = n.quotaGb * 1024 * 1024 * 1024 * 0.95;
    if (used + incomingBytes <= limit) return n;
  }
  // Fallback: pick node with largest remaining free bytes
  return [...nodes].sort((a, b) => {
    const freeA = a.quotaGb * 1024 ** 3 - Number(usageByBucket?.[a.bucket]?.usedBytes || 0);
    const freeB = b.quotaGb * 1024 ** 3 - Number(usageByBucket?.[b.bucket]?.usedBytes || 0);
    return freeB - freeA;
  })[0];
}

/**
 * Generic AWS SigV4 signed request helper for server-to-S3 API calls.
 */
async function signedS3Fetch(node, method, objectKey, queryEntries = [], body = "", contentType = "") {
  const endpoint = new URL(node.endpointUrl);
  const host = endpoint.host;
  const canonicalUri = `/${encodeRfc3986(node.bucket)}/${encodeS3Path(objectKey)}`;
  const canonicalQuery = buildCanonicalQuery(queryEntries);
  const { amzDate, dateStamp } = formatAmzDate();
  const scope = `${dateStamp}/${node.region}/s3/aws4_request`;
  const payloadHash = await sha256Hex(body);

  const headerPairs = [];
  if (contentType) headerPairs.push(["content-type", contentType]);
  headerPairs.push(["host", host]);
  headerPairs.push(["x-amz-content-sha256", payloadHash]);
  headerPairs.push(["x-amz-date", amzDate]);
  headerPairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = headerPairs.map(([k]) => k).join(";");

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSigningKey(node.secretKey, dateStamp, node.region, "s3");
  const signature = toHex(await hmacRaw(signingKey, stringToSign));

  const authHeader =
    `AWS4-HMAC-SHA256 Credential=${node.accessKey}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authHeader,
  };
  if (contentType) headers["Content-Type"] = contentType;

  const fullUrl = canonicalQuery
    ? `${endpoint.origin}${canonicalUri}?${canonicalQuery}`
    : `${endpoint.origin}${canonicalUri}`;

  return fetch(fullUrl, {
    method: method.toUpperCase(),
    headers,
    body: method.toUpperCase() === "GET" || method.toUpperCase() === "DELETE" ? undefined : body,
  });
}

/**
 * Generates an AWS SigV4 presigned URL (GET, PUT, or UploadPart with extra query params).
 * Only signs the `host` header so browsers never fail with Content-Type signature mismatches.
 */
export async function presignS3Url(node, method, objectKey, expiresSeconds = 3600, extraQuery = []) {
  const endpoint = new URL(node.endpointUrl);
  const host = endpoint.host;
  const canonicalUri = `/${encodeRfc3986(node.bucket)}/${encodeS3Path(objectKey)}`;
  const { amzDate, dateStamp } = formatAmzDate();
  const scope = `${dateStamp}/${node.region}/s3/aws4_request`;

  const queryEntries = [
    ...extraQuery,
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${node.accessKey}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(Math.min(604800, Math.max(60, expiresSeconds)))],
    ["X-Amz-SignedHeaders", "host"],
  ];

  const sortedQuery = buildCanonicalQuery(queryEntries);

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    sortedQuery,
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSigningKey(node.secretKey, dateStamp, node.region, "s3");
  const signature = toHex(await hmacRaw(signingKey, stringToSign));

  return `${endpoint.origin}${canonicalUri}?${sortedQuery}&X-Amz-Signature=${signature}`;
}

export async function buildPublicOrSignedUrl(node, objectKey) {
  if (node.publicBaseUrl) {
    return `${node.publicBaseUrl}/${encodeS3Path(objectKey)}`;
  }
  return presignS3Url(node, "GET", objectKey, 604800);
}

/**
 * Small direct upload via Worker (<= 15 MB)
 */
export async function putObjectToS3(node, objectKey, bodyBytes, contentType = "application/octet-stream") {
  const res = await signedS3Fetch(node, "PUT", objectKey, [], bodyBytes, contentType);
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`S3 upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  return {
    node: node.name,
    provider: node.provider,
    bucket: node.bucket,
    object_key: objectKey,
    size_bytes: bodyBytes.byteLength,
    content_type: contentType,
    url: await buildPublicOrSignedUrl(node, objectKey),
  };
}

// ==================== S3 MULTIPART UPLOAD ENGINE (300 MB -> 5 GB+) ====================

export async function createMultipartUpload(node, objectKey, contentType = "video/mp4") {
  const res = await signedS3Fetch(
    node,
    "POST",
    objectKey,
    [["uploads", ""]],
    "",
    contentType || "application/octet-stream"
  );
  const xml = await res.text().catch(() => "");
  if (!res.ok) {
    throw new Error(`CreateMultipartUpload failed (${res.status}): ${xml.slice(0, 240)}`);
  }
  const match = xml.match(/<UploadId>([^<]+)<\/UploadId>/);
  if (!match) {
    throw new Error(`CreateMultipartUpload returned no UploadId: ${xml.slice(0, 240)}`);
  }
  return match[1].trim();
}

export async function presignMultipartPartUrl(node, objectKey, uploadId, partNumber, expiresSeconds = 3600) {
  return presignS3Url(node, "PUT", objectKey, expiresSeconds, [
    ["partNumber", String(partNumber)],
    ["uploadId", String(uploadId)],
  ]);
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function completeMultipartUpload(node, objectKey, uploadId, parts) {
  const sorted = [...parts]
    .map((p) => ({
      partNumber: Number(p.partNumber || p.PartNumber),
      etag: String(p.etag || p.ETag || "").trim(),
    }))
    .filter((p) => Number.isInteger(p.partNumber) && p.partNumber >= 1 && p.etag.length > 0)
    .sort((a, b) => a.partNumber - b.partNumber);

  if (!sorted.length) {
    throw new Error('لیست قطعات آپلودشده (ETag) خالی است. تنظیم ExposeHeaders: ["ETag"] در CORS باکت را بررسی کنید.');
  }

  const partsXml = sorted
    .map((p) => {
      const quoted = p.etag.startsWith('"') ? p.etag : `"${p.etag}"`;
      return `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${escapeXml(quoted)}</ETag></Part>`;
    })
    .join("");

  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUpload xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${partsXml}</CompleteMultipartUpload>`;
  const res = await signedS3Fetch(
    node,
    "POST",
    objectKey,
    [["uploadId", String(uploadId)]],
    xmlBody,
    "application/xml"
  );
  const respXml = await res.text().catch(() => "");

  // Per AWS S3 spec, CompleteMultipartUpload can embed <Error> inside an HTTP 200 OK body!
  if (!res.ok || /<Error>/i.test(respXml)) {
    throw new Error(`CompleteMultipartUpload failed (${res.status}): ${respXml.slice(0, 260)}`);
  }

  return {
    node: node.name,
    provider: node.provider,
    bucket: node.bucket,
    object_key: objectKey,
    url: await buildPublicOrSignedUrl(node, objectKey),
  };
}

export async function abortMultipartUpload(node, objectKey, uploadId) {
  const res = await signedS3Fetch(node, "DELETE", objectKey, [["uploadId", String(uploadId)]]);
  return res.ok;
}


/**
 * High-speed batch AWS SigV4 presigner: derives & imports the signing key ONCE,
 * enabling signing 150+ HLS encrypted .ts segment URLs in ~1-2ms CPU (safe for Free Workers!).
 */
export async function presignS3UrlBatch(node, method, objectKeys, expiresSeconds = 1200) {
  if (!objectKeys.length) return [];
  const endpoint = new URL(node.endpointUrl);
  const host = endpoint.host;
  const { amzDate, dateStamp } = formatAmzDate();
  const scope = `${dateStamp}/${node.region}/s3/aws4_request`;
  const expStr = String(Math.min(604800, Math.max(60, expiresSeconds)));
  const verb = method.toUpperCase();

  const sortedQuery = buildCanonicalQuery([
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${node.accessKey}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", expStr],
    ["X-Amz-SignedHeaders", "host"],
  ]);

  const rawSigningKey = await getSigningKey(node.secretKey, dateStamp, node.region, "s3");
  const hmacKey = await crypto.subtle.importKey(
    "raw",
    rawSigningKey,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const bucketSeg = encodeRfc3986(node.bucket);
  return Promise.all(
    objectKeys.map(async (objectKey) => {
      const canonicalUri = `/${bucketSeg}/${encodeS3Path(objectKey)}`;
      const canonicalRequest = [
        verb,
        canonicalUri,
        sortedQuery,
        `host:${host}\n`,
        "host",
        "UNSIGNED-PAYLOAD",
      ].join("\n");
      const stringToSign = [
        "AWS4-HMAC-SHA256",
        amzDate,
        scope,
        await sha256Hex(canonicalRequest),
      ].join("\n");
      const sigBuf = await crypto.subtle.sign("HMAC", hmacKey, enc.encode(stringToSign));
      const signature = toHex(sigBuf);
      return `${endpoint.origin}${canonicalUri}?${sortedQuery}&X-Amz-Signature=${signature}`;
    })
  );
}
