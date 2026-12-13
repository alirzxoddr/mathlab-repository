/**
 * ============================================================================
 * MATHLAB v9.0 — Super Growth, Learning & Viral Engine
 * ============================================================================
 * 100% Native Cloudflare Workers + D1 + Web Crypto (Zero npm dependencies).
 *
 * Modules included:
 *   1. Smart Mistake Notebook with Spaced Repetition (دفترچه غلط هوشمند)
 *   2. Ghost Duel 1v1 + Math Elo Rating + Daily Challenge & Streak (دوئل روح و چالش روزانه)
 *   3. Interactive Video Checkpoints (توقف تعاملی وسط ویدیوها)
 *   4. Exam Time-Trap Analytics (نقشه تله‌های زمانی کارنامه)
 *   5. Referral System + Credit Wallet + Auto Commission (دعوت دوستان و کیف پول)
 *   6. 2-Minute Level Placement Test (تست تعیین سطح ۲ دقیقه‌ای بدون ثبت‌نام)
 *   7. Weekly Automated Telegram Progress Reports via Cron Trigger (گزارش هفتگی تلگرام)
 *   8. Web Push Subscriptions Registry (اعلان‌های تحت وب PWA)
 */

let _v90SchemaReady = false;

// ============================================================================
// 1. Built-in Calibrated Konkoor Math Question Bank (Fallback & Placement)
// ============================================================================

const PLACEMENT_QUESTIONS = [
  {
    id: 'pl_1',
    topic: 'تابع',
    difficulty: 1,
    text: 'اگر f(x) = 2x - 3 و g(x) = x² + 1 باشد، مقدار (f o g)(2) کدام است؟',
    options: ['5', '7', '9', '11'],
    correct_index: 1,
    explanation: 'ابتدا g(2) = 2² + 1 = 5 و سپس f(5) = 2(5) - 3 = 7.',
  },
  {
    id: 'pl_2',
    topic: 'حد و پیوستگی',
    difficulty: 2,
    text: 'مقدار حد (x² - 9) / (x - 3) وقتی x به سمت 3 میل می‌کند کدام است؟',
    options: ['0', '3', '6', '9'],
    correct_index: 2,
    explanation: 'با تجزیه صورت به (x-3)(x+3) و ساده کردن (x-3)، حاصل برابر 3 + 3 = 6 است.',
  },
  {
    id: 'pl_3',
    topic: 'مشتق',
    difficulty: 2,
    text: 'شیب خط مماس بر نمودار y = x³ - 4x + 1 در نقطه‌ای به طول x = 2 کدام است؟',
    options: ['4', '6', '8', '10'],
    correct_index: 2,
    explanation: "مشتق تابع y' = 3x² - 4 است. در x = 2 داریم: 3(4) - 4 = 8.",
  },
  {
    id: 'pl_4',
    topic: 'مثلثات',
    difficulty: 3,
    text: 'اگر sin(x) = 3/5 و زاویه x در ربع دوم باشد، مقدار cos(2x) کدام است؟',
    options: ['7/25', '-7/25', '24/25', '-24/25'],
    correct_index: 0,
    explanation: 'از رابطه cos(2x) = 1 - 2sin²(x) داریم: 1 - 2(9/25) = 7/25.',
  },
  {
    id: 'pl_5',
    topic: 'احتمال و شمارش',
    difficulty: 3,
    text: 'در پرتاب هم‌زمان دو تاس سالم، احتمال آنکه مجموع دو عدد ظاهر شده برابر 8 باشد کدام است؟',
    options: ['4/36', '5/36', '6/36', '7/36'],
    correct_index: 1,
    explanation: 'حالت‌های مطلوب: (2,6), (3,5), (4,4), (5,3), (6,2) یعنی 5 حالت از 36 حالت.',
  },
];

const BUILTIN_ARENA_BANK = [
  ...PLACEMENT_QUESTIONS,
  {
    id: 'ar_6',
    topic: 'معادله و نامعادله',
    difficulty: 2,
    text: 'مجموع ریشه‌های معادله 2x² - 10x + 7 = 0 کدام است؟',
    options: ['5', '-5', '7/2', '10'],
    correct_index: 0,
    explanation: 'مجموع ریشه‌ها برابر -b/a = 10/2 = 5 است.',
  },
  {
    id: 'ar_7',
    topic: 'لگاریتم و نمایی',
    difficulty: 2,
    text: 'مقدار log₂(32) + log₃(27) کدام است؟',
    options: ['6', '7', '8', '9'],
    correct_index: 2,
    explanation: 'log₂(2⁵) = 5 و log₃(3³) = 3؛ پس جمع آن‌ها برابر 8 است.',
  },
  {
    id: 'ar_8',
    topic: 'دنباله و الگو',
    difficulty: 2,
    text: 'در یک دنباله حسابی جمله اول 4 و قدر نسبت 3 است. جمله دهم کدام است؟',
    options: ['28', '31', '34', '37'],
    correct_index: 1,
    explanation: 'a₁₀ = a₁ + 9d = 4 + 9(3) = 31.',
  },
  {
    id: 'ar_9',
    topic: 'مشتق',
    difficulty: 3,
    text: 'طول نقطه اکسترمم نسبی تابع f(x) = x² - 6x + 11 کدام است؟',
    options: ['2', '3', '-3', '6'],
    correct_index: 1,
    explanation: "f'(x) = 2x - 6 = 0 => x = 3.",
  },
  {
    id: 'ar_10',
    topic: 'تابع',
    difficulty: 2,
    text: 'دامنه تابع f(x) = √(4 - x) کدام بازه است؟',
    options: ['x >= 4', 'x <= 4', 'x > 4', 'همه اعداد حقیقی'],
    correct_index: 1,
    explanation: 'عبارت زیر رادیکال باید نامنفی باشد: 4 - x >= 0 => x <= 4.',
  },
  {
    id: 'ar_11',
    topic: 'هندسه تحلیلی',
    difficulty: 2,
    text: 'فاصله دو نقطه A(1, 2) و B(4, 6) چقدر است؟',
    options: ['4', '5', '6', '7'],
    correct_index: 1,
    explanation: '√((4-1)² + (6-2)²) = √(9 + 16) = √25 = 5.',
  },
  {
    id: 'ar_12',
    topic: 'مثلثات',
    difficulty: 2,
    text: 'مقدار sin(π/6) + cos(π/3) کدام است؟',
    options: ['1/2', '√3/2', '1', '√2'],
    correct_index: 2,
    explanation: 'sin(30°) = 1/2 و cos(60°) = 1/2؛ پس مجموع برابر 1 است.',
  },
];

// ============================================================================
// 2. Utilities
// ============================================================================

function safeParse(str, fb) {
  try {
    return JSON.parse(str);
  } catch {
    return fb;
  }
}

function getIranDateKey(date = new Date()) {
  // Shift UTC by +3:30 for Iran Standard Time day boundary
  const ist = new Date(date.getTime() + 210 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function getPrevIranDateKey(date = new Date()) {
  return getIranDateKey(new Date(date.getTime() - 86400 * 1000));
}

function getEloTier(rating) {
  const r = Number(rating || 1200);
  if (r >= 1700) return { name: 'استاد مثلب', badge: '👑', color: '#7c3aed' };
  if (r >= 1500) return { name: 'پلاتینیوم', badge: '💎', color: '#0284c7' };
  if (r >= 1350) return { name: 'طلایی', badge: '🥇', color: '#d97706' };
  if (r >= 1220) return { name: 'نقره‌ای', badge: '🥈', color: '#475569' };
  return { name: 'برنزی', badge: '🥉', color: '#b45309' };
}

function generateReferralCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  let out = 'ML';
  for (let i = 0; i < buf.length; i++) out += chars[buf[i] % chars.length];
  return out;
}

function seededShuffle(arr, seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const j = Math.abs(h) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function getPrimaryBotToken(env) {
  const multi = String(env.TG_BOT_TOKENS || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  if (multi.length > 0) return multi[0];
  return String(env.TG_BOT_TOKEN || '').trim();
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function sendTgMsg(botToken, chatId, htmlText) {
  if (!botToken || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: htmlText, parse_mode: 'HTML' }),
    });
    const d = await res.json().catch(() => ({}));
    return Boolean(res.ok && d.ok);
  } catch {
    return false;
  }
}

// ============================================================================
// 3. D1 Schema Bootstrap (v9.0)
// ============================================================================

export async function ensureV90Schema(db) {
  if (_v90SchemaReady || !db) return;

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS mistake_notebook (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        question_key TEXT NOT NULL,
        exam_id TEXT NOT NULL DEFAULT '',
        topic TEXT NOT NULL DEFAULT 'عمومی',
        question_text TEXT NOT NULL,
        options_json TEXT NOT NULL DEFAULT '[]',
        correct_index INTEGER NOT NULL DEFAULT 0,
        explanation TEXT NOT NULL DEFAULT '',
        reason_tag TEXT NOT NULL DEFAULT '',
        streak_correct INTEGER NOT NULL DEFAULT 0,
        next_review_at INTEGER NOT NULL,
        last_reviewed_at INTEGER NOT NULL DEFAULT 0,
        mastered INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(user_id, question_key)
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_mistakes_user_due ON mistake_notebook (user_id, mastered, next_review_at)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS student_elo (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        rating INTEGER NOT NULL DEFAULT 1200,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        current_streak INTEGER NOT NULL DEFAULT 0,
        best_streak INTEGER NOT NULL DEFAULT 0,
        last_daily_date TEXT NOT NULL DEFAULT '',
        total_duels INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_elo_rating ON student_elo (rating DESC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS ghost_runs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        elo_at_run INTEGER NOT NULL DEFAULT 1200,
        mode TEXT NOT NULL DEFAULT 'duel',
        day_key TEXT NOT NULL DEFAULT '',
        question_ids_json TEXT NOT NULL DEFAULT '[]',
        timeline_json TEXT NOT NULL DEFAULT '[]',
        score INTEGER NOT NULL DEFAULT 0,
        total_questions INTEGER NOT NULL DEFAULT 5,
        total_ms INTEGER NOT NULL DEFAULT 60000,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_ghost_mode_day ON ghost_runs (mode, day_key, score DESC, total_ms ASC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS video_checkpoints (
        id TEXT PRIMARY KEY,
        video_id TEXT NOT NULL,
        time_seconds INTEGER NOT NULL,
        question_text TEXT NOT NULL,
        options_json TEXT NOT NULL DEFAULT '[]',
        correct_index INTEGER NOT NULL DEFAULT 0,
        explanation TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_vcp_video_time ON video_checkpoints (video_id, time_seconds ASC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS exam_time_traps (
        id TEXT PRIMARY KEY,
        submission_id TEXT NOT NULL DEFAULT '',
        user_id TEXT NOT NULL,
        exam_id TEXT NOT NULL,
        exam_title TEXT NOT NULL DEFAULT '',
        traps_json TEXT NOT NULL DEFAULT '[]',
        summary_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_timetraps_user ON exam_time_traps (user_id, created_at DESC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS student_referrals (
        user_id TEXT PRIMARY KEY,
        referral_code TEXT UNIQUE NOT NULL,
        referred_by_user_id TEXT,
        first_purchase_rewarded INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_referrals_by ON student_referrals (referred_by_user_id)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS student_wallets (
        user_id TEXT PRIMARY KEY,
        balance_toman INTEGER NOT NULL DEFAULT 0,
        total_earned_toman INTEGER NOT NULL DEFAULT 0,
        total_spent_toman INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount_toman INTEGER NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        ref_order_code TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions (user_id, created_at DESC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        endpoint TEXT UNIQUE NOT NULL,
        p256dh TEXT NOT NULL DEFAULT '',
        auth TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS placement_results (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        level_label TEXT NOT NULL,
        score_pct REAL NOT NULL,
        weak_topics_json TEXT NOT NULL DEFAULT '[]',
        recommended_course_ids_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
  ]);

  _v90SchemaReady = true;
}

// ============================================================================
// 4. Hooks Called from worker.js (Register, Exam Submit, Checkout, Fulfillment)
// ============================================================================

async function ensureStudentReferralRow(db, userId) {
  const existing = await db
    .prepare(`SELECT * FROM student_referrals WHERE user_id = ? LIMIT 1`)
    .bind(userId)
    .first();
  if (existing) return existing;

  for (let i = 0; i < 5; i++) {
    const code = generateReferralCode();
    try {
      await db
        .prepare(`INSERT INTO student_referrals (user_id, referral_code) VALUES (?, ?)`)
        .bind(userId, code)
        .run();
      return { user_id: userId, referral_code: code, referred_by_user_id: null, first_purchase_rewarded: 0 };
    } catch {}
  }
  return await db.prepare(`SELECT * FROM student_referrals WHERE user_id = ? LIMIT 1`).bind(userId).first();
}

export async function recordReferralOnRegister(db, newUserId, rawRefCode) {
  await ensureV90Schema(db);
  const myRow = await ensureStudentReferralRow(db, newUserId);
  const cleanCode = String(rawRefCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode || myRow?.referred_by_user_id) return { linked: false };

  const referrer = await db
    .prepare(`SELECT user_id FROM student_referrals WHERE referral_code = ? LIMIT 1`)
    .bind(cleanCode)
    .first();

  if (!referrer || referrer.user_id === newUserId) return { linked: false };

  await db
    .prepare(`UPDATE student_referrals SET referred_by_user_id = ? WHERE user_id = ? AND referred_by_user_id IS NULL`)
    .bind(referrer.user_id, newUserId)
    .run();

  return { linked: true, referrer_user_id: referrer.user_id };
}

/**
 * Calculates first-purchase referral discount (10%) & optional wallet deduction.
 * Called inside /api/payments/checkout before charging gateway.
 */
export async function applyWalletAndReferralDiscount(db, userId, baseAmountToman, useWallet = false, orderCode = '') {
  await ensureV90Schema(db);
  let remaining = Math.max(0, Math.floor(Number(baseAmountToman || 0)));
  let referralDiscountToman = 0;
  let walletUsedToman = 0;

  // 10% first-purchase discount if user was referred and hasn't had a paid order yet
  const refRow = await db
    .prepare(`SELECT referred_by_user_id, first_purchase_rewarded FROM student_referrals WHERE user_id = ? LIMIT 1`)
    .bind(userId)
    .first();

  if (refRow?.referred_by_user_id && Number(refRow.first_purchase_rewarded || 0) === 0 && remaining >= 1000) {
    const paidCountRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM payment_orders WHERE user_id = ? AND status = 'paid'`)
      .bind(userId)
      .first();
    if (Number(paidCountRow?.cnt || 0) === 0) {
      referralDiscountToman = Math.floor(remaining * 0.1);
      remaining = Math.max(0, remaining - referralDiscountToman);
    }
  }

  if (useWallet && remaining > 0) {
    const wRow = await db
      .prepare(`SELECT balance_toman FROM student_wallets WHERE user_id = ? LIMIT 1`)
      .bind(userId)
      .first();
    const balance = Math.max(0, Math.floor(Number(wRow?.balance_toman || 0)));
    if (balance > 0) {
      walletUsedToman = Math.min(balance, remaining);
      remaining = Math.max(0, remaining - walletUsedToman);

      await db.batch([
        db
          .prepare(`
            UPDATE student_wallets
            SET balance_toman = balance_toman - ?,
                total_spent_toman = total_spent_toman + ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE user_id = ? AND balance_toman >= ?
          `)
          .bind(walletUsedToman, walletUsedToman, userId, walletUsedToman),
        db
          .prepare(`
            INSERT INTO wallet_transactions (id, user_id, type, amount_toman, description, ref_order_code)
            VALUES (?, ?, 'debit', ?, ?, ?)
          `)
          .bind(
            crypto.randomUUID(),
            userId,
            -walletUsedToman,
            `استفاده از کیف پول برای سفارش ${orderCode || ''}`.trim(),
            orderCode || ''
          ),
      ]);
    }
  }

  return {
    final_amount_toman: remaining,
    referral_discount_toman: referralDiscountToman,
    wallet_used_toman: walletUsedToman,
  };
}

/**
 * Credits 10% commission to referrer's wallet when a referred student completes a paid order.
 */
export async function creditReferralOnPaidOrder(db, env, orderRow) {
  try {
    await ensureV90Schema(db);
    if (!orderRow || !orderRow.user_id) return;
    const paidAmount = Math.floor(Number(orderRow.amount_toman || 0));
    if (paidAmount < 1000) return;

    const refRow = await db
      .prepare(`SELECT referred_by_user_id FROM student_referrals WHERE user_id = ? LIMIT 1`)
      .bind(orderRow.user_id)
      .first();
    if (!refRow?.referred_by_user_id || refRow.referred_by_user_id === orderRow.user_id) return;

    // Idempotency: check if this order already generated a referral reward
    const dup = await db
      .prepare(`SELECT id FROM wallet_transactions WHERE ref_order_code = ? AND type = 'referral_bonus' LIMIT 1`)
      .bind(orderRow.order_code)
      .first();
    if (dup) return;

    const bonusToman = Math.max(100, Math.floor(paidAmount * 0.1));
    const referrerId = refRow.referred_by_user_id;

    await db.batch([
      db
        .prepare(`
          INSERT INTO student_wallets (user_id, balance_toman, total_earned_toman)
          VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            balance_toman = balance_toman + excluded.balance_toman,
            total_earned_toman = total_earned_toman + excluded.total_earned_toman,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        `)
        .bind(referrerId, bonusToman, bonusToman),
      db
        .prepare(`
          INSERT INTO wallet_transactions (id, user_id, type, amount_toman, description, ref_order_code)
          VALUES (?, ?, 'referral_bonus', ?, ?, ?)
        `)
        .bind(
          crypto.randomUUID(),
          referrerId,
          bonusToman,
          `پاداش ۱۰٪ دعوت از دوست (${orderRow.student_name || 'دانش‌آموز'})`,
          orderRow.order_code || ''
        ),
      db
        .prepare(`UPDATE student_referrals SET first_purchase_rewarded = 1 WHERE user_id = ?`)
        .bind(orderRow.user_id),
    ]);

    // Notify referrer on Telegram if linked
    const botToken = getPrimaryBotToken(env);
    if (botToken) {
      const contact = await db
        .prepare(`SELECT telegram_chat_id FROM student_recovery_contacts WHERE user_id = ? LIMIT 1`)
        .bind(referrerId)
        .first();
      if (contact?.telegram_chat_id) {
        await sendTgMsg(
          botToken,
          contact.telegram_chat_id,
          `🎁 <b>پاداش دعوت از دوست به کیف پول مثلب واریز شد!</b>\n\nمبلغ <b>${bonusToman.toLocaleString('fa-IR')} تومان</b> بابت خرید دوست شما به کیف پولتان اضافه شد و در خرید بعدی قابل استفاده است.`
        );
      }
    }
  } catch (err) {
    console.error('Referral credit error:', err);
  }
}

/**
 * Automatically captures wrong & blank questions from an exam submission into mistake_notebook.
 */
export async function autoCaptureExamMistakes(db, userId, examId, questions, answers) {
  if (!userId || !Array.isArray(questions) || !questions.length) return 0;
  await ensureV90Schema(db);
  const nowSec = Math.floor(Date.now() / 1000);
  const dueTomorrow = nowSec + 86400; // First spaced-repetition review in 24h
  const stmts = [];

  for (const q of questions) {
    const chosen = answers?.[q.id] === undefined ? null : answers[q.id];
    const correctIdx = Number(q.correct_index);
    const isCorrect = chosen !== null && chosen !== '' && Number(chosen) === correctIdx;
    if (isCorrect) continue;

    const qKey = `${examId}:${q.id}`;
    stmts.push(
      db
        .prepare(`
          INSERT INTO mistake_notebook (
            id, user_id, question_key, exam_id, topic, question_text,
            options_json, correct_index, explanation, streak_correct, next_review_at, mastered
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0)
          ON CONFLICT(user_id, question_key) DO UPDATE SET
            streak_correct = 0,
            mastered = 0,
            next_review_at = excluded.next_review_at
        `)
        .bind(
          crypto.randomUUID(),
          userId,
          qKey,
          examId,
          String(q.topic || 'عمومی').slice(0, 80),
          String(q.text || '').slice(0, 1000),
          JSON.stringify(Array.isArray(q.options) ? q.options : []),
          correctIdx,
          String(q.explanation || '').slice(0, 1200),
          dueTomorrow
        )
    );
  }

  if (stmts.length) {
    await db.batch(stmts.slice(0, 80));
  }
  return stmts.length;
}

// ============================================================================
// 5. Weekly Automated Telegram Reports (Cloudflare Cron Trigger)
// ============================================================================

export async function runWeeklyTelegramReports(env) {
  const db = env.DB;
  const botToken = getPrimaryBotToken(env);
  if (!db || !botToken) return { sent: 0, skipped: 0, reason: 'DB_OR_BOT_MISSING' };

  await ensureV90Schema(db);
  const nowSec = Math.floor(Date.now() / 1000);
  const weekAgoIso = new Date(Date.now() - 7 * 86400 * 1000).toISOString();

  const { results: contacts } = await db
    .prepare(`
      SELECT c.user_id, c.telegram_chat_id, u.full_name, u.phone
      FROM student_recovery_contacts c
      JOIN student_accounts u ON u.id = c.user_id
      WHERE c.telegram_chat_id IS NOT NULL AND c.telegram_chat_id != '' AND u.status = 'active'
      LIMIT 150
    `)
    .all();

  let sent = 0;
  let failed = 0;

  for (const row of contacts || []) {
    try {
      const [subRes, misRes, eloRes] = await db.batch([
        db
          .prepare(`
            SELECT percentage, estimated_taraz, topic_breakdown_json
            FROM submissions
            WHERE (user_id = ? OR student_id = ?) AND created_at >= ?
          `)
          .bind(row.user_id, row.phone, weekAgoIso),
        db
          .prepare(`
            SELECT COUNT(*) AS due_cnt
            FROM mistake_notebook
            WHERE user_id = ? AND mastered = 0 AND next_review_at <= ?
          `)
          .bind(row.user_id, nowSec),
        db
          .prepare(`SELECT rating, current_streak FROM student_elo WHERE user_id = ? LIMIT 1`)
          .bind(row.user_id),
      ]);

      const subs = subRes.results || [];
      const dueCount = Number(misRes.results?.[0]?.due_cnt || 0);
      const elo = eloRes.results?.[0];
      const rating = Number(elo?.rating || 1200);
      const streak = Number(elo?.current_streak || 0);
      const tier = getEloTier(rating);

      let avgTaraz = 0;
      let weakestTopic = '—';
      if (subs.length > 0) {
        avgTaraz = Math.round(subs.reduce((a, s) => a + Number(s.estimated_taraz || 5000), 0) / subs.length);
        const topicMap = {};
        for (const s of subs) {
          const tb = safeParse(s.topic_breakdown_json, {});
          for (const [t, val] of Object.entries(tb)) {
            if (!topicMap[t]) topicMap[t] = { sum: 0, cnt: 0 };
            topicMap[t].sum += Number(val?.percentage || 0);
            topicMap[t].cnt += 1;
          }
        }
        let minAvg = Infinity;
        for (const [t, obj] of Object.entries(topicMap)) {
          const avg = obj.sum / Math.max(1, obj.cnt);
          if (avg < minAvg) {
            minAvg = avg;
            weakestTopic = `${t} (${Math.round(avg)}٪)`;
          }
        }
      }

      const msg = [
        `📊 <b>گزارش عملکرد هفتگی آکادمی مثلب</b>`,
        `سلام <b>${escapeHtml(row.full_name)}</b> عزیز!`,
        ``,
        `📝 آزمون‌های این هفته: <b>${subs.length}</b> آزمون`,
        subs.length > 0 ? `🎯 میانگین تراز هفته: <b>${avgTaraz.toLocaleString('fa-IR')}</b>` : `💡 این هفته هنوز آزمونی ندادی؛ یک چالش ۵ دقیقه‌ای بزن!`,
        subs.length > 0 ? `⚠️ مبحث نیازمند تمرکز: <b>${escapeHtml(weakestTopic)}</b>` : '',
        `📓 سوالات آماده مرور در دفترچه غلط: <b>${dueCount}</b> سوال`,
        `${tier.badge} رنک Elo ریاضی: <b>${rating}</b> (${tier.name}) | 🔥 زنجیره روزانه: <b>${streak} روز</b>`,
        ``,
        `🚀 ورود سریع به تمرین امروز: https://mathlabb.website`,
      ]
        .filter(Boolean)
        .join('\n');

      const ok = await sendTgMsg(botToken, row.telegram_chat_id, msg);
      if (ok) sent++;
      else failed++;
    } catch {
      failed++;
    }
  }

  return { sent, failed, total: (contacts || []).length };
}

// ============================================================================
// 6. Arena Question Pool Builder (Uses Site Exams + Built-in Konkoor Bank)
// ============================================================================

async function loadArenaQuestionPool(db) {
  const pool = [];
  const { results } = await db
    .prepare(`SELECT id, title, questions_json FROM exams ORDER BY created_at DESC LIMIT 15`)
    .all();

  for (const ex of results || []) {
    const qs = safeParse(ex.questions_json, []);
    for (const q of qs) {
      if (!q?.text || !Array.isArray(q.options) || q.options.length !== 4) continue;
      pool.push({
        id: `${ex.id}:${q.id}`,
        topic: String(q.topic || 'ریاضی کنکور'),
        text: String(q.text),
        options: q.options.map((o) => String(o)),
        correct_index: Number(q.correct_index),
        explanation: String(q.explanation || ''),
      });
    }
  }

  // Ensure at least 12 diverse questions exist
  if (pool.length < 10) {
    for (const bq of BUILTIN_ARENA_BANK) {
      pool.push({ ...bq });
    }
  }
  return pool;
}

function buildVirtualGhost(userRating, questions) {
  const targetElo = Math.max(1050, Math.min(1750, Number(userRating || 1200) + Math.floor((Math.random() - 0.5) * 90)));
  const names = ['آرش کنکوری', 'سارا تجربی', 'امیررضا سمپاد', 'مهسا رتبه برتر', 'کیانوش ریاضی', 'نگار دوازدهم'];
  const ghostName = names[Math.floor(Math.random() * names.length)];
  const accProb = Math.max(0.45, Math.min(0.88, 0.55 + (targetElo - 1200) / 1000));

  let t = 0;
  let score = 0;
  const timeline = questions.map(() => {
    const stepMs = 7000 + Math.floor(Math.random() * 14000); // 7-21s per question
    t += stepMs;
    const ok = Math.random() < accProb;
    if (ok) score += 1;
    return { t_ms: t, ok };
  });

  return {
    id: 'virtual_ghost',
    display_name: ghostName,
    elo: targetElo,
    score,
    total_ms: t,
    timeline,
    is_virtual: true,
  };
}

// ============================================================================
// 7. Main Router for /api/growth/* & /api/admin/growth/*
// ============================================================================

export async function handleGrowthApi(request, env, db, { pathname, method, verifyUserSession, verifyOwnerRequest }) {
  await ensureV90Schema(db);
  const url = new URL(request.url);
  const ok = (body, status = 200) => ({ status, body });
  const err = (detail, status = 400) => ({ status, body: { detail, error: detail } });

  // ------------------- A) 2-MINUTE LEVEL PLACEMENT TEST (PUBLIC) -------------------
  if (pathname === '/api/growth/placement/questions' && method === 'GET') {
    const sanitized = PLACEMENT_QUESTIONS.map(({ id, topic, difficulty, text, options }) => ({
      id,
      topic,
      difficulty,
      text,
      options,
    }));
    return ok({ questions: sanitized, duration_seconds: 120 });
  }

  if (pathname === '/api/growth/placement/evaluate' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
    const user = await verifyUserSession(request, env, db);

    let correct = 0;
    const weakTopics = [];
    const review = [];

    for (const q of PLACEMENT_QUESTIONS) {
      const chosen = answers[q.id] === undefined || answers[q.id] === null || answers[q.id] === '' ? null : Number(answers[q.id]);
      const isRight = chosen === q.correct_index;
      if (isRight) correct++;
      else weakTopics.push(q.topic);
      review.push({
        id: q.id,
        topic: q.topic,
        chosen,
        correct_index: q.correct_index,
        ok: isRight,
        explanation: q.explanation,
      });
    }

    const scorePct = Math.round((correct / PLACEMENT_QUESTIONS.length) * 100);
    const estTaraz = Math.round(4500 + scorePct * 35);
    let levelLabel = 'سطح پایه (شروع طوفانی)';
    let levelAdvice = 'پایه مفهومی‌ات نیاز به تثبیت دارد؛ با آموزش قدم‌به‌قدم و حل تست‌های تیپ‌بندی‌شده می‌توانی در ۲ ماه ترازت را ۱۵۰۰ نمره بالا ببری.';
    if (scorePct >= 80) {
      levelLabel = 'سطح رتبه‌برتر (تسلط عالی)';
      levelAdvice = 'تسلطت روی مفاهیم فوق‌العاده است؛ روی تست‌های ترکیبی، زمان‌دار و دوئل‌های سرعتی تمرکز کن.';
    } else if (scorePct >= 60) {
      levelLabel = 'سطح پیشرفته (نزدیک به تسلط)';
      levelAdvice = 'روندت خیلی خوب است؛ کافی است مباحث ضعیف زیر را با دفترچه غلط هوشمند ببندی.';
    } else if (scorePct >= 40) {
      levelLabel = 'سطح متوسط (در حال رشد)';
      levelAdvice = 'مفاهیم اصلی را می‌شناسی ولی در تست‌های سرعتی و ترکیبی دام می‌افتی؛ تمرین هدفمند روی مباحث زیر سریع‌ترین جهش را می‌دهد.';
    }

    // Match recommended courses from live published courses
    const { results: allCourses } = await db
      .prepare(`SELECT id, title, topic, description, is_paid, price_toman, discount_price_toman, cover_theme FROM courses WHERE status = 'published' ORDER BY featured DESC, created_at DESC LIMIT 30`)
      .all();

    const scoredCourses = (allCourses || []).map((c) => {
      let matchScore = 0;
      const hay = `${c.title} ${c.topic} ${c.description}`.toLowerCase();
      for (const wt of weakTopics) {
        const firstWord = wt.split(' ')[0];
        if (hay.includes(firstWord)) matchScore += 3;
      }
      if (scorePct < 50 && /پایه|مفهومی|صفر|جامع/.test(hay)) matchScore += 2;
      if (scorePct >= 70 && /نکته|تست|جمعبندی|رتبه|پیشرفته/.test(hay)) matchScore += 2;
      const effPrice =
        Number(c.is_paid) === 1
          ? Number(c.discount_price_toman || 0) > 0 && Number(c.discount_price_toman) < Number(c.price_toman)
            ? Number(c.discount_price_toman)
            : Number(c.price_toman || 0)
          : 0;
      return {
        id: c.id,
        title: c.title,
        topic: c.topic,
        is_paid: Boolean(Number(c.is_paid)),
        effective_price_toman: effPrice,
        matchScore,
      };
    });

    scoredCourses.sort((a, b) => b.matchScore - a.matchScore);
    const recommended = scoredCourses.slice(0, 3);

    await db
      .prepare(`
        INSERT INTO placement_results (id, user_id, level_label, score_pct, weak_topics_json, recommended_course_ids_json)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .bind(
        crypto.randomUUID(),
        user ? user.id : null,
        levelLabel,
        scorePct,
        JSON.stringify(weakTopics),
        JSON.stringify(recommended.map((r) => r.id))
      )
      .run();

    return ok({
      correct,
      total: PLACEMENT_QUESTIONS.length,
      score_pct: scorePct,
      estimated_taraz: estTaraz,
      level_label: levelLabel,
      level_advice: levelAdvice,
      weak_topics: weakTopics,
      recommended_courses: recommended,
      review,
    });
  }

  // ------------------- B) SMART MISTAKE NOTEBOOK (SPACED REPETITION) -------------------
  if (pathname === '/api/growth/mistakes' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('برای مشاهده دفترچه غلط هوشمند ابتدا وارد حساب کاربری خود شوید.', 401);

    const nowSec = Math.floor(Date.now() / 1000);
    const { results } = await db
      .prepare(`SELECT * FROM mistake_notebook WHERE user_id = ? ORDER BY mastered ASC, next_review_at ASC LIMIT 200`)
      .bind(user.id)
      .all();

    const items = (results || []).map((r) => ({
      id: r.id,
      topic: r.topic,
      question_text: r.question_text,
      options: safeParse(r.options_json, []),
      correct_index: Number(r.correct_index),
      explanation: r.explanation,
      reason_tag: r.reason_tag || '',
      streak_correct: Number(r.streak_correct || 0),
      next_review_at: Number(r.next_review_at || 0),
      is_due: Number(r.mastered || 0) === 0 && Number(r.next_review_at || 0) <= nowSec,
      mastered: Boolean(Number(r.mastered || 0)),
      created_at: r.created_at,
    }));

    const tagStats = {};
    for (const it of items) {
      if (it.reason_tag) tagStats[it.reason_tag] = (tagStats[it.reason_tag] || 0) + 1;
    }

    return ok({
      items,
      counts: {
        total: items.length,
        due_today: items.filter((i) => i.is_due).length,
        active: items.filter((i) => !i.mastered).length,
        mastered: items.filter((i) => i.mastered).length,
      },
      tag_stats: tagStats,
    });
  }

  if (pathname === '/api/growth/mistakes/sync' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('ابتدا وارد حساب کاربری خود شوید.', 401);

    const { results: subs } = await db
      .prepare(`SELECT exam_id, answers_json FROM submissions WHERE user_id = ? OR student_id = ? ORDER BY created_at DESC LIMIT 20`)
      .bind(user.id, user.phone)
      .all();

    let imported = 0;
    const examCache = new Map();
    for (const sub of subs || []) {
      let questions = examCache.get(sub.exam_id);
      if (!questions) {
        const ex = await db.prepare(`SELECT questions_json FROM exams WHERE id = ? LIMIT 1`).bind(sub.exam_id).first();
        questions = ex ? safeParse(ex.questions_json, []) : [];
        examCache.set(sub.exam_id, questions);
      }
      const ans = safeParse(sub.answers_json, {});
      imported += await autoCaptureExamMistakes(db, user.id, sub.exam_id, questions, ans);
    }

    // Make newly synced items immediately reviewable if user clicks "همگام‌سازی"
    if (imported > 0) {
      const nowSec = Math.floor(Date.now() / 1000);
      await db
        .prepare(`UPDATE mistake_notebook SET next_review_at = ? WHERE user_id = ? AND last_reviewed_at = 0`)
        .bind(nowSec, user.id)
        .run();
    }

    return ok({ synced: true, imported });
  }

  if (pathname === '/api/growth/mistakes/tag' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('ابتدا وارد حساب کاربری خود شوید.', 401);

    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    const tag = String(body.reason_tag || '').trim().slice(0, 60);
    if (!id) return err('شناسه سوال نامعتبر است.', 400);

    await db
      .prepare(`UPDATE mistake_notebook SET reason_tag = ? WHERE id = ? AND user_id = ?`)
      .bind(tag, id, user.id)
      .run();
    return ok({ updated: true, id, reason_tag: tag });
  }

  if (pathname === '/api/growth/mistakes/review' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('ابتدا وارد حساب کاربری خود شوید.', 401);

    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    const isCorrect = Boolean(body.is_correct);
    const row = await db
      .prepare(`SELECT * FROM mistake_notebook WHERE id = ? AND user_id = ? LIMIT 1`)
      .bind(id, user.id)
      .first();
    if (!row) return err('سوال مورد نظر در دفترچه یافت نشد.', 404);

    const nowSec = Math.floor(Date.now() / 1000);
    let newStreak = isCorrect ? Number(row.streak_correct || 0) + 1 : 0;
    let mastered = newStreak >= 3 ? 1 : 0;
    // Spaced repetition intervals: wrong -> 1 day, 1st ok -> 2 days, 2nd ok -> 5 days, 3rd ok -> mastered!
    const intervalDays = !isCorrect ? 1 : newStreak === 1 ? 2 : newStreak === 2 ? 5 : 30;
    const nextReviewAt = nowSec + intervalDays * 86400;

    await db
      .prepare(`
        UPDATE mistake_notebook
        SET streak_correct = ?, mastered = ?, next_review_at = ?, last_reviewed_at = ?
        WHERE id = ? AND user_id = ?
      `)
      .bind(newStreak, mastered, nextReviewAt, nowSec, id, user.id)
      .run();

    return ok({
      updated: true,
      streak_correct: newStreak,
      mastered: Boolean(mastered),
      next_review_days: mastered ? 0 : intervalDays,
    });
  }

  // ------------------- C) GHOST DUEL + ELO + DAILY CHALLENGE -------------------
  if (pathname === '/api/growth/arena/status' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    const todayKey = getIranDateKey();

    let myElo = null;
    if (user) {
      const row = await db.prepare(`SELECT * FROM student_elo WHERE user_id = ? LIMIT 1`).bind(user.id).first();
      const rating = Number(row?.rating || 1200);
      myElo = {
        rating,
        tier: getEloTier(rating),
        wins: Number(row?.wins || 0),
        losses: Number(row?.losses || 0),
        draws: Number(row?.draws || 0),
        current_streak: Number(row?.current_streak || 0),
        best_streak: Number(row?.best_streak || 0),
        daily_done_today: row?.last_daily_date === todayKey,
        total_duels: Number(row?.total_duels || 0),
      };
    }

    const [lbRes, dailyLbRes] = await db.batch([
      db.prepare(`SELECT display_name, rating, wins, current_streak FROM student_elo ORDER BY rating DESC LIMIT 15`),
      db
        .prepare(`SELECT display_name, score, total_questions, total_ms FROM ghost_runs WHERE mode = 'daily' AND day_key = ? ORDER BY score DESC, total_ms ASC LIMIT 15`)
        .bind(todayKey),
    ]);

    return ok({
      authenticated: Boolean(user),
      today_key: todayKey,
      my_elo: myElo,
      elo_leaderboard: (lbRes.results || []).map((r) => ({
        display_name: r.display_name,
        rating: Number(r.rating),
        tier: getEloTier(r.rating),
        wins: Number(r.wins || 0),
        current_streak: Number(r.current_streak || 0),
      })),
      daily_leaderboard: dailyLbRes.results || [],
    });
  }

  if (pathname === '/api/growth/arena/start' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('برای شرکت در دوئل و ثبت امتیاز Elo ابتدا وارد حساب کاربری شوید.', 401);

    const body = await request.json().catch(() => ({}));
    const mode = body.mode === 'daily' ? 'daily' : 'duel';
    const todayKey = getIranDateKey();
    const pool = await loadArenaQuestionPool(db);

    const eloRow = await db.prepare(`SELECT rating FROM student_elo WHERE user_id = ? LIMIT 1`).bind(user.id).first();
    const myRating = Number(eloRow?.rating || 1200);

    const ordered =
      mode === 'daily'
        ? seededShuffle(pool, `mathlab-daily-${todayKey}`).slice(0, 5)
        : seededShuffle(pool, `${user.id}-${Date.now()}-${Math.random()}`).slice(0, 5);

    // Find a real recorded Ghost opponent with closest Elo for duel mode
    let ghost = null;
    if (mode === 'duel') {
      const qSig = JSON.stringify(ordered.map((q) => q.id));
      const realGhost = await db
        .prepare(`
          SELECT * FROM ghost_runs
          WHERE mode = 'duel' AND user_id != ?
          ORDER BY ABS(elo_at_run - ?) ASC, created_at DESC
          LIMIT 1
        `)
        .bind(user.id, myRating)
        .first();

      if (realGhost && realGhost.timeline_json) {
        const tl = safeParse(realGhost.timeline_json, []);
        if (tl.length === ordered.length) {
          ghost = {
            id: realGhost.id,
            display_name: realGhost.display_name,
            elo: Number(realGhost.elo_at_run || 1200),
            score: Number(realGhost.score || 0),
            total_ms: Number(realGhost.total_ms || 60000),
            timeline: tl,
            is_virtual: false,
          };
        }
      }
      if (!ghost) ghost = buildVirtualGhost(myRating, ordered);
    }

    const sanitizedQuestions = ordered.map(({ id, topic, text, options }) => ({
      id,
      topic,
      text,
      options,
    }));

    return ok({
      mode,
      day_key: todayKey,
      my_rating: myRating,
      questions: sanitizedQuestions,
      ghost,
    });
  }

  if (pathname === '/api/growth/arena/finish' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('ابتدا وارد حساب کاربری خود شوید.', 401);

    const body = await request.json().catch(() => ({}));
    const mode = body.mode === 'daily' ? 'daily' : 'duel';
    const qIds = Array.isArray(body.question_ids) ? body.question_ids.slice(0, 10) : [];
    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
    const timelineInput = Array.isArray(body.timeline) ? body.timeline.slice(0, 10) : [];
    const totalMs = Math.max(1000, Math.min(3600000, Math.floor(Number(body.total_ms || 30000))));
    const ghostScore = Number(body.ghost_score ?? -1);
    const ghostElo = Number(body.ghost_elo || 1200);
    const ghostMs = Number(body.ghost_ms || 60000);

    const pool = await loadArenaQuestionPool(db);
    const qMap = new Map(pool.map((q) => [q.id, q]));

    let score = 0;
    const review = [];
    const timeline = [];
    const wrongQuestions = [];

    qIds.forEach((qid, idx) => {
      const q = qMap.get(qid);
      if (!q) return;
      const chosen = answers[qid] === undefined || answers[qid] === null || answers[qid] === '' ? null : Number(answers[qid]);
      const isRight = chosen === q.correct_index;
      if (isRight) score++;
      else wrongQuestions.push(q);

      const tMs = Number(timelineInput[idx]?.t_ms || Math.round(((idx + 1) / Math.max(1, qIds.length)) * totalMs));
      timeline.push({ t_ms: tMs, ok: isRight });
      review.push({
        id: q.id,
        topic: q.topic,
        chosen,
        correct_index: q.correct_index,
        ok: isRight,
        explanation: q.explanation,
      });
    });

    // Save wrong arena answers straight into Mistake Notebook too!
    if (wrongQuestions.length > 0) {
      await autoCaptureExamMistakes(db, user.id, `arena_${mode}`, wrongQuestions, answers);
    }

    const existingElo = await db.prepare(`SELECT * FROM student_elo WHERE user_id = ? LIMIT 1`).bind(user.id).first();
    const oldRating = Number(existingElo?.rating || 1200);
    let newRating = oldRating;
    let delta = 0;
    let outcome = 'completed';
    let wins = Number(existingElo?.wins || 0);
    let losses = Number(existingElo?.losses || 0);
    let draws = Number(existingElo?.draws || 0);
    let totalDuels = Number(existingElo?.total_duels || 0);

    if (mode === 'duel' && ghostScore >= 0) {
      totalDuels += 1;
      let actual = 0.5;
      if (score > ghostScore || (score === ghostScore && totalMs < ghostMs)) {
        actual = 1;
        outcome = 'win';
        wins += 1;
      } else if (score < ghostScore || (score === ghostScore && totalMs > ghostMs)) {
        actual = 0;
        outcome = 'loss';
        losses += 1;
      } else {
        actual = 0.5;
        outcome = 'draw';
        draws += 1;
      }
      const expected = 1 / (1 + Math.pow(10, (ghostElo - oldRating) / 400));
      delta = Math.round(32 * (actual - expected));
      newRating = Math.max(800, oldRating + delta);
    } else if (mode === 'daily') {
      // Bonus Elo for daily challenge based on accuracy
      delta = Math.max(2, score * 4);
      newRating = oldRating + delta;
    }

    const todayKey = getIranDateKey();
    const yesterdayKey = getPrevIranDateKey();
    let currentStreak = Number(existingElo?.current_streak || 0);
    let bestStreak = Number(existingElo?.best_streak || 0);
    let lastDailyDate = existingElo?.last_daily_date || '';

    if (lastDailyDate !== todayKey) {
      currentStreak = lastDailyDate === yesterdayKey ? currentStreak + 1 : 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
      lastDailyDate = todayKey;
    }

    await db.batch([
      db
        .prepare(`
          INSERT INTO student_elo (
            user_id, display_name, rating, wins, losses, draws,
            current_streak, best_streak, last_daily_date, total_duels
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            display_name = excluded.display_name,
            rating = excluded.rating,
            wins = excluded.wins,
            losses = excluded.losses,
            draws = excluded.draws,
            current_streak = excluded.current_streak,
            best_streak = excluded.best_streak,
            last_daily_date = excluded.last_daily_date,
            total_duels = excluded.total_duels,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        `)
        .bind(user.id, user.full_name, newRating, wins, losses, draws, currentStreak, bestStreak, lastDailyDate, totalDuels),
      db
        .prepare(`
          INSERT INTO ghost_runs (
            id, user_id, display_name, elo_at_run, mode, day_key,
            question_ids_json, timeline_json, score, total_questions, total_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          crypto.randomUUID(),
          user.id,
          user.full_name,
          oldRating,
          mode,
          todayKey,
          JSON.stringify(qIds),
          JSON.stringify(timeline),
          score,
          qIds.length,
          totalMs
        ),
    ]);

    return ok({
      mode,
      outcome,
      score,
      total: qIds.length,
      total_ms: totalMs,
      old_rating: oldRating,
      new_rating: newRating,
      elo_delta: delta,
      tier: getEloTier(newRating),
      current_streak: currentStreak,
      best_streak: bestStreak,
      review,
    });
  }

  // ------------------- D) INTERACTIVE VIDEO CHECKPOINTS -------------------
  if (pathname === '/api/growth/video-checkpoints' && method === 'GET') {
    const videoId = String(url.searchParams.get('video_id') || '').trim();
    if (!videoId) return ok({ checkpoints: [] });
    const { results } = await db
      .prepare(`SELECT id, video_id, time_seconds, question_text, options_json, correct_index, explanation FROM video_checkpoints WHERE video_id = ? ORDER BY time_seconds ASC LIMIT 50`)
      .bind(videoId)
      .all();
    return ok({
      checkpoints: (results || []).map((r) => ({
        id: r.id,
        video_id: r.video_id,
        time_seconds: Number(r.time_seconds),
        question_text: r.question_text,
        options: safeParse(r.options_json, []),
        correct_index: Number(r.correct_index),
        explanation: r.explanation,
      })),
    });
  }

  if (pathname === '/api/admin/growth/video-checkpoints' && method === 'GET') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);
    const { results } = await db
      .prepare(`SELECT * FROM video_checkpoints ORDER BY created_at DESC LIMIT 200`)
      .all();
    return ok({
      checkpoints: (results || []).map((r) => ({
        ...r,
        options: safeParse(r.options_json, []),
      })),
    });
  }

  if (pathname === '/api/admin/growth/video-checkpoints' && method === 'POST') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);
    const body = await request.json().catch(() => ({}));
    const videoId = String(body.video_id || '').trim();
    const timeSeconds = Math.max(1, Math.floor(Number(body.time_seconds || 0)));
    const qText = String(body.question_text || '').trim().slice(0, 600);
    const options = Array.isArray(body.options) ? body.options.map((o) => String(o || '').trim()).slice(0, 4) : [];
    const correctIndex = Number(body.correct_index);
    const explanation = String(body.explanation || '').trim().slice(0, 600);

    if (!videoId || !qText || options.length !== 4 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      return err('اطلاعات نقطه توقف (شناسه ویدیو، زمان، صورت سوال، ۴ گزینه و گزینه صحیح) ناقص است.', 400);
    }

    const id = crypto.randomUUID();
    await db
      .prepare(`
        INSERT INTO video_checkpoints (id, video_id, time_seconds, question_text, options_json, correct_index, explanation)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(id, videoId, timeSeconds, qText, JSON.stringify(options), correctIndex, explanation)
      .run();

    return ok({ created: true, id }, 201);
  }

  const delCpMatch = pathname.match(/^\/api\/admin\/growth\/video-checkpoints\/([^/]+)$/);
  if (delCpMatch && method === 'DELETE') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);
    const id = decodeURIComponent(delCpMatch[1]);
    await db.prepare(`DELETE FROM video_checkpoints WHERE id = ?`).bind(id).run();
    return ok({ deleted: id });
  }

  // ------------------- E) EXAM TIME-TRAP ANALYTICS -------------------
  if (pathname === '/api/growth/time-traps' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('وارد حساب کاربری شوید.', 401);
    const body = await request.json().catch(() => ({}));
    const examId = String(body.exam_id || '').trim();
    const examTitle = String(body.exam_title || 'آزمون مثلب').trim().slice(0, 160);
    const submissionId = String(body.submission_id || '').trim();
    const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];

    // Aggregate by topic: avg seconds & wrong count & trap severity
    const topicMap = {};
    let totalSec = 0;
    for (const it of items) {
      const t = String(it.topic || 'عمومی');
      const sec = Math.max(1, Math.min(3600, Math.round(Number(it.seconds || 0))));
      totalSec += sec;
      if (!topicMap[t]) topicMap[t] = { topic: t, total_sec: 0, count: 0, wrong_sec: 0, wrong_cnt: 0, correct_cnt: 0 };
      topicMap[t].total_sec += sec;
      topicMap[t].count += 1;
      if (it.status === 'correct') topicMap[t].correct_cnt += 1;
      else {
        topicMap[t].wrong_cnt += 1;
        topicMap[t].wrong_sec += sec;
      }
    }

    const avgPerQ = items.length ? totalSec / items.length : 45;
    const traps = Object.values(topicMap)
      .map((t) => {
        const avgSec = Math.round(t.total_sec / Math.max(1, t.count));
        const isTrap = t.wrong_cnt > 0 && avgSec >= avgPerQ * 0.9;
        return {
          topic: t.topic,
          avg_seconds: avgSec,
          total_seconds: t.total_sec,
          wrong_count: t.wrong_cnt,
          correct_count: t.correct_cnt,
          is_time_trap: isTrap,
        };
      })
      .sort((a, b) => Number(b.is_time_trap) - Number(a.is_time_trap) || b.wrong_count * b.avg_seconds - a.wrong_count * a.avg_seconds);

    const id = crypto.randomUUID();
    await db
      .prepare(`INSERT INTO exam_time_traps (id, submission_id, user_id, exam_id, exam_title, traps_json, summary_json) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, submissionId, user.id, examId, examTitle, JSON.stringify(traps), JSON.stringify({ total_sec: totalSec, avg_per_q: Math.round(avgPerQ) }))
      .run();

    return ok({ saved: true, id, traps, avg_per_question: Math.round(avgPerQ) }, 201);
  }

  if (pathname === '/api/growth/time-traps' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('وارد حساب کاربری شوید.', 401);
    const { results } = await db
      .prepare(`SELECT * FROM exam_time_traps WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`)
      .bind(user.id)
      .all();
    return ok({
      reports: (results || []).map((r) => ({
        id: r.id,
        exam_id: r.exam_id,
        exam_title: r.exam_title,
        traps: safeParse(r.traps_json, []),
        summary: safeParse(r.summary_json, {}),
        created_at: r.created_at,
      })),
    });
  }

  // ------------------- F) REFERRAL SYSTEM & CREDIT WALLET -------------------
  if (pathname === '/api/growth/referral/me' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('ابتدا وارد حساب کاربری خود شوید.', 401);

    const refRow = await ensureStudentReferralRow(db, user.id);
    const [walletRes, txRes, cntRes] = await db.batch([
      db.prepare(`SELECT * FROM student_wallets WHERE user_id = ? LIMIT 1`).bind(user.id),
      db.prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 25`).bind(user.id),
      db.prepare(`SELECT COUNT(*) AS cnt FROM student_referrals WHERE referred_by_user_id = ?`).bind(user.id),
    ]);

    const wallet = walletRes.results?.[0] || { balance_toman: 0, total_earned_toman: 0, total_spent_toman: 0 };
    return ok({
      referral_code: refRow.referral_code,
      invite_url: `${url.origin}/?ref=${encodeURIComponent(refRow.referral_code)}`,
      referred_by_linked: Boolean(refRow.referred_by_user_id),
      invited_count: Number(cntRes.results?.[0]?.cnt || 0),
      wallet: {
        balance_toman: Number(wallet.balance_toman || 0),
        total_earned_toman: Number(wallet.total_earned_toman || 0),
        total_spent_toman: Number(wallet.total_spent_toman || 0),
      },
      transactions: txRes.results || [],
    });
  }

  if (pathname === '/api/growth/referral/claim' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('ابتدا وارد حساب کاربری خود شوید.', 401);
    const body = await request.json().catch(() => ({}));
    const res = await recordReferralOnRegister(db, user.id, body.ref_code);
    if (!res.linked) {
      return err('کد دعوت نامعتبر است، متعلق به خودتان است یا قبلاً کد معرف ثبت کرده‌اید.', 400);
    }
    return ok({ linked: true, message: 'کد معرف ثبت شد! روی اولین خرید شما ۱۰٪ تخفیف خودکار اعمال می‌شود.' });
  }

  // ------------------- G) WEB PUSH SUBSCRIPTIONS -------------------
  if (pathname === '/api/growth/push/config' && method === 'GET') {
    return ok({
      vapid_public_key: String(env.VAPID_PUBLIC_KEY || '').trim() || null,
      enabled: Boolean(env.VAPID_PUBLIC_KEY),
    });
  }

  if (pathname === '/api/growth/push/subscribe' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    const body = await request.json().catch(() => ({}));
    const endpoint = String(body.endpoint || '').trim();
    if (!endpoint.startsWith('https://')) return err('آدرس Push نامعتبر است.', 400);

    await db
      .prepare(`
        INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET user_id = COALESCE(excluded.user_id, push_subscriptions.user_id)
      `)
      .bind(
        crypto.randomUUID(),
        user ? user.id : null,
        endpoint.slice(0, 600),
        String(body.keys?.p256dh || '').slice(0, 300),
        String(body.keys?.auth || '').slice(0, 200),
        String(request.headers.get('User-Agent') || '').slice(0, 180)
      )
      .run();

    return ok({ subscribed: true });
  }

  // ------------------- H) ADMIN GROWTH CONTROLS -------------------
  if (pathname === '/api/admin/growth/overview' && method === 'GET') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);

    const [eloCnt, misCnt, refCnt, pushCnt, cpCnt, plCnt] = await db.batch([
      db.prepare(`SELECT COUNT(*) AS c FROM student_elo`),
      db.prepare(`SELECT COUNT(*) AS c FROM mistake_notebook`),
      db.prepare(`SELECT COUNT(*) AS c FROM student_referrals WHERE referred_by_user_id IS NOT NULL`),
      db.prepare(`SELECT COUNT(*) AS c FROM push_subscriptions`),
      db.prepare(`SELECT COUNT(*) AS c FROM video_checkpoints`),
      db.prepare(`SELECT COUNT(*) AS c FROM placement_results`),
    ]);

    return ok({
      arena_players: Number(eloCnt.results?.[0]?.c || 0),
      mistake_items: Number(misCnt.results?.[0]?.c || 0),
      referred_students: Number(refCnt.results?.[0]?.c || 0),
      push_subscribers: Number(pushCnt.results?.[0]?.c || 0),
      video_checkpoints: Number(cpCnt.results?.[0]?.c || 0),
      placement_tests: Number(plCnt.results?.[0]?.c || 0),
    });
  }

  if (pathname === '/api/admin/growth/send-weekly-reports' && method === 'POST') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);
    const result = await runWeeklyTelegramReports(env);
    return ok({ ok: true, ...result });
  }

  return null;
}
