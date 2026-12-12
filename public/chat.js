/**
 * MATHLAB LiveChat Pro v8.5 — Custom Zero-Dependency RTL Live Support & Smart Concierge
 * - 0ms instant open, optimistic message rendering, delta-cursor polling (?after_id=)
 * - Procedural Web Audio API chime (0 KB audio files) with user mute preference
 * - Built-in Interactive Tools: Live Course Picker, Live Exam Launcher, Order Tracker,
 *   Konkoor Math Percentage & Taraz Mini-Calculator, Image Attachment Upload, & Direct Telegram Bridge
 */
(() => {
  "use strict";

  const API = window.location.origin;
  const CHAT_TOKEN_KEY = "mathlab_livechat_token_v85";
  const CHAT_MUTE_KEY = "mathlab_livechat_muted_v85";
  const CHAT_GREET_DISMISSED_KEY = "mathlab_livechat_greet_hide_v85";

  let isOpen = false;
  let isLiveMode = false;
  let chatSession = null;
  let chatToken = "";
  let lastMessageId = 0;
  let pollTimer = null;
  let audioCtx = null;
  let isMuted = false;
  let unreadCount = 0;
  let renderedServerIds = new Set();
  let pendingTopic = "پشتیبانی آنلاین";
  let initializedUI = false;

  const $ = (id) => document.getElementById(id);

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHref(url) {
    try {
      const u = new URL(String(url || ""));
      return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "#";
    } catch {
      return "#";
    }
  }

  function toFa(v) {
    return String(v ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  }

  function fmtToman(n) {
    const v = Math.floor(Number(n || 0));
    return v <= 0 ? "رایگان" : toFa(v.toLocaleString("en-US")) + " تومان";
  }

  function fmtTime(iso) {
    try {
      const d = iso ? new Date(iso) : new Date();
      return d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function getBridge() {
    return window.MATHLAB_BRIDGE || {};
  }

  function getChatConfig() {
    const b = getBridge();
    return (
      b.getChatConfig?.() || {
        chat_enabled: true,
        chat_online: true,
        chat_title: "پشتیبانی مثلب",
        chat_subtitle: "پاسخگوی آنی سوالات شما هستیم",
        chat_welcome:
          "سلام! 👋 به پشتیبانی هوشمند آکادمی ریاضی مثلب خوش آمدی. از منوی زیر موضوع مورد نظرت رو انتخاب کن یا مستقیم با ما گفتگو کن:",
        chat_faq_items: [],
      }
    );
  }

  // Zero-File Procedural Web Audio Chime (2-note soft rising bell)
  function playChime() {
    if (isMuted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const notes = [660, 880];
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.0001, now + i * 0.08);
        gain.gain.linearRampToValueAtTime(0.09, now + i * 0.08 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.24);
      });
    } catch {}
  }

  async function chatApi(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    if (chatToken) headers["X-Chat-Token"] = chatToken;
    const res = await fetch(API + path, { credentials: "same-origin", ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "خطای ارتباط با سرور پشتیبانی");
    return data;
  }

  function scrollToBottom() {
    const body = $("mlChatBody");
    if (body) requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
  }

  function updateUnreadBadge() {
    const badge = $("mlChatUnreadBadge");
    if (!badge) return;
    if (unreadCount > 0 && !isOpen) {
      badge.textContent = toFa(unreadCount > 9 ? "9+" : unreadCount);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  function applyConfigToHeader() {
    const cfg = getChatConfig();
    const wrap = $("mlChatFabWrap");
    if (wrap) wrap.classList.toggle("hidden", cfg.chat_enabled === false);
    if ($("mlChatHeadTitle")) $("mlChatHeadTitle").textContent = cfg.chat_title || "پشتیبانی مثلب";
    if ($("mlChatHeadSub")) {
      $("mlChatHeadSub").textContent = cfg.chat_online
        ? cfg.chat_subtitle || "پاسخگوی آنی سوالات شما هستیم"
        : "پشتیبان آفلاین است • پیام بگذارید";
    }
    [$("mlChatFabDot"), $("mlChatHeadDot")].forEach((el) => {
      if (el) el.classList.toggle("offline", cfg.chat_online === false);
    });
  }

  function appendBotHtml(innerHtml, extraId = "") {
    const body = $("mlChatBody");
    if (!body) return null;
    const row = document.createElement("div");
    row.className = "mlchat-row is-bot";
    if (extraId) row.id = extraId;
    row.innerHTML = `
      <img class="mlchat-mini-av" src="/icons/icon-192.png" alt="مثلب" />
      <div class="mlchat-bubble">${innerHtml}</div>`;
    body.appendChild(row);
    scrollToBottom();
    return row;
  }

  function appendUserBubble(text, attachmentUrl = "", timeIso = "", statusIcon = "✓✓", tempId = "") {
    const body = $("mlChatBody");
    if (!body) return null;
    const row = document.createElement("div");
    row.className = "mlchat-row is-user";
    if (tempId) row.id = tempId;
    const imgHtml = attachmentUrl
      ? `<img class="mlchat-img" src="${esc(safeHref(attachmentUrl))}" alt="پیوست" data-chat-action="zoom-img" data-src="${esc(safeHref(attachmentUrl))}" />`
      : "";
    row.innerHTML = `
      <div class="mlchat-bubble">
        ${text ? `<div>${esc(text).replace(/\n/g, "<br/>")}</div>` : ""}
        ${imgHtml}
        <div class="mlchat-bubble-meta">
          <span>${fmtTime(timeIso)}</span>
          <span class="mlchat-tick">${statusIcon}</span>
        </div>
      </div>`;
    body.appendChild(row);
    scrollToBottom();
    return row;
  }

  function appendServerMessage(m) {
    const mid = Number(m.id || 0);
    if (mid > 0 && renderedServerIds.has(mid)) return false;
    if (mid > 0) {
      renderedServerIds.add(mid);
      if (mid > lastMessageId) lastMessageId = mid;
    }
    if (m.sender === "visitor") {
      appendUserBubble(m.body, m.attachment_url, m.created_at, "✓✓");
      return false;
    }
    const imgHtml = m.attachment_url
      ? `<img class="mlchat-img" src="${esc(safeHref(m.attachment_url))}" alt="پیوست" data-chat-action="zoom-img" data-src="${esc(safeHref(m.attachment_url))}" />`
      : "";
    const senderTag =
      m.sender === "admin"
        ? `<div style="font-size:0.72rem;font-weight:800;color:var(--primary);margin-bottom:2px;">${esc(m.sender_name || "پشتیبانی مثلب")}</div>`
        : "";
    appendBotHtml(`
      ${senderTag}
      ${m.body ? `<div>${esc(m.body).replace(/\n/g, "<br/>")}</div>` : ""}
      ${imgHtml}
      <div class="mlchat-bubble-meta"><span>${fmtTime(m.created_at)}</span></div>
    `);
    return m.sender === "admin";
  }

  function showTypingBriefly(fn) {
    const id = "mlChatTyping_" + Date.now();
    appendBotHtml('<div class="mlchat-typing"><span></span><span></span><span></span></div>', id);
    setTimeout(() => {
      const el = $(id);
      if (el) el.remove();
      fn();
    }, 260);
  }

  // ---- INTERACTIVE SMART MENU (MAZ-STYLE STACKED DEEP-NAVY PILLS + CUSTOM MATHLAB TOOLS) ----
  function renderWelcomeMenu() {
    const cfg = getChatConfig();
    const faqBtns = (cfg.chat_faq_items || [])
      .map(
        (f) =>
          `<button type="button" class="mlchat-menu-btn" data-chat-action="faq" data-faq-id="${esc(f.id)}">${esc(f.label)}</button>`
      )
      .join("");

    appendBotHtml(`
      <div><strong>${esc(cfg.chat_welcome)}</strong></div>
      <div class="mlchat-menu-stack">
        ${faqBtns}
        <button type="button" class="mlchat-menu-btn" data-chat-action="menu-courses">📚 راهنمای خرید و انتخاب دوره مناسب</button>
        <button type="button" class="mlchat-menu-btn" data-chat-action="menu-exams">📝 راهنمای آزمون‌های آنلاین و کارنامه</button>
        <button type="button" class="mlchat-menu-btn" data-chat-action="menu-activate">🔑 مشکل فعال‌سازی کد اشتراک / پخش ویدیو</button>
        <button type="button" class="mlchat-menu-btn" data-chat-action="menu-orders">📦 پیگیری وضعیت سفارش و پرداخت من</button>
        <button type="button" class="mlchat-menu-btn" data-chat-action="menu-calc">🧮 محاسبه‌گر سریع درصد و تراز ریاضی</button>
        <button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live">💬 گفتگوی آنلاین مستقیم با مدرس / پشتیبان</button>
      </div>
    `);
  }

  function handleFaqClick(faqId) {
    const cfg = getChatConfig();
    const item = (cfg.chat_faq_items || []).find((f) => f.id === faqId);
    if (!item) return;
    appendUserBubble(item.label, "", "", "✓✓");
    showTypingBriefly(() => {
      let actionHtml = "";
      if (item.action_tab) {
        actionHtml = `<button type="button" class="mlchat-menu-btn soft mt-8" data-chat-action="goto-tab" data-target-tab="${esc(item.action_tab)}">${esc(item.action_label || "مشاهده بخش مربوطه")}</button>`;
      } else if (item.action_url) {
        actionHtml = `<a class="mlchat-menu-btn soft mt-8" style="display:block;text-decoration:none;" href="${esc(safeHref(item.action_url))}" target="_blank" rel="noopener noreferrer">${esc(item.action_label || "باز کردن لینک")}</a>`;
      }
      appendBotHtml(`<div>${esc(item.reply).replace(/\n/g, "<br/>")}</div>${actionHtml}`);
    });
  }

  function handleMenuCourses() {
    appendUserBubble("📚 راهنمای خرید و انتخاب دوره مناسب", "", "", "✓✓");
    showTypingBriefly(() => {
      const courses = getBridge().getCourses?.() || [];
      if (!courses.length) {
        appendBotHtml(`
          <div>هم‌اکنون در حال آماده‌سازی دوره‌های جدید هستیم؛ برای مشاوره اختصاصی می‌تونی مستقیم با پشتیبان گفتگو کنی.</div>
          <div class="mlchat-menu-stack">
            <button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live" data-topic="مشاوره انتخاب دوره">💬 مشاوره مستقیم با مدرس</button>
          </div>`);
        return;
      }
      const itemsHtml = courses
        .slice(0, 4)
        .map(
          (c) => `
          <div class="mlchat-mini-item">
            <strong>${esc(c.title)}</strong>
            <small>${esc(c.topic)} • ${c.is_paid ? fmtToman(c.effective_price_toman) : "رایگان"}</small>
            <button type="button" class="mlchat-menu-btn soft mt-8" style="padding:6px 10px;font-size:0.76rem;" data-chat-action="open-course" data-id="${esc(c.id)}">مشاهده سرفصل و ثبت‌نام</button>
          </div>`
        )
        .join("");
      appendBotHtml(`
        <div>این دوره‌ها هم‌اکنون روی سایت فعال هستند (برای ثبت‌نام مستقیم روی هر دوره بزن):</div>
        ${itemsHtml}
        <div class="mlchat-menu-stack">
          <button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live" data-topic="مشاوره خرید دوره">سوال خاصی درباره دوره‌ها دارم 💬</button>
        </div>`);
    });
  }

  function handleMenuExams() {
    appendUserBubble("📝 راهنمای آزمون‌های آنلاین و کارنامه", "", "", "✓✓");
    showTypingBriefly(() => {
      const exams = getBridge().getExams?.() || [];
      const exHtml = exams
        .slice(0, 3)
        .map(
          (ex) => `
          <div class="mlchat-mini-item">
            <strong>${esc(ex.title)}</strong>
            <small>${toFa(ex.duration_minutes)} دقیقه • ${toFa((ex.questions || []).length)} سوال تستی</small>
            <button type="button" class="mlchat-menu-btn soft mt-8" style="padding:6px 10px;font-size:0.76rem;" data-chat-action="start-exam" data-id="${esc(ex.id)}">شروع مستقیم آزمون</button>
          </div>`
        )
        .join("");
      appendBotHtml(`
        <div>تمام آزمون‌های مثلب <strong>رایگان</strong> هستند، پاسخ‌ها حین آزمون خودکار ذخیره می‌شن و در پایان <strong>درصد با نمره منفی، تراز تخمینی، رتبه زنده و کارنامه مبحثی</strong> دریافت می‌کنی.</div>
        ${exHtml || '<div class="mt-8">از تب «آزمون‌های آنلاین» می‌تونی همه آزمون‌ها را ببینی.</div>'}
      `);
    });
  }

  function handleMenuActivate() {
    appendUserBubble("🔑 مشکل فعال‌سازی کد اشتراک / پخش ویدیو", "", "", "✓✓");
    showTypingBriefly(() => {
      appendBotHtml(`
        <div><strong>راهنمای سریع فعال‌سازی و رفع مشکل پخش:</strong></div>
        <div class="mlchat-mini-item">
          <strong>۱. فعال‌سازی یک‌کلیکی</strong>
          <small>وارد «پنل کاربری من ← دوره‌های من» شو و روی دکمه «فعال‌سازی و ورود به کلاس‌های دوره» بزن تا کد خودکار ثبت شه.</small>
        </div>
        <div class="mlchat-mini-item">
          <strong>۲. پیام تکمیل سقف دستگاه</strong>
          <small>هر کد روی سقف دستگاه مشخص (معمولاً ۲ دستگاه) قفل می‌شه. اگر مرورگرت عوض شده، به ما پیام بده تا دستگاهت رو ریست کنیم.</small>
        </div>
        <div class="mlchat-menu-stack">
          <button type="button" class="mlchat-menu-btn soft" data-chat-action="goto-tab" data-target-tab="lessons">ورود به بخش کلاس‌ها و کد اشتراک</button>
          <button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live" data-topic="مشکل کد اشتراک و ویدیو">هنوز مشکل دارم — گفتگو با پشتیبان 💬</button>
        </div>
      `);
    });
  }

  function handleMenuOrders() {
    appendUserBubble("📦 پیگیری وضعیت سفارش و پرداخت من", "", "", "✓✓");
    showTypingBriefly(() => {
      const user = getBridge().getUser?.();
      if (!user) {
        appendBotHtml(`
          <div>برای مشاهده وضعیت لحظه‌ای سفارش‌ها و کد اشتراک، ابتدا وارد حساب کاربری خودت شو یا با پشتیبان گفتگو کن:</div>
          <div class="mlchat-menu-stack">
            <button type="button" class="mlchat-menu-btn soft" data-chat-action="goto-tab" data-target-tab="account">ورود به پنل کاربری من</button>
            <button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live" data-topic="پیگیری پرداخت و سفارش">پیگیری مستقیم با پشتیبان 💬</button>
          </div>`);
        return;
      }
      const orders = getBridge().getUserOrders?.() || [];
      if (!orders.length) {
        appendBotHtml(`<div>سلام ${esc(user.full_name)}! هنوز سفارشی برای حساب شما ثبت نشده است. اگر مبلغی واریز کرده‌ای، مستقیم به ما پیام بده:</div>
          <div class="mlchat-menu-stack"><button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live" data-topic="پیگیری پرداخت">ارسال رسید برای پشتیبان 💬</button></div>`);
        return;
      }
      const stLabels = {
        paid: "✅ تایید نهایی شده",
        provisional: "⚡ فعال موقت (در انتظار تایید نهایی)",
        pending_review: "⏳ در انتظار تایید مدرس",
        rejected: "❌ رد شده",
        revoked_fraud: "⛔ ابطال امنیتی",
      };
      const rowsHtml = orders
        .slice(0, 3)
        .map(
          (o) => `
          <div class="mlchat-mini-item">
            <strong>${esc(o.course_title || "سفارش دوره")} (${esc(o.order_code)})</strong>
            <small>${fmtToman(o.payable_amount_toman || o.amount_toman)} • ${stLabels[o.status] || esc(o.status)}</small>
            ${o.issued_code_plain ? `<div class="mt-8"><code style="direction:ltr;font-weight:800;color:var(--primary);">${esc(o.issued_code_plain)}</code></div>` : ""}
          </div>`
        )
        .join("");
      appendBotHtml(`
        <div>آخرین سفارش‌های ثبت‌شده برای <strong>${esc(user.full_name)}</strong>:</div>
        ${rowsHtml}
        <div class="mlchat-menu-stack">
          <button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live" data-topic="پیگیری سفارش">نیاز به راهنمایی درباره این سفارش دارم 💬</button>
        </div>`);
    });
  }

  function handleMenuCalc() {
    appendUserBubble("🧮 محاسبه‌گر سریع درصد و تراز ریاضی", "", "", "✓✓");
    const cid = "mlCalc_" + Date.now();
    showTypingBriefly(() => {
      appendBotHtml(`
        <div><strong>محاسبه‌گر آنی درصد کنکوری (با نمره منفی استاندارد):</strong></div>
        <div class="mlchat-calc-grid">
          <input type="number" id="${cid}_t" placeholder="تعداد کل" min="1" max="200" value="30" />
          <input type="number" id="${cid}_c" placeholder="صحیح" min="0" max="200" />
          <input type="number" id="${cid}_w" placeholder="غلط" min="0" max="200" />
        </div>
        <button type="button" class="mlchat-menu-btn accent" data-chat-action="run-calc" data-cid="${cid}">محاسبه درصد و تراز تخمینی</button>
        <div id="${cid}_out" class="mt-8"></div>
      `);
    });
  }

  function runInlineCalc(cid) {
    const total = Number($(`${cid}_t`)?.value || 0);
    const correct = Number($(`${cid}_c`)?.value || 0);
    const wrong = Number($(`${cid}_w`)?.value || 0);
    const out = $(`${cid}_out`);
    if (!out) return;
    if (total < 1 || correct < 0 || wrong < 0 || correct + wrong > total) {
      out.innerHTML = '<div class="msg err mb-0" style="padding:7px 10px;font-size:0.78rem;">مجموع صحیح و غلط نمی‌تواند بیشتر از تعداد کل سوالات باشد!</div>';
      return;
    }
    const blank = total - correct - wrong;
    const pct = Math.round(((3 * correct - wrong) / (3 * total)) * 10000) / 100;
    const taraz = Math.round(Math.max(1000, Math.min(10000, 5000 + pct * 50)));
    const tip =
      pct >= 65
        ? "عالی! روی مدیریت زمان و تست‌های چالشی تمرکز کن."
        : pct >= 35
        ? "مسیر خوبی داری؛ تحلیل اشتباهات آزمون‌ها درصدت رو جهش می‌ده."
        : "روی تست‌های پایه‌ای و جزوه‌های آموزشی هر مبحث تمرکز کن.";
    out.innerHTML = `
      <div class="mlchat-mini-item" style="background:var(--ok-soft);border-color:var(--ok-border);">
        <strong style="color:var(--ok);">درصد کنکوری: ${toFa(pct)}% &nbsp;|&nbsp; تراز تخمینی: ${toFa(taraz)}</strong>
        <small>نزده: ${toFa(blank)} سوال • ${tip}</small>
      </div>`;
    scrollToBottom();
  }

  // ---- LIVE HUMAN CHAT FLOW (AUTO-DETECT STUDENT OR MAZ-STYLE INLINE PHONE CARD) ----
  async function initiateLiveChatFlow(topic = "پشتیبانی آنلاین") {
    pendingTopic = topic || "پشتیبانی آنلاین";
    if (chatSession && chatSession.status === "open") {
      enableComposer(true);
      $("mlChatInput")?.focus();
      return;
    }

    // If logged in OR has existing localStorage token -> resume/start immediately with ZERO form friction!
    const user = getBridge().getUser?.();
    if (user || chatToken) {
      try {
        await startOrResumeServerSession({
          name: user ? user.full_name : "",
          phone: user ? user.phone : "",
          topic: pendingTopic,
        });
        return;
      } catch {}
    }

    // Guest visitor -> show crisp Maz-style inline verification card!
    const fid = "mlGuestForm_" + Date.now();
    appendBotHtml(`
      <div>جهت شروع گفتگوی آنلاین با پشتیبان مثلب، نام و شماره موبایل خود را وارد کنید:</div>
      <div class="mlchat-inline-form mt-8">
        <input id="${fid}_name" placeholder="نام و نام خانوادگی (مثلاً: سارا محمدی)" autocomplete="name" />
        <input id="${fid}_phone" dir="ltr" placeholder="نمونه: 09123456789" autocomplete="tel" />
        <div id="${fid}_err" style="color:var(--bad);font-size:0.76rem;margin-bottom:6px;"></div>
        <button type="button" class="mlchat-menu-btn accent" data-chat-action="submit-guest-start" data-fid="${fid}">شروع گفتگوی آنلاین</button>
      </div>
    `);
  }

  async function submitGuestStart(fid) {
    const name = ($(`${fid}_name`)?.value || "").trim();
    const phone = ($(`${fid}_phone`)?.value || "").trim();
    const errEl = $(`${fid}_err`);
    if (errEl) errEl.textContent = "";
    try {
      await startOrResumeServerSession({ name, phone, topic: pendingTopic });
    } catch (e) {
      if (errEl) errEl.textContent = e.message;
    }
  }

  async function startOrResumeServerSession({ name, phone, topic }) {
    const res = await chatApi("/api/chat/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone, topic }),
    });
    chatSession = res.session;
    if (res.chat_token) {
      chatToken = res.chat_token;
      try { localStorage.setItem(CHAT_TOKEN_KEY, chatToken); } catch {}
    }
    isLiveMode = true;
    enableComposer(true);
    (res.messages || []).forEach((m) => appendServerMessage(m));
    startAdaptivePolling();
    $("mlChatInput")?.focus();
  }

  function enableComposer(active) {
    const comp = $("mlChatComposer");
    const inp = $("mlChatInput");
    if (comp) comp.classList.toggle("hidden", !active);
    if (inp) inp.disabled = !active;
  }

  async function sendVisitorMessage(textOverride = "", attachmentUrl = "") {
    const inp = $("mlChatInput");
    const text = (textOverride || (inp ? inp.value : "")).trim();
    if (!text && !attachmentUrl) return;

    if (!chatSession || chatSession.status !== "open") {
      await initiateLiveChatFlow("پشتیبانی آنلاین");
      if (!chatSession) return;
    }

    if (inp && !textOverride) inp.value = "";
    const tempId = "mlTmp_" + Date.now();
    // 0ms Optimistic UI render!
    appendUserBubble(text, attachmentUrl, "", "🕒", tempId);

    try {
      const res = await chatApi("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, attachment_url: attachmentUrl }),
      });
      const m = res.message;
      if (m && m.id) {
        renderedServerIds.add(Number(m.id));
        if (Number(m.id) > lastMessageId) lastMessageId = Number(m.id);
      }
      const tickEl = $(tempId)?.querySelector(".mlchat-tick");
      if (tickEl) tickEl.textContent = "✓✓";
    } catch (e) {
      const tickEl = $(tempId)?.querySelector(".mlchat-tick");
      if (tickEl) tickEl.textContent = "⚠️";
      appendBotHtml(`<div style="color:var(--bad);">${esc(e.message)}</div>`);
    }
  }

  async function handleChatImageUpload(file) {
    if (!file) return;
    if (!chatSession) {
      await initiateLiveChatFlow("ارسال تصویر");
      if (!chatSession) return;
    }
    const statusRow = appendBotHtml("<div>در حال ارسال امن تصویر... ⏳</div>");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const up = await chatApi("/api/chat/upload", { method: "POST", body: fd });
      if (statusRow) statusRow.remove();
      if (up.attachment_url) {
        await sendVisitorMessage("", up.attachment_url);
      }
    } catch (e) {
      if (statusRow) statusRow.remove();
      appendBotHtml(`<div style="color:var(--bad);">${esc(e.message)}</div>`);
    }
  }

  // ---- ADAPTIVE DELTA-CURSOR POLLING (2.5s OPEN, 15s MINIMIZED, PAUSED WHEN TAB HIDDEN) ----
  async function pollChatDelta() {
    if (!chatToken && !getBridge().getUser?.()) return;
    if (document.visibilityState === "hidden") return;
    try {
      const res = await chatApi(
        `/api/chat/messages?after_id=${encodeURIComponent(lastMessageId)}&read=${isOpen ? "1" : "0"}`
      );
      if (!res.active || !res.session) return;
      chatSession = res.session;
      const msgs = res.messages || [];
      let newAdminMsg = false;
      for (const m of msgs) {
        if (appendServerMessage(m)) newAdminMsg = true;
      }
      if (newAdminMsg) {
        playChime();
        if (!isOpen) {
          unreadCount = Math.max(unreadCount + 1, Number(res.session.unread_visitor || 1));
          updateUnreadBadge();
        }
      } else if (!isOpen) {
        unreadCount = Number(res.session.unread_visitor || 0);
        updateUnreadBadge();
      }
      if (res.session.status === "closed" && isLiveMode) {
        isLiveMode = false;
        enableComposer(false);
        appendBotHtml(`
          <div>این گفتگو توسط پشتیبان بسته شد. هر زمان سوال جدیدی داشتی می‌تونی گفتگوی جدید باز کنی!</div>
          <div class="mlchat-menu-stack"><button type="button" class="mlchat-menu-btn accent" data-chat-action="menu-live">شروع گفتگوی جدید</button></div>`);
      }
    } catch {}
  }

  function startAdaptivePolling() {
    clearInterval(pollTimer);
    if (!chatToken && !getBridge().getUser?.()) return;
    const ms = isOpen ? 2500 : 15000;
    pollTimer = setInterval(pollChatDelta, ms);
  }

  // ---- OPEN / CLOSE WIDGET ----
  function openChatWindow() {
    isOpen = true;
    unreadCount = 0;
    updateUnreadBadge();
    const greet = $("mlChatGreet");
    if (greet) greet.classList.add("hidden");
    const win = $("mlChatWindow");
    if (win) win.classList.remove("hidden");
    applyConfigToHeader();

    if (!initializedUI) {
      initializedUI = true;
      renderWelcomeMenu();
      // Silently check if visitor has an existing active session to restore history!
      if (chatToken || getBridge().getUser?.()) {
        chatApi("/api/chat/messages?after_id=0&read=1")
          .then((res) => {
            if (res.active && res.session && res.session.status === "open" && (res.messages || []).length) {
              chatSession = res.session;
              isLiveMode = true;
              enableComposer(true);
              res.messages.forEach((m) => appendServerMessage(m));
            }
          })
          .catch(() => {});
      }
    } else if (chatSession) {
      pollChatDelta();
    }
    startAdaptivePolling();
    scrollToBottom();
  }

  function closeChatWindow() {
    isOpen = false;
    const win = $("mlChatWindow");
    if (win) win.classList.add("hidden");
    startAdaptivePolling();
  }

  function toggleMute() {
    isMuted = !isMuted;
    try { localStorage.setItem(CHAT_MUTE_KEY, isMuted ? "1" : "0"); } catch {}
    const btn = $("mlChatMuteBtn");
    if (btn) btn.title = isMuted ? "روشن کردن صدای اعلان" : "بی‌صدا کردن اعلان";
    if (btn) btn.style.opacity = isMuted ? "0.5" : "1";
  }

  // ---- EVENT DELEGATION (STRICT CSP: ZERO INLINE HANDLERS) ----
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-chat-action]");
    if (!el) return;
    const act = el.dataset.chatAction;
    switch (act) {
      case "toggle-chat": return isOpen ? closeChatWindow() : openChatWindow();
      case "open-chat": return openChatWindow();
      case "close-chat": return closeChatWindow();
      case "dismiss-greet":
        e.stopPropagation();
        if ($("mlChatGreet")) $("mlChatGreet").classList.add("hidden");
        try { localStorage.setItem(CHAT_GREET_DISMISSED_KEY, "1"); } catch {}
        return;
      case "toggle-mute": return toggleMute();
      case "show-menu": return renderWelcomeMenu();
      case "faq": return handleFaqClick(el.dataset.faqId || "");
      case "menu-courses": return handleMenuCourses();
      case "menu-exams": return handleMenuExams();
      case "menu-activate": return handleMenuActivate();
      case "menu-orders": return handleMenuOrders();
      case "menu-calc": return handleMenuCalc();
      case "run-calc": return runInlineCalc(el.dataset.cid || "");
      case "menu-live": return initiateLiveChatFlow(el.dataset.topic || "پشتیبانی آنلاین");
      case "submit-guest-start": return submitGuestStart(el.dataset.fid || "");
      case "send-msg": return sendVisitorMessage();
      case "pick-attach": return $("mlChatFileInput")?.click();
      case "goto-tab":
        closeChatWindow();
        getBridge().showTab?.(el.dataset.targetTab || "home");
        return;
      case "open-course":
        closeChatWindow();
        getBridge().showTab?.("home");
        getBridge().openCheckout?.(el.dataset.id || "");
        return;
      case "start-exam":
        closeChatWindow();
        getBridge().showTab?.("exams");
        getBridge().startExam?.(el.dataset.id || "");
        return;
      case "zoom-img":
        window.open(safeHref(el.dataset.src || ""), "_blank", "noopener,noreferrer");
        return;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if (isOpen && chatSession) pollChatDelta();
      startAdaptivePolling();
    } else {
      clearInterval(pollTimer);
    }
  });

  window.addEventListener("mathlab:bootstrap-ready", () => {
    applyConfigToHeader();
    if (chatToken || getBridge().getUser?.()) startAdaptivePolling();
  });

  window.addEventListener("DOMContentLoaded", () => {
    try {
      chatToken = localStorage.getItem(CHAT_TOKEN_KEY) || "";
      isMuted = localStorage.getItem(CHAT_MUTE_KEY) === "1";
    } catch {}

    const btnMute = $("mlChatMuteBtn");
    if (btnMute && isMuted) btnMute.style.opacity = "0.5";

    const form = $("mlChatComposer");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        sendVisitorMessage();
      });
    }

    const fileInp = $("mlChatFileInput");
    if (fileInp) {
      fileInp.addEventListener("change", () => {
        const f = fileInp.files && fileInp.files[0];
        fileInp.value = "";
        if (f) handleChatImageUpload(f);
      });
    }

    applyConfigToHeader();

    // Gentle non-intrusive greeting bubble after 4.5s (only if never dismissed & closed)
    setTimeout(() => {
      try {
        if (!isOpen && !localStorage.getItem(CHAT_GREET_DISMISSED_KEY)) {
          const g = $("mlChatGreet");
          if (g) g.classList.remove("hidden");
        }
      } catch {}
    }, 4500);

    // Background unread check if visitor already has a chat token
    if (chatToken) {
      pollChatDelta();
      startAdaptivePolling();
    }
  });
})();
