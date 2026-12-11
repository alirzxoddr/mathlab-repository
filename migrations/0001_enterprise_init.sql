-- MATHLAB Enterprise Edge v5 — Video Vault & Sharded 100GB/mo Architecture
-- Cloudflare D1 (SQLite) Schema

CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    negative_marking INTEGER NOT NULL DEFAULT 1,
    tags_json TEXT NOT NULL DEFAULT '[]',
    questions_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS submissions (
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
);

CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    topic TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    video_url TEXT NOT NULL DEFAULT '',
    vault_video_id TEXT,
    is_locked INTEGER NOT NULL DEFAULT 0,
    pdf_url TEXT,
    duration_label TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS media_files (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    folder TEXT NOT NULL DEFAULT 'handouts',
    provider TEXT NOT NULL,
    bucket TEXT NOT NULL,
    object_key TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    url TEXT NOT NULL,
    upload_month TEXT NOT NULL DEFAULT (strftime('%Y-%m', 'now')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Encrypted HLS Video Vault (AES-128 keys are envelope-encrypted with AES-256-GCM at rest!)
CREATE TABLE IF NOT EXISTS video_vault (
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
);

-- Student Access Codes / Licenses (Controls who can decrypt locked videos)
CREATE TABLE IF NOT EXISTS access_codes (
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
);

-- Bound Devices per License (Prevents sharing one access code in Telegram groups!)
CREATE TABLE IF NOT EXISTS license_devices (
    id TEXT PRIMARY KEY,
    license_id TEXT NOT NULL,
    device_hash TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE(license_id, device_hash),
    FOREIGN KEY (license_id) REFERENCES access_codes(id) ON DELETE CASCADE
);

-- Monthly Upload Bandwidth/Volume Accounting (Enforces configurable 100 GB/month cap across all shards)
CREATE TABLE IF NOT EXISTS monthly_upload_ledger (
    month_key TEXT PRIMARY KEY,
    uploaded_bytes INTEGER NOT NULL DEFAULT 0,
    video_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS owner_sessions (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    refresh_hash TEXT UNIQUE NOT NULL,
    ip_hash TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    revoked INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL,
    blocked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_logs (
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
);

CREATE INDEX IF NOT EXISTS idx_exams_created ON exams (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_exam_pct ON submissions (exam_id, percentage DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_created ON submissions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lessons_topic_created ON lessons (topic, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_created ON media_files (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vault_status_created ON video_vault (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vault_month ON video_vault (upload_month);
CREATE INDEX IF NOT EXISTS idx_access_codes_active ON access_codes (revoked, expires_at);
CREATE INDEX IF NOT EXISTS idx_license_devices_lic ON license_devices (license_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON owner_sessions (username, revoked, expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
