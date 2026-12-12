/**
 * MATHLAB Academy UI v7.1 — Strict-CSP, Zero-Framework Frontend Client
 * - 100% compatible with Cloudflare Workers v7.0 (Telegram Vault + Floating S3 + D1 Edge)
 * - 0ms Instant Hydrate (localStorage + SWR Service Worker + Single /api/bootstrap)
 * - Clean Academic UX: Topic filters, Instant Search, Answer-Sheet Navigator, Analytical Karnameh
 * - Hidden Owner Workspace: Ctrl+Shift+A / 5 rapid taps on brand logo / #admin
 */
(() => {
  "use strict";

  const API = window.location.origin;
  const DRAFT_KEY = "mathlab_active_exam_draft_v4";
  const QUEUE_KEY = "mathlab_pending_submissions_v4";
  const BOOT_CACHE_KEY = "mathlab_bootstrap_cache_v85";
  const THEME_KEY = "mathlab_theme_v71";
  const DEVICE_ID_KEY = "mathlab_device_fingerprint_v5";

  let coursesCache = [];
  let paymentConfig = { gateways: [], card_to_card: null };
  let coursePriceFilter = "all";
  let courseSearchQuery = "";
  let currentUser = null;
  let userEnrollments = [];
  let userOrders = [];
  let userExamHistory = [];
  let pendingCheckoutCourseId = null;
  let activeCheckoutCourse = null;
  let selectedGatewayId = "";
  let activeSmartOrder = null;
  let activeC2cQuote = null;
  let chatConfigCache = null;
  let adminChatSessions = [];
  let activeAdminChatId = '';
  let activeAdminChatLastId = 0;
  let adminChatPollTimer = null;
  let smartPollTimer = null;
  let smartTickTimer = null;

  let katexReadyPromise = null;
  let hlsReadyPromise = null;
  let d1Bookmark = "";
  let turnstileSiteKey = null;
  let turnstileWidgetId = null;

  let examsCache = [];
  let lessonsCache = [];
  let vaultVideosCache = [];
  let examTopicFilter = "all";
  let lessonTopicFilter = "all";
  let examSearchQuery = "";
  let lessonSearchQuery = "";

  let currentExam = null;
  let currentAnswers = {};
  let currentSessionKey = null;
  let timerInterval = null;
  let startedAt = 0;
  let lastKarnamehRes = null;
  let activeReviewFilter = "all";

  let activeMultipart = null;
  let activeHlsInstance = null;
  let watermarkTimer = null;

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

  function toFaDigits(v) {
    return String(v ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  }

  function formatToman(num) {
    const n = Math.floor(Number(num || 0));
    if (n <= 0) return "رایگان";
    return toFaDigits(n.toLocaleString("en-US")) + " تومان";
  }

  async function copyText(text, btnEl) {
    try {
      await navigator.clipboard.writeText(String(text));
      if (btnEl) {
        const old = btnEl.textContent;
        btnEl.textContent = "کپی شد!";
        setTimeout(() => { btnEl.textContent = old; }, 1600);
      }
    } catch {
      prompt("کد را کپی کنید:", String(text));
    }
  }

  // ---- THEME (ACADEMIC LIGHT DEFAULT + OPTIONAL REFINED DARK) ----
  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    const icon = $("themeIcon");
    if (icon) icon.innerHTML = `<use href="${isDark ? "#i-sun" : "#i-moon"}"/>`;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#0f172a" : "#1d4ed8");
    try { localStorage.setItem(THEME_KEY, isDark ? "dark" : "light"); } catch {}
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(cur === "dark" ? "light" : "dark");
  }

  // ---- NON-BLOCKING ASSET LOADERS ----
  function loadStylesheetAsync(href, id) {
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }

  function loadScriptAsync(src, id) {
    return new Promise((resolve, reject) => {
      if (document.getElementById(id)) return resolve();
      const s = document.createElement("script");
      s.id = id;
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  function ensureKatexLoaded() {
    if (window.renderMathInElement) return Promise.resolve();
    if (!katexReadyPromise) {
      loadStylesheetAsync("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css", "katex-css");
      katexReadyPromise = loadScriptAsync(
        "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js",
        "katex-js"
      ).then(() =>
        loadScriptAsync(
          "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js",
          "katex-auto-js"
        )
      );
    }
    return katexReadyPromise;
  }

  function ensureHlsLoaded() {
    if (window.Hls) return Promise.resolve();
    if (!hlsReadyPromise) {
      hlsReadyPromise = loadScriptAsync(
        "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js",
        "hls-js"
      );
    }
    return hlsReadyPromise;
  }

  function renderMath(el) {
    const run = () => {
      if (window.renderMathInElement) {
        window.renderMathInElement(el || document.body, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false },
          ],
        });
      }
    };
    if (window.renderMathInElement) return run();
    ensureKatexLoaded().then(run).catch(() => {});
  }

  async function apiFetch(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    if (d1Bookmark) headers["X-D1-Bookmark"] = d1Bookmark;
    const res = await fetch(API + path, {
      credentials: "same-origin",
      ...opts,
      headers,
    });
    const nextBm = res.headers.get("X-D1-Bookmark");
    if (nextBm) d1Bookmark = nextBm;

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.detail || "خطای ارتباط با سرور");
      err.status = res.status;
      err.retryable = Boolean(data.retryable || res.status === 429 || res.status >= 500);
      throw err;
    }
    return data;
  }

  function loadTurnstileScript(siteKey) {
    if (!siteKey || document.getElementById("cf-turnstile-script")) return;
    const s = document.createElement("script");
    s.id = "cf-turnstile-script";
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.defer = true;
    s.onload = () => mountTurnstile("loginTurnstileSlot");
    document.head.appendChild(s);
  }

  function mountTurnstile(containerId) {
    if (!turnstileSiteKey || !window.turnstile) return;
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = "";
    turnstileWidgetId = window.turnstile.render(el, {
      sitekey: turnstileSiteKey,
      theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
    });
  }

  function getTurnstileToken() {
    if (!turnstileSiteKey || !window.turnstile || turnstileWidgetId === null) return "";
    return window.turnstile.getResponse(turnstileWidgetId) || "";
  }

  // ---- NAVIGATION (SIDEBAR + MOBILE BOTTOM BAR + ADMIN SUB-TABS) ----
  const TAB_TITLES = {
    home: "دوره‌های آموزشی رایگان و ویژه",
    exams: "آزمون‌های آنلاین و کارنامه تحلیلی",
    lessons: "کلاس‌های تدریس و جزوات PDF",
    account: "پنل کاربری دانش‌آموز",
    admin: "میز کار مدیریت مدرس",
  };

  function showTab(name) {
    ["home", "exams", "lessons", "account", "admin"].forEach((t) => {
      const sec = $("tab-" + t);
      if (sec) sec.classList.toggle("hidden", t !== name);
    });
    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === name);
    });
    const titleEl = $("topbarPageTitle");
    if (titleEl && TAB_TITLES[name]) titleEl.textContent = TAB_TITLES[name];
    if (name === "admin") {
      checkAdminSession();
      previewExamJson();
    } else if (name === "account") {
      refreshUserAccount();
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function showAdminSection(secKey) {
    ["courses", "orders", "overview", "codes", "content", "chat", "reports"].forEach((k) => {
      const el = $("admin-sec-" + k);
      if (el) el.classList.toggle("hidden", k !== secKey);
    });
    document.querySelectorAll("[data-admin-sec]").forEach((b) => {
      b.classList.toggle("active", b.dataset.adminSec === secKey);
    });
    clearInterval(adminChatPollTimer);
    if (secKey === "chat") {
      loadAdminChatSessions();
      loadAdminChatSettings();
      adminChatPollTimer = setInterval(() => {
        loadAdminChatSessions(true);
        if (activeAdminChatId) pollActiveAdminChatDelta();
      }, 4000);
    }
  }

  function showUserSection(secKey) {
    ["courses", "exams", "orders", "profile"].forEach((k) => {
      const el = $("user-sec-" + k);
      if (el) el.classList.toggle("hidden", k !== secKey);
    });
    document.querySelectorAll("[data-user-sec]").forEach((b) => {
      b.classList.toggle("active", b.dataset.userSec === secKey);
    });
  }

  function updateSummaryCounters() {
    const totalLessons = (vaultVideosCache?.length || 0) + (lessonsCache?.length || 0);
    if ($("sideCourseCount")) $("sideCourseCount").textContent = toFaDigits(coursesCache.length);
    if ($("heroCourseCount")) $("heroCourseCount").textContent = toFaDigits(coursesCache.length);
    if ($("sideExamCount")) $("sideExamCount").textContent = toFaDigits(examsCache.length);
    if ($("sideLessonCount")) $("sideLessonCount").textContent = toFaDigits(totalLessons);
    if ($("heroExamCount")) $("heroExamCount").textContent = toFaDigits(examsCache.length);
    if ($("heroVideoCount")) $("heroVideoCount").textContent = toFaDigits(totalLessons);
  }

  // ---- TOPIC EXTRACTION & FILTER PILLS ----
  function getExamTopics(ex) {
    const set = new Set();
    (ex.questions || []).forEach((q) => {
      if (q.topic) set.add(String(q.topic).trim());
    });
    (ex.tags || []).forEach((t) => {
      if (t) set.add(String(t).trim());
    });
    return Array.from(set);
  }

  function renderTopicPills(containerId, topics, activeTopic, actionName) {
    const box = $(containerId);
    if (!box) return;
    const unique = Array.from(new Set(topics.filter(Boolean)));
    if (unique.length < 1) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = [
      `<button class="pill ${activeTopic === "all" ? "active" : ""}" data-action="${actionName}" data-topic="all">همه مباحث</button>`,
      ...unique.map(
        (t) =>
          `<button class="pill ${activeTopic === t ? "active" : ""}" data-action="${actionName}" data-topic="${esc(t)}">${esc(t)}</button>`
      ),
    ].join("");
  }

  function renderExamsList(list) {
    examsCache = list || [];
    updateSummaryCounters();

    const allTopics = [];
    examsCache.forEach((ex) => getExamTopics(ex).forEach((t) => allTopics.push(t)));
    renderTopicPills("examTopicPills", allTopics, examTopicFilter, "filter-exam-topic");

    const box = $("examsGrid");
    if (!box) return;

    const q = examSearchQuery.trim().toLowerCase();
    const filtered = examsCache.filter((ex) => {
      const topics = getExamTopics(ex);
      const topicOk = examTopicFilter === "all" || topics.includes(examTopicFilter);
      const searchOk =
        !q ||
        String(ex.title || "").toLowerCase().includes(q) ||
        String(ex.subtitle || "").toLowerCase().includes(q) ||
        topics.some((t) => t.toLowerCase().includes(q));
      return topicOk && searchOk;
    });

    if (!filtered.length) {
      box.innerHTML = `<div class="empty-state">
        <svg class="ic ic-lg"><use href="#i-exam"/></svg>
        <strong>${examsCache.length ? "آزمونی با این فیلتر پیدا نشد" : "هنوز آزمونی منتشر نشده است"}</strong>
        <span>${examsCache.length ? "فیلتر مبحث یا عبارت جستجو را تغییر دهید." : "به زودی اولین آزمون ریاضی کنکور در این بخش قرار می‌گیرد."}</span>
      </div>`;
      return;
    }

    box.innerHTML = filtered
      .map((ex) => {
        const topics = getExamTopics(ex);
        const primaryTopic = topics[0] || "ریاضی کنکور";
        const qCount = (ex.questions || []).length;
        return `
          <article class="exam-card">
            <div class="exam-card-head">
              <span class="badge">${esc(primaryTopic)}</span>
              <span class="badge ok">نمره منفی استاندارد</span>
            </div>
            <h3 class="exam-card-title"><a href="/exam/${encodeURIComponent(ex.id)}" style="color:inherit;text-decoration:none;">${esc(ex.title)}</a></h3>
            <p class="exam-card-desc">${esc(ex.subtitle || "آزمون استاندارد با کارنامه تحلیلی و درصد مبحثی")}</p>
            <div class="exam-meta-strip">
              <span class="exam-meta-item tnum">
                <svg class="ic ic-sm"><use href="#i-clock"/></svg>
                ${toFaDigits(Number(ex.duration_minutes))} دقیقه
              </span>
              <span class="exam-meta-item tnum">
                <svg class="ic ic-sm"><use href="#i-exam"/></svg>
                ${toFaDigits(qCount)} سوال تستی
              </span>
            </div>
            <button class="btn full" data-action="start-exam" data-id="${esc(ex.id)}">
              <span>شروع آزمون</span>
              <svg class="ic ic-sm"><use href="#i-arrow-left"/></svg>
            </button>
          </article>`;
      })
      .join("");
  }

  function renderLessonsAndVaultFiltered() {
    const allTopics = [
      ...vaultVideosCache.map((v) => v.topic),
      ...lessonsCache.map((l) => l.topic),
    ];
    renderTopicPills("lessonTopicPills", allTopics, lessonTopicFilter, "filter-lesson-topic");
    renderVaultVideosList(vaultVideosCache, true);
    renderLessonsList(lessonsCache, true);
  }

  function renderVideoEmbed(rawUrl) {
    const url = safeHref(rawUrl);
    if (url === "#") return "";
    const aparatMatch = url.match(/aparat\.com\/v\/([a-zA-Z0-9_-]+)/i);
    if (aparatMatch) {
      const vid = encodeURIComponent(aparatMatch[1]);
      return `<div class="video-wrap"><iframe class="video-iframe" src="https://www.aparat.com/video/video/embed/videohash/${vid}/vt/frame" allowfullscreen loading="lazy"></iframe></div>`;
    }
    if (/player\.arvancloud\.ir/i.test(url)) {
      return `<div class="video-wrap"><iframe class="video-iframe" src="${esc(url)}" allowfullscreen loading="lazy"></iframe></div>`;
    }
    if (/\.(mp4|webm|m4v)(\?|$)/i.test(url)) {
      return `<div class="video-wrap"><video class="video-player" controls preload="metadata" playsinline src="${esc(url)}"></video></div>`;
    }
    return "";
  }

  function renderLessonsList(lessons, skipPills = false) {
    lessonsCache = lessons || [];
    updateSummaryCounters();
    if (!skipPills) {
      const allTopics = [
        ...vaultVideosCache.map((v) => v.topic),
        ...lessonsCache.map((l) => l.topic),
      ];
      renderTopicPills("lessonTopicPills", allTopics, lessonTopicFilter, "filter-lesson-topic");
    }

    const box = $("lessonsGrid");
    if (!box) return;
    const q = lessonSearchQuery.trim().toLowerCase();
    const filtered = lessonsCache.filter((l) => {
      const tOk = lessonTopicFilter === "all" || l.topic === lessonTopicFilter;
      const sOk =
        !q ||
        String(l.title || "").toLowerCase().includes(q) ||
        String(l.topic || "").toLowerCase().includes(q) ||
        String(l.description || "").toLowerCase().includes(q);
      return tOk && sOk;
    });

    if (!filtered.length) {
      box.innerHTML = `<div class="empty-state">
        <svg class="ic ic-lg"><use href="#i-file"/></svg>
        <strong>${lessonsCache.length ? "تدریسی با این فیلتر یافت نشد" : "هنوز تدریس عمومی یا جزوه‌ای منتشر نشده است"}</strong>
        <span>${lessonsCache.length ? "فیلتر مبحث را تغییر دهید." : "تدریس‌ها و جزوات رایگان پس از انتشار اینجا نمایش داده می‌شوند."}</span>
      </div>`;
      return;
    }

    box.innerHTML = filtered
      .map(
        (l) => `
        <article class="card mb-0">
          <div class="card-row">
            <span class="badge">${esc(l.topic)}</span>
            <span class="badge ok">دسترسی آزاد</span>
          </div>
          <h3 class="exam-card-title mt-12">${esc(l.title)}</h3>
          <p class="card-sub">${esc(l.description || "")}</p>
          ${renderVideoEmbed(l.video_url)}
          <div class="btn-group mt-12">
            <a class="btn sm" href="${esc(safeHref(l.video_url))}" target="_blank" rel="noopener noreferrer">
              <svg class="ic ic-sm"><use href="#i-video"/></svg>
              <span>مشاهده ویدیو</span>
            </a>
            ${
              l.pdf_url
                ? `<a class="btn secondary sm" href="${esc(safeHref(l.pdf_url))}" target="_blank" rel="noopener noreferrer">
                    <svg class="ic ic-sm"><use href="#i-file"/></svg>
                    <span>دانلود جزوه PDF</span>
                   </a>`
                : ""
            }
          </div>
        </article>`
      )
      .join("");
  }

  function renderVaultVideosList(vids, skipPills = false) {
    vaultVideosCache = vids || [];
    updateSummaryCounters();
    if (!skipPills) {
      const allTopics = [
        ...vaultVideosCache.map((v) => v.topic),
        ...lessonsCache.map((l) => l.topic),
      ];
      renderTopicPills("lessonTopicPills", allTopics, lessonTopicFilter, "filter-lesson-topic");
    }

    const box = $("vaultVideosGrid");
    if (!box) return;
    const q = lessonSearchQuery.trim().toLowerCase();
    const filtered = vaultVideosCache.filter((v) => {
      const tOk = lessonTopicFilter === "all" || v.topic === lessonTopicFilter;
      const sOk =
        !q ||
        String(v.title || "").toLowerCase().includes(q) ||
        String(v.topic || "").toLowerCase().includes(q) ||
        String(v.description || "").toLowerCase().includes(q);
      return tOk && sOk;
    });

    if (!filtered.length) {
      box.innerHTML = `<div class="empty-state">
        <svg class="ic ic-lg"><use href="#i-video"/></svg>
        <strong>${vaultVideosCache.length ? "جلسه‌ای با این فیلتر پیدا نشد" : "هنوز جلسه اختصاصی‌ای منتشر نشده است"}</strong>
        <span>${vaultVideosCache.length ? "مبحث یا کلمه جستجو را تغییر دهید." : "جلسات ویدیویی دوره‌ها به محض بارگذاری در این بخش نمایش داده می‌شوند."}</span>
      </div>`;
      return;
    }

    box.innerHTML = filtered
      .map((v) => {
        const mins = v.duration_seconds
          ? `${toFaDigits(Math.max(1, Math.round(v.duration_seconds / 60)))} دقیقه`
          : "جلسه ویدیویی";
        const isLockedUI = v.is_locked && !v.can_play;
        const statusHtml = v.can_play
          ? `<span class="cover-status open"><svg class="ic ic-sm"><use href="#i-unlock"/></svg>${v.is_locked ? "فعال‌شده" : "رایگان"}</span>`
          : `<span class="cover-status locked"><svg class="ic ic-sm"><use href="#i-lock"/></svg>نیازمند کد دوره</span>`;

        return `
          <article class="course-card">
            <div class="course-cover ${isLockedUI ? "is-locked" : ""}">
              <div class="course-cover-top">
                <span class="cover-topic">${esc(v.topic)}</span>
                ${statusHtml}
              </div>
              <div class="cover-math-mark tnum">
                <span>${mins}</span>
                <span>•</span>
                <span>${toFaDigits(Number(v.size_mb))} مگابایت</span>
              </div>
            </div>
            <div class="course-body">
              <h3>${esc(v.title)}</h3>
              <p>${esc(v.description || "جلسه تدریس اختصاصی آکادمی ریاضی مثلب")}</p>
              <button class="btn full ${v.can_play ? "" : "secondary"}" data-action="play-vault" data-id="${esc(v.id)}">
                <svg class="ic ic-sm"><use href="${v.can_play ? "#i-video" : "#i-lock"}"/></svg>
                <span>${v.can_play ? "پخش جلسه تدریس" : "باز کردن با کد اشتراک"}</span>
              </button>
            </div>
          </article>`;
      })
      .join("");
  }

  // ---- ANTI-SPIKE SUBMISSION QUEUE ----
  function getPendingQueue() {
    try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); }
    catch { return []; }
  }

  function setPendingQueue(items) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    const badge = $("pendingQueueBadge");
    const banner = $("queueBanner");
    if (items.length > 0) {
      badge.textContent = `${toFaDigits(items.length)} کارنامه در صف ارسال`;
      badge.classList.remove("hidden");
      banner.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
      banner.classList.add("hidden");
    }
  }

  async function sendWithBackoffJitter(examId, payload, maxAttempts = 5, onRetry = null) {
    let attempt = 0;
    while (attempt < maxAttempts) {
      attempt++;
      try {
        return await apiFetch(`/api/exams/${encodeURIComponent(examId)}/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Idempotency-Key": payload.idempotency_key,
          },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        const isNetwork = !err.status;
        if ((!isNetwork && !err.retryable) || attempt >= maxAttempts) throw err;
        const baseDelay = Math.min(8000, 350 * Math.pow(2, attempt - 1));
        const jitter = Math.floor(Math.random() * 650);
        const waitMs = baseDelay + jitter;
        if (onRetry) onRetry(attempt, maxAttempts, waitMs);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }

  async function flushPendingQueue() {
    const queue = getPendingQueue();
    if (!queue.length) return;
    const remaining = [];
    for (const item of queue) {
      try {
        const res = await sendWithBackoffJitter(item.examId, item.payload, 3);
        renderKarnameh(res);
      } catch {
        remaining.push(item);
      }
    }
    setPendingQueue(remaining);
  }

  // ---- EXAMS & INTERACTIVE RUNNER ----
  async function loadExams() {
    try {
      const data = await apiFetch("/api/exams");
      renderExamsList(data.exams || []);
    } catch (e) {
      if ($("examsGrid")) $("examsGrid").innerHTML = `<div class="card msg err">${esc(e.message)}</div>`;
    }
  }

  function saveDraft() {
    if (!currentExam) return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        examId: currentExam.id,
        sessionKey: currentSessionKey,
        studentName: $("studentName").value,
        answers: currentAnswers,
        startedAt,
      })
    );
  }

  function updateExamProgressUI() {
    if (!currentExam) return;
    const total = (currentExam.questions || []).length;
    const answered = Object.keys(currentAnswers).length;
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    if ($("answeredCounterBadge")) {
      $("answeredCounterBadge").textContent = `پاسخ: ${toFaDigits(answered)} از ${toFaDigits(total)}`;
    }
    if ($("examProgressFill")) {
      $("examProgressFill").style.width = `${pct}%`;
    }
    (currentExam.questions || []).forEach((q) => {
      const dot = $(`qdot-${q.id}`);
      if (dot) dot.classList.toggle("answered", currentAnswers[q.id] !== undefined);
    });
  }

  function startExam(examId) {
    currentExam = examsCache.find((e) => e.id === examId);
    if (!currentExam) return;

    let restored = null;
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (d && d.examId === examId) restored = d;
    } catch {}

    currentAnswers = restored ? restored.answers || {} : {};
    currentSessionKey = restored
      ? restored.sessionKey
      : crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now());
    startedAt = restored ? restored.startedAt : Date.now();
    $("studentName").value = restored ? restored.studentName || (currentUser ? currentUser.full_name : "") : (currentUser ? currentUser.full_name : "");
    $("submitStatusMsg").innerHTML = "";

    $("examListView").classList.add("hidden");
    $("karnamehView").classList.add("hidden");
    $("examRunnerView").classList.remove("hidden");
    $("runTitle").textContent = currentExam.title;
    $("runSub").textContent = currentExam.subtitle || "آزمون استاندارد ریاضی مثلب";

    // Build Interactive Question Navigator (پاسخبرگ سریع)
    const navGrid = $("questionNavGrid");
    if (navGrid) {
      navGrid.innerHTML = currentExam.questions
        .map(
          (q, idx) =>
            `<button class="q-dot ${currentAnswers[q.id] !== undefined ? "answered" : ""}" id="qdot-${esc(q.id)}" data-action="jump-q" data-qid="${esc(q.id)}">${toFaDigits(idx + 1)}</button>`
        )
        .join("");
    }

    const qc = $("questionsContainer");
    qc.innerHTML = currentExam.questions
      .map(
        (q, idx) => `
        <article class="question-card" id="qcard-${esc(q.id)}">
          <div class="q-header">
            <div class="q-num-badge">
              <span class="q-num-circle">${toFaDigits(idx + 1)}</span>
              <span>سوال ${toFaDigits(idx + 1)}</span>
            </div>
            <span class="badge neutral">${esc(q.topic || "ریاضی")}</span>
          </div>
          <p class="q-body">${esc(q.text)}</p>
          ${q.image_url ? `<img class="q-img" src="${esc(safeHref(q.image_url))}" alt="تصویر سوال" />` : ""}
          <div>
            ${q.options
              .map(
                (opt, oi) => `
                <button class="opt ${currentAnswers[q.id] === oi ? "selected" : ""}"
                  data-action="pick-opt" data-qid="${esc(q.id)}" data-oi="${oi}"
                  id="opt-${esc(q.id)}-${oi}">
                  <span class="opt-idx">${toFaDigits(oi + 1)}</span>
                  <span>${esc(opt)}</span>
                </button>`
              )
              .join("")}
          </div>
        </article>`
      )
      .join("");

    updateExamProgressUI();
    renderMath(qc);

    const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
    let secLeft = Math.max(0, currentExam.duration_minutes * 60 - elapsedSec);
    clearInterval(timerInterval);
    const tBox = $("timerBox");
    const tick = () => {
      const m = String(Math.floor(secLeft / 60)).padStart(2, "0");
      const s = String(secLeft % 60).padStart(2, "0");
      tBox.textContent = `${m}:${s}`;
      tBox.classList.toggle("low", secLeft <= 300 && secLeft > 60);
      tBox.classList.toggle("critical", secLeft <= 60);
      if (secLeft <= 0) {
        clearInterval(timerInterval);
        submitCurrentExam(true);
      }
      secLeft--;
    };
    tick();
    timerInterval = setInterval(tick, 1000);
    saveDraft();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickOpt(qid, oi) {
    if (currentAnswers[qid] === oi) delete currentAnswers[qid];
    else currentAnswers[qid] = oi;
    for (let i = 0; i < 4; i++) {
      const el = $(`opt-${qid}-${i}`);
      if (el) el.classList.toggle("selected", currentAnswers[qid] === i);
    }
    updateExamProgressUI();
    saveDraft();
  }

  function jumpToQuestion(qid) {
    const card = $(`qcard-${qid}`);
    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function exitExam() {
    clearInterval(timerInterval);
    $("examRunnerView").classList.add("hidden");
    $("karnamehView").classList.add("hidden");
    $("examListView").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitCurrentExam(autoTimeout = false) {
    let name = $("studentName").value.trim();
    if (name.length < 2) {
      if (autoTimeout) name = "داوطلب (اتمام زمان)";
      else {
        alert("لطفاً نام و نام خانوادگی خود را جهت صدور کارنامه وارد کنید.");
        $("studentName").focus();
        return;
      }
    }

    clearInterval(timerInterval);
    const btn = $("submitExamBtn");
    const statusBox = $("submitStatusMsg");
    btn.disabled = true;
    statusBox.innerHTML = '<div class="msg ok">در حال ثبت پاسخنامه و محاسبه درصد، تراز و رتبه زنده...</div>';

    const payload = {
      student_name: name,
      answers: currentAnswers,
      elapsed_seconds: Math.floor((Date.now() - startedAt) / 1000),
      idempotency_key: `${currentExam.id}:${currentSessionKey}`,
    };

    try {
      const res = await sendWithBackoffJitter(currentExam.id, payload, 5, (attempt, max, ms) => {
        statusBox.innerHTML = `<div class="msg warn">ترافیک لحظه‌ای بالاست؛ تلاش مجدد خودکار (${toFaDigits(attempt)}/${toFaDigits(max)}) تا ${(
          ms / 1000
        ).toFixed(1)} ثانیه دیگر...</div>`;
      });
      localStorage.removeItem(DRAFT_KEY);
      renderKarnameh(res);
    } catch (e) {
      const q = getPendingQueue().filter(
        (x) => x.payload.idempotency_key !== payload.idempotency_key
      );
      q.push({ examId: currentExam.id, payload });
      setPendingQueue(q);
      statusBox.innerHTML = `<div class="msg warn">پاسخنامه شما با امنیت کامل در حافظه دستگاه ذخیره شد و به محض اتصال اینترنت ثبت می‌شود. (${esc(
        e.message
      )})</div>`;
    } finally {
      btn.disabled = false;
    }
  }

  function renderKarnamehReviewList(review, filter) {
    const filtered = (review || []).filter((r) => filter === "all" || r.status === filter);
    if (!filtered.length) {
      return '<div class="empty-state"><strong>موردی در این دسته‌بندی وجود ندارد</strong><span>فیلتر دیگری را انتخاب کنید.</span></div>';
    }
    return filtered
      .map((r) => {
        const origIdx = (review || []).indexOf(r);
        const cls = r.status === "correct" ? "r-correct" : r.status === "wrong" ? "r-wrong" : "r-blank";
        const badgeCls = r.status === "correct" ? "ok" : r.status === "wrong" ? "bad" : "warn";
        const lbl = r.status === "correct" ? "پاسخ صحیح" : r.status === "wrong" ? "پاسخ اشتباه" : "نزده";
        const chosenTxt =
          r.chosen === null || r.chosen === undefined
            ? "—"
            : `گزینه ${toFaDigits(Number(r.chosen) + 1)}`;
        return `
          <div class="review-item ${cls}">
            <div class="card-row">
              <strong>سوال ${toFaDigits(origIdx + 1)} • ${esc(r.topic)}</strong>
              <span class="badge ${badgeCls}">${lbl}</span>
            </div>
            <div class="card-sub mt-8">
              پاسخ شما: <strong>${chosenTxt}</strong> &nbsp;|&nbsp; کلید صحیح: <strong class="st-ok">گزینه ${toFaDigits(Number(r.correct_index) + 1)}</strong>
            </div>
            ${r.explanation ? `<p class="mt-8 mb-0">${esc(r.explanation)}</p>` : ""}
          </div>`;
      })
      .join("");
  }

  function renderKarnameh(res) {
    lastKarnamehRes = res;
    activeReviewFilter = "all";
    $("examRunnerView").classList.add("hidden");
    $("examListView").classList.add("hidden");
    const kv = $("karnamehView");
    kv.classList.remove("hidden");
    const s = res.summary;

    const topicsHtml = Object.entries(res.topic_breakdown || {})
      .map(([t, v]) => {
        const pct = Number(v.percentage);
        const level =
          pct >= 65
            ? { label: "نقطه قوت", cls: "ok" }
            : pct >= 35
            ? { label: "نیازمند تثبیت", cls: "warn" }
            : { label: "اولویت مرور", cls: "bad" };
        return `
          <div class="topic-row">
            <div class="card-row">
              <div>
                <strong>${esc(t)}</strong>
                <span class="badge ${level.cls}" style="margin-right:8px;">${level.label}</span>
              </div>
              <span class="tnum"><strong>${toFaDigits(pct)}%</strong> (${toFaDigits(v.correct)} صحیح / ${toFaDigits(v.wrong)} غلط / ${toFaDigits(v.blank)} نزده)</span>
            </div>
            <div class="bar-bg"><div class="bar-fill ${level.cls}" style="width:${Math.max(4, Math.min(100, pct))}%"></div></div>
          </div>`;
      })
      .join("");

    kv.innerHTML = `
      <div class="karnameh-hero">
        <div>
          <h2>کارنامه تحلیلی آزمون — ${esc(res.student_name)}</h2>
          <p>${esc(res.exam_title)}</p>
        </div>
        <div class="btn-group no-print">
          <button class="btn secondary sm" data-action="print-karnameh">
            <svg class="ic ic-sm"><use href="#i-print"/></svg>
            <span>چاپ / PDF کارنامه</span>
          </button>
          <button class="btn secondary sm" data-action="exit-exam">بازگشت به آزمون‌ها</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="stat-box accent">
          <div class="num">${toFaDigits(Number(s.estimated_taraz))}</div>
          <div class="stat-lbl">تراز تخمینی</div>
        </div>
        <div class="stat-box ok">
          <div class="num">${toFaDigits(Number(s.percentage))}%</div>
          <div class="stat-lbl">درصد کل کنکوری</div>
        </div>
        <div class="stat-box">
          <div class="num">${toFaDigits(Number(s.rank))} از ${toFaDigits(Number(s.participants))}</div>
          <div class="stat-lbl">رتبه زنده در آزمون</div>
        </div>
        <div class="stat-box warn">
          <div class="num">${toFaDigits(s.correct)} / ${toFaDigits(s.wrong)} / ${toFaDigits(s.blank)}</div>
          <div class="stat-lbl">صحیح / غلط / نزده</div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">کارنامه مبحث‌بندی و تحلیل تسلط</h3>
        <div class="mt-8">${topicsHtml || '<p class="card-sub">تفکیک مبحثی ثبت نشده است.</p>'}</div>
      </div>

      <div class="card">
        <div class="card-row">
          <h3 class="card-title">پاسخنامه تشریحی و کارنامه اشتباهات</h3>
          <div id="karnamehFilterPills" class="topic-pills no-print">
            <button class="pill active" data-action="filter-review" data-status="all">همه (${toFaDigits((res.review || []).length)})</button>
            <button class="pill" data-action="filter-review" data-status="wrong">غلط‌ها (${toFaDigits(s.wrong)})</button>
            <button class="pill" data-action="filter-review" data-status="blank">نزده‌ها (${toFaDigits(s.blank)})</button>
            <button class="pill" data-action="filter-review" data-status="correct">صحیح‌ها (${toFaDigits(s.correct)})</button>
          </div>
        </div>
        <div id="karnamehReviewContainer" class="mt-12">
          ${renderKarnamehReviewList(res.review, "all")}
        </div>
      </div>`;

    renderMath(kv);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function filterKarnamehReview(status) {
    if (!lastKarnamehRes) return;
    activeReviewFilter = status;
    document.querySelectorAll("#karnamehFilterPills .pill").forEach((p) => {
      p.classList.toggle("active", p.dataset.status === status);
    });
    const box = $("karnamehReviewContainer");
    if (box) {
      box.innerHTML = renderKarnamehReviewList(lastKarnamehRes.review, status);
      renderMath(box);
    }
  }

  // ---- LESSONS API ----
  async function loadLessons() {
    try {
      const data = await apiFetch("/api/lessons");
      renderLessonsList(data.lessons || []);
    } catch (e) {
      if ($("lessonsGrid")) $("lessonsGrid").innerHTML = `<div class="card msg err">${esc(e.message)}</div>`;
    }
  }

  // ---- OWNER CONTROL PANEL ----
  async function checkAdminSession() {
    try {
      const me = await apiFetch("/api/auth/me");
      $("adminLoginCard").classList.add("hidden");
      $("adminDashboard").classList.remove("hidden");
      $("ownerLabel").textContent = `مدرس تاییدشده: ${me.owner.sub} • شناسه نشست: ${String(me.owner.sid).slice(0, 8)}`;
      $("defaultPassAlert").classList.toggle("hidden", !me.default_password_warning);
      loadStorageStatus();
      loadSubmissions();
      loadSecurityPanel();
      loadVaultQuota();
      loadAccessCodes();
      loadAdminVaultVideos();
      loadAdminContentLists();
      loadAdminCourses();
      loadAdminOrders();
      loadAdminStudents();
      loadAdminPaymentSettings();
      loadAdminBlacklist();
      loadAdminChatSessions(true);
    } catch {
      $("adminLoginCard").classList.remove("hidden");
      $("adminDashboard").classList.add("hidden");
      if (turnstileSiteKey) mountTurnstile("loginTurnstileSlot");
    }
  }

  async function doOwnerLogin(e) {
    e.preventDefault();
    const username = $("adminUser").value.trim();
    const password = $("adminPass").value;
    const msg = $("loginMsg");
    msg.innerHTML = "";
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          turnstile_token: getTurnstileToken(),
        }),
      });
      $("adminPass").value = "";
      checkAdminSession();
    } catch (err) {
      msg.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
      if (window.turnstile && turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
    }
  }

  async function ownerLogout(allDevices = false) {
    try {
      await apiFetch(allDevices ? "/api/auth/logout-all" : "/api/auth/logout", { method: "POST" });
    } catch {}
    checkAdminSession();
  }

  async function loadAdminContentLists() {
    const exBox = $("adminExamsListBox");
    const lsBox = $("adminLessonsListBox");
    if (exBox) {
      try {
        const d = await apiFetch("/api/exams");
        const list = d.exams || [];
        exBox.innerHTML = list.length
          ? `<h4>آزمون‌های منتشرشده</h4><table><thead><tr><th>عنوان آزمون</th><th>مدت</th><th>تعداد سوال</th><th>عملیات</th></tr></thead><tbody>
              ${list
                .map(
                  (ex) => `<tr>
                    <td>${esc(ex.title)}</td>
                    <td class="tnum">${toFaDigits(ex.duration_minutes)} دقیقه</td>
                    <td class="tnum">${toFaDigits((ex.questions || []).length)}</td>
                    <td><button class="btn danger sm" data-action="delete-exam" data-id="${esc(ex.id)}">حذف</button></td>
                  </tr>`
                )
                .join("")}</tbody></table>`
          : "";
      } catch {}
    }
    if (lsBox) {
      try {
        const d = await apiFetch("/api/lessons");
        const list = d.lessons || [];
        lsBox.innerHTML = list.length
          ? `<h4>تدریس‌ها و جزوات منتشرشده</h4><table><thead><tr><th>عنوان</th><th>مبحث</th><th>عملیات</th></tr></thead><tbody>
              ${list
                .map(
                  (l) => `<tr>
                    <td>${esc(l.title)}</td>
                    <td>${esc(l.topic)}</td>
                    <td><button class="btn danger sm" data-action="delete-lesson" data-id="${esc(l.id)}">حذف</button></td>
                  </tr>`
                )
                .join("")}</tbody></table>`
          : "";
      } catch {}
    }
  }

  async function deleteExamById(id) {
    if (!confirm("این آزمون و کارنامه‌های آن به‌طور کامل حذف شود؟")) return;
    try {
      await apiFetch(`/api/exams/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadExams();
      loadAdminContentLists();
    } catch (e) { alert(e.message); }
  }

  async function deleteLessonById(id) {
    if (!confirm("این تدریس/جزوه از سایت حذف شود؟")) return;
    try {
      await apiFetch(`/api/lessons/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadLessons();
      loadAdminContentLists();
    } catch (e) { alert(e.message); }
  }

  async function loadSecurityPanel() {
    const sessBox = $("activeSessionsTable");
    const auditBox = $("auditLogsTable");
    try {
      const data = await apiFetch("/api/admin/security");
      const sessions = data.active_sessions || [];
      const logs = data.audit_logs || [];

      sessBox.innerHTML = sessions.length
        ? `<table><thead><tr><th>شناسه نشست</th><th>هش IP</th><th>مرورگر</th><th>آخرین فعالیت</th></tr></thead><tbody>
          ${sessions
            .map(
              (s) => `<tr>
                <td><code>${esc(s.id.slice(0, 8))}</code></td>
                <td><code>${esc(s.ip_hash)}</code></td>
                <td>${esc((s.user_agent || "").slice(0, 42))}</td>
                <td>${esc(new Date(s.last_used_at).toLocaleString("fa-IR"))}</td>
              </tr>`
            )
            .join("")}</tbody></table>`
        : '<p class="card-sub">نشست فعالی ثبت نشده است.</p>';

      auditBox.innerHTML = logs.length
        ? `<table><thead><tr><th>عملیات</th><th>وضعیت</th><th>کاربر</th><th>هش IP</th><th>زمان</th></tr></thead><tbody>
          ${logs
            .map(
              (l) => `<tr>
                <td><code>${esc(l.action)}</code></td>
                <td><span class="badge ${l.status === "success" ? "ok" : "bad"}">${esc(l.status)}</span></td>
                <td>${esc(l.actor)}</td>
                <td><code>${esc(l.ip_hash)}</code></td>
                <td>${esc(new Date(l.created_at).toLocaleString("fa-IR"))}</td>
              </tr>`
            )
            .join("")}</tbody></table>`
        : '<p class="card-sub">لاگ امنیتی ثبت نشده است.</p>';
    } catch (e) {
      auditBox.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function loadStorageStatus() {
    const box = $("storageStatusBox");
    try {
      const st = await apiFetch("/api/storage/status");
      box.innerHTML = `
        <p class="card-sub">دیتابیس: <strong>Cloudflare D1</strong> &nbsp;|&nbsp; مجموع ظرفیت متصل: <strong>${toFaDigits(Number(st.total_pool_quota_gb))} گیگابایت</strong> &nbsp;|&nbsp; مصرف ثبت‌شده: <strong>${toFaDigits(Number(st.total_used_mb))} مگابایت</strong></p>
        <div class="grid-2 mt-12">
          ${
            st.nodes.length
              ? st.nodes
                  .map(
                    (n) => `
                <div class="stat-box right">
                  <strong>${esc(n.provider)}</strong>
                  <div class="card-sub">مقصد: ${esc(n.bucket)} • ظرفیت: ${toFaDigits(Number(n.quota_gb))} GB</div>
                  <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, Number(n.usage_percent))}%"></div></div>
                  <small class="card-sub">${toFaDigits(Number(n.used_mb))} MB (${toFaDigits(Number(n.file_count))} فایل)</small>
                </div>`
                  )
                  .join("")
              : '<div class="msg warn">هنوز فضای ذخیره‌سازی متصل نشده است.</div>'
          }
        </div>`;
      const sel = $("cloudTargetNode");
      if (sel) {
        const cur = sel.value;
        sel.innerHTML =
          '<option value="">انتخاب هوشمند</option>' +
          (st.nodes || [])
            .map(
              (n) =>
                `<option value="${esc(n.name)}">${esc(n.provider)} — ${esc(n.bucket)}</option>`
            )
            .join("");
        if (cur) sel.value = cur;
      }
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function cancelActiveUpload() {
    if (!activeMultipart) return;
    activeMultipart.cancelled = true;
    const snap = { ...activeMultipart };
    $("uploadMsg").innerHTML = '<div class="msg warn">در حال لغو آپلود و پاک‌سازی تکه‌های ناقص...</div>';
    try {
      if (snap.uploadId && snap.node && snap.objectKey) {
        await apiFetch("/api/storage/multipart/abort", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            node: snap.node,
            object_key: snap.objectKey,
            upload_id: snap.uploadId,
          }),
        });
      }
    } catch {}
  }

  async function uploadSinglePartWithRetry(url, blob, partNumber, maxRetries = 4) {
    let attempt = 0;
    while (attempt < maxRetries) {
      if (activeMultipart?.cancelled) throw new Error("آپلود لغو شد.");
      attempt++;
      try {
        const res = await fetch(url, { method: "PUT", body: blob });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const etag = res.headers.get("ETag") || res.headers.get("etag");
        if (!etag) throw new Error('هدر ETag در CORS باکت تنظیم نشده است.');
        return { partNumber, etag };
      } catch (err) {
        if (attempt >= maxRetries || activeMultipart?.cancelled) throw err;
        await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt - 1)));
      }
    }
  }

  async function uploadCloudFile() {
    const f = $("cloudFile").files[0];
    const folder = $("cloudFolder").value;
    const preferredNode = $("cloudTargetNode") ? $("cloudTargetNode").value : "";
    const msg = $("uploadMsg");
    const resBox = $("uploadResult");
    const progBox = $("uploadProgressBox");
    const uploadBtn = $("uploadBtn");
    const cancelBtn = $("cancelUploadBtn");

    if (!f) return alert("ابتدا یک فایل انتخاب کنید.");
    resBox.innerHTML = "";
    const sizeMb = (f.size / (1024 * 1024)).toFixed(1);
    uploadBtn.disabled = true;

    try {
      if (f.size <= 15 * 1024 * 1024) {
        msg.innerHTML = `<div class="msg ok">در حال آپلود فایل (${sizeMb} MB)...</div>`;
        const fd = new FormData();
        fd.append("file", f);
        fd.append("folder", folder);
        if (preferredNode) fd.append("preferred_node", preferredNode);
        const data = await apiFetch("/api/storage/upload", { method: "POST", body: fd });
        const u = data.uploaded;
        msg.innerHTML = `<div class="msg ok">فایل با موفقیت در ${esc(u.provider)} ذخیره شد.</div>`;
        resBox.innerHTML = `<label>لینک مستقیم فایل:</label><input dir="ltr" value="${esc(u.url)}" readonly />`;
        loadStorageStatus();
        return;
      }

      progBox.classList.remove("hidden");
      cancelBtn.classList.remove("hidden");
      msg.innerHTML = `<div class="msg ok">در حال آماده‌سازی آپلود قطعه‌ای (${sizeMb} MB)...</div>`;

      const init = await apiFetch("/api/storage/multipart/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: f.name,
          file_size: f.size,
          content_type: f.type || "video/mp4",
          folder,
          preferred_node: preferredNode,
        }),
      });

      activeMultipart = {
        uploadId: init.upload_id,
        objectKey: init.object_key,
        node: init.node,
        cancelled: false,
      };

      const partSize = Number(init.part_size);
      const partCount = Number(init.part_count);
      const tStart = performance.now();
      let completedParts = 0;
      let uploadedBytes = 0;
      const etagResults = [];

      const updateProgress = () => {
        const pct = Math.min(99, Math.round((uploadedBytes / f.size) * 100));
        const elapsedSec = Math.max(0.2, (performance.now() - tStart) / 1000);
        const speedMb = (uploadedBytes / (1024 * 1024) / elapsedSec).toFixed(2);
        $("uploadPctText").textContent = `${pct}%`;
        $("uploadSpeedText").textContent = `${speedMb} MB/s`;
        $("uploadBarFill").style.width = `${pct}%`;
        $("uploadBytesText").textContent = `${(uploadedBytes / (1024 * 1024)).toFixed(1)} MB / ${sizeMb} MB`;
        $("uploadPartsText").textContent = `تکه ${completedParts} از ${partCount} (${init.provider})`;
      };
      updateProgress();

      const urlMap = new Map();
      for (let start = 1; start <= partCount; start += 25) {
        const batchNums = [];
        for (let p = start; p < start + 25 && p <= partCount; p++) batchNums.push(p);
        const signed = await apiFetch("/api/storage/multipart/sign-parts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            node: init.node,
            object_key: init.object_key,
            upload_id: init.upload_id,
            part_numbers: batchNums,
          }),
        });
        for (const item of signed.urls || []) urlMap.set(item.part_number, item.url);
      }

      let nextPart = 1;
      const CONCURRENCY = 3;
      const workerLoop = async () => {
        while (nextPart <= partCount) {
          if (activeMultipart.cancelled) return;
          const pn = nextPart++;
          const byteStart = (pn - 1) * partSize;
          const byteEnd = Math.min(f.size, byteStart + partSize);
          const chunk = f.slice(byteStart, byteEnd);
          const result = await uploadSinglePartWithRetry(urlMap.get(pn), chunk, pn, 4);
          etagResults.push(result);
          completedParts++;
          uploadedBytes += chunk.size;
          updateProgress();
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, partCount) }, workerLoop));
      if (activeMultipart.cancelled) throw new Error("آپلود لغو شد.");

      $("uploadPctText").textContent = "99% — تکمیل نهایی...";
      const done = await apiFetch("/api/storage/multipart/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          node: init.node,
          object_key: init.object_key,
          upload_id: init.upload_id,
          parts: etagResults,
          filename: f.name,
          folder,
          file_size: f.size,
          content_type: f.type || "video/mp4",
        }),
      });

      $("uploadPctText").textContent = "100%";
      $("uploadBarFill").style.width = "100%";
      const u = done.uploaded;
      msg.innerHTML = `<div class="msg ok">فایل (${sizeMb} MB) با موفقیت در ${esc(u.provider)} ذخیره شد.</div>`;
      resBox.innerHTML = `<label>لینک مستقیم فایل:</label><input dir="ltr" value="${esc(u.url)}" readonly />`;
      if ($("lVideo") && folder === "videos" && !$("lVideo").value.trim()) $("lVideo").value = u.url;
      loadStorageStatus();
    } catch (e) {
      if (activeMultipart && !activeMultipart.cancelled && activeMultipart.uploadId) {
        await cancelActiveUpload();
      }
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    } finally {
      activeMultipart = null;
      uploadBtn.disabled = false;
      cancelBtn.classList.add("hidden");
    }
  }

  function previewExamJson() {
    const box = $("jsonPreview");
    if (!box) return;
    try {
      const qs = JSON.parse($("eQuestions").value);
      if (!Array.isArray(qs) || !qs.length) throw new Error("آرایه سوالات خالی است.");
      box.innerHTML = `<small class="card-sub">پیش‌نمایش سوال ۱ از ${toFaDigits(qs.length)}:</small><p class="mt-8 mb-0">${esc(qs[0].text)}</p>`;
      renderMath(box);
    } catch (e) {
      box.innerHTML = `<small class="st-bad">خطای فرمت JSON: ${esc(e.message)}</small>`;
    }
  }

  async function publishLesson() {
    const msg = $("lessonMsg");
    try {
      await apiFetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: $("lTitle").value.trim(),
          topic: $("lTopic").value.trim(),
          video_url: $("lVideo").value.trim(),
          pdf_url: $("lPdf").value.trim() || null,
          description: $("lDesc").value.trim(),
        }),
      });
      msg.innerHTML = '<div class="msg ok">تدریس جدید با موفقیت منتشر شد.</div>';
      await loadLessons();
      loadAdminContentLists();
      loadSecurityPanel();
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function publishExam() {
    const msg = $("examCreateMsg");
    try {
      const questions = JSON.parse($("eQuestions").value);
      await apiFetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: $("eTitle").value.trim(),
          subtitle: $("eSub").value.trim(),
          duration_minutes: Number($("eDur").value) || 20,
          negative_marking: true,
          questions,
        }),
      });
      msg.innerHTML = '<div class="msg ok">آزمون جدید با موفقیت منتشر شد.</div>';
      await loadExams();
      loadAdminContentLists();
      loadSecurityPanel();
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function loadSubmissions() {
    const box = $("subsTable");
    try {
      const data = await apiFetch("/api/submissions");
      const rows = data.submissions || [];
      if (!rows.length) {
        box.innerHTML = '<p class="card-sub">هنوز کارنامه‌ای ثبت نشده است.</p>';
        return;
      }
      box.innerHTML = `
        <table>
          <thead><tr><th>داوطلب</th><th>درصد</th><th>تراز</th><th>صحیح / غلط / نزده</th><th>تاریخ</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (r) => `<tr>
                  <td><strong>${esc(r.student_name)}</strong></td>
                  <td class="tnum"><strong>${toFaDigits(Number(r.percentage))}%</strong></td>
                  <td class="tnum">${toFaDigits(Number(r.estimated_taraz))}</td>
                  <td class="tnum">${toFaDigits(r.correct_count)} / ${toFaDigits(r.wrong_count)} / ${toFaDigits(r.blank_count)}</td>
                  <td>${esc(new Date(r.created_at).toLocaleDateString("fa-IR"))}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function downloadBackup() {
    try {
      const data = await apiFetch("/api/admin/backup");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mathlab-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    } catch (e) {
      alert(e.message);
    }
  }

  // ==================== ENCRYPTED HLS VIDEO VAULT ====================
  function getStableDeviceId() {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  }

  async function refreshStudentSession() {
    try {
      const data = await apiFetch("/api/student/me");
      const badge = $("studentSessionBadge");
      const unlockBox = $("studentUnlockBox");
      const activeBox = $("studentActiveBox");
      const info = $("studentActiveInfo");
      const sideTitle = $("sidePassTitle");
      const sideSub = $("sidePassSub");

      if (data.unlocked && data.student) {
        badge.textContent = "اشتراک فعال";
        badge.className = "badge ok";
        unlockBox.classList.add("hidden");
        activeBox.classList.remove("hidden");
        const expDate = new Date(data.student.expires_at * 1000).toLocaleDateString("fa-IR");
        info.textContent = `${data.student.student_name} (${data.student.code_preview}) • اعتبار تا ${expDate}`;
        if (sideTitle) sideTitle.textContent = data.student.student_name;
        if (sideSub) sideSub.textContent = `اشتراک فعال تا ${expDate}`;
      } else {
        badge.textContent = "نیازمند کد اشتراک دوره";
        badge.className = "badge warn";
        unlockBox.classList.remove("hidden");
        activeBox.classList.add("hidden");
        if (sideTitle) sideTitle.textContent = "وضعیت اشتراک دوره";
        if (sideSub) sideSub.textContent = "مهمان (آزمون‌ها و تدریس‌های رایگان)";
      }
    } catch {}
  }

  async function handleStudentUnlock(e) {
    e.preventDefault();
    const code = $("studentCodeInput").value.trim();
    const msg = $("unlockMsg");
    msg.innerHTML = "";
    try {
      const res = await apiFetch("/api/student/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_code: code, device_id: getStableDeviceId() }),
      });
      $("studentCodeInput").value = "";
      msg.innerHTML = `<div class="msg ok">خوش آمدید ${esc(res.student_name)}؛ دسترسی کلاس‌های دوره روی این دستگاه فعال شد.</div>`;
      await refreshStudentSession();
      await loadVaultVideos();
    } catch (err) {
      msg.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
    }
  }

  async function handleStudentLogout() {
    try { await apiFetch("/api/student/logout", { method: "POST" }); } catch {}
    closeVaultPlayer();
    await refreshStudentSession();
    await loadVaultVideos();
  }

  async function loadVaultVideos() {
    try {
      const data = await apiFetch("/api/vault/videos");
      renderVaultVideosList(data.videos || []);
    } catch (e) {
      if ($("vaultVideosGrid")) $("vaultVideosGrid").innerHTML = `<div class="card msg err">${esc(e.message)}</div>`;
    }
  }

  function closeVaultPlayer() {
    if (activeHlsInstance) {
      activeHlsInstance.destroy();
      activeHlsInstance = null;
    }
    clearInterval(watermarkTimer);
    const vEl = $("vaultVideoEl");
    if (vEl) {
      vEl.pause();
      vEl.removeAttribute("src");
      vEl.load();
    }
    const card = $("vaultPlayerCard");
    if (card) card.classList.add("hidden");
  }

  function startMovingWatermark(text) {
    const wm = $("vaultWatermark");
    if (!wm) return;
    wm.textContent = text;
    const move = () => {
      const top = 8 + Math.floor(Math.random() * 72);
      const left = 6 + Math.floor(Math.random() * 52);
      wm.style.top = `${top}%`;
      wm.style.left = `${left}%`;
    };
    move();
    clearInterval(watermarkTimer);
    watermarkTimer = setInterval(move, 4500);
  }

  async function playVaultVideo(videoId) {
    const card = $("vaultPlayerCard");
    const statusEl = $("vaultPlayerStatus");
    const vEl = $("vaultVideoEl");
    closeVaultPlayer();
    try {
      const sess = await apiFetch(`/api/vault/videos/${encodeURIComponent(videoId)}/session`, {
        method: "POST",
      });
      card.classList.remove("hidden");
      $("vaultPlayerTitle").textContent = sess.title;
      statusEl.textContent = "در حال آماده‌سازی پخش اختصاصی...";
      startMovingWatermark(sess.watermark);
      card.scrollIntoView({ behavior: "smooth", block: "start" });

      if (!vEl.canPlayType("application/vnd.apple.mpegurl")) {
        await ensureHlsLoaded().catch(() => {});
      }
      if (window.Hls && window.Hls.isSupported()) {
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          xhrSetup: (xhr, url) => {
            if (url.startsWith(window.location.origin)) xhr.withCredentials = true;
          },
        });
        activeHlsInstance = hls;
        hls.loadSource(sess.playlist_url);
        hls.attachMedia(vEl);
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          statusEl.textContent = "پخش امن اختصاصی فعال است.";
          vEl.play().catch(() => {});
        });
        hls.on(window.Hls.Events.ERROR, (_, errData) => {
          if (errData.fatal) {
            statusEl.textContent = `خطا در پخش ویدیو (${errData.details}). لطفاً دوباره تلاش کنید.`;
          }
        });
      } else if (vEl.canPlayType("application/vnd.apple.mpegurl")) {
        vEl.src = sess.playlist_url;
        statusEl.textContent = "پخش بومی Safari/iOS فعال است.";
        vEl.play().catch(() => {});
      } else {
        statusEl.textContent = "مرورگر شما از پخش HLS پشتیبانی نمی‌کند؛ لطفاً از Chrome، Edge یا Safari استفاده کنید.";
      }
    } catch (e) {
      alert(e.message);
    }
  }

  // ---- OWNER: QUOTA, VAULT MANAGER & ACCESS CODES ----
  async function loadAdminVaultVideos() {
    const box = $("adminVaultListBox");
    if (!box) return;
    try {
      const data = await apiFetch("/api/vault/videos");
      const vids = data.videos || [];
      if (!vids.length) {
        box.innerHTML = "";
        return;
      }
      box.innerHTML = `
        <h4 class="mt-16">ویدیوهای ثبت‌شده در دوره‌ها</h4>
        <table>
          <thead><tr><th>عنوان</th><th>فضای ذخیره</th><th>حجم</th><th>دسترسی</th><th>عملیات</th></tr></thead>
          <tbody>
            ${vids
              .map(
                (v) => `<tr>
                  <td><strong>${esc(v.title)}</strong></td>
                  <td>${esc(v.provider)}</td>
                  <td class="tnum">${toFaDigits(Number(v.size_mb))} MB</td>
                  <td><span class="badge ${v.is_locked ? "warn" : "ok"}">${v.is_locked ? "اشتراکی" : "رایگان"}</span></td>
                  <td><button class="btn danger sm" data-action="purge-vault-video" data-id="${esc(v.id)}">حذف و آزادسازی فضا</button></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch {}
  }

  async function purgeVaultVideo(id) {
    if (!confirm("این ویدیو از سایت و تکه‌های آن از فضای ذخیره حذف شود؟")) return;
    try {
      const res = await apiFetch(`/api/vault/admin/videos/${encodeURIComponent(id)}?purge_cloud=true`, {
        method: "DELETE",
      });
      alert(`حذف شد؛ حدود ${res.freed_mb} MB آزاد شد (${res.purged_segments} تکه پاک شد).`);
      loadVaultQuota();
      loadStorageStatus();
      loadVaultVideos();
      loadAdminVaultVideos();
    } catch (e) {
      alert(e.message);
    }
  }

  async function loadVaultQuota() {
    const box = $("vaultQuotaBox");
    if (!box) return;
    try {
      const data = await apiFetch("/api/vault/quota");
      const m = data.monthly;
      box.innerHTML = `
        <div class="card-row">
          <strong>مصرف آپلود ماه ${esc(m.month)}: ${toFaDigits(Number(m.used_gb))} از ${toFaDigits(Number(m.quota_gb))} گیگابایت (${toFaDigits(Number(m.video_count))} ویدیو)</strong>
          <span class="badge ok">باقی‌مانده: ${toFaDigits(Number(m.remaining_gb))} GB</span>
        </div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, Number(m.usage_percent))}%"></div></div>
        <div class="grid-2 mt-12">
          ${(data.shards || [])
            .map(
              (s) => `
            <div class="stat-box right">
              <strong>${esc(s.provider)}</strong>
              <div class="card-sub">شناسه: <code>${esc(s.name)}</code> • باقی‌مانده: ${toFaDigits(Number(s.free_gb))} از ${toFaDigits(Number(s.quota_gb))} GB</div>
            </div>`
            )
            .join("") || '<div class="msg warn">هنوز فضایی متصل نشده است.</div>'}
        </div>`;
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function loadAccessCodes() {
    const box = $("accessCodesTable");
    if (!box) return;
    try {
      const data = await apiFetch("/api/admin/access-codes");
      const rows = data.codes || [];
      if (!rows.length) {
        box.innerHTML = '<p class="card-sub">هنوز کد اشتراکی صادر نشده است.</p>';
        return;
      }
      box.innerHTML = `
        <table>
          <thead><tr><th>دانش‌آموز</th><th>کد</th><th>مبحث</th><th>دستگاه‌ها</th><th>انقضا</th><th>وضعیت / عملیات</th></tr></thead>
          <tbody>
            ${rows
              .map((c) => {
                const expired = Number(c.expires_at) * 1000 < Date.now();
                const statusBadge = c.revoked
                  ? '<span class="badge bad">مسدود</span>'
                  : expired
                  ? '<span class="badge warn">منقضی</span>'
                  : '<span class="badge ok">فعال</span>';
                return `<tr>
                  <td><strong>${esc(c.student_name)}</strong></td>
                  <td><code>${esc(c.code_preview)}</code></td>
                  <td>${esc(c.allowed_scope)}</td>
                  <td class="tnum">${toFaDigits(Number(c.active_devices))} / ${toFaDigits(Number(c.max_devices))}</td>
                  <td>${esc(new Date(c.expires_at * 1000).toLocaleDateString("fa-IR"))}</td>
                  <td>
                    <div class="btn-group">
                      ${statusBadge}
                      ${
                        !c.revoked
                          ? `<button class="btn secondary sm" data-action="reset-code-devices" data-id="${esc(c.id)}">ریست دستگاه</button>
                             <button class="btn danger sm" data-action="revoke-code" data-id="${esc(c.id)}">مسدود</button>`
                          : ""
                      }
                    </div>
                  </td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>`;
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function createAccessCode() {
    const msg = $("codeCreateMsg");
    const resBox = $("generatedCodeResult");
    msg.innerHTML = "";
    resBox.innerHTML = "";
    try {
      const data = await apiFetch("/api/admin/access-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_name: $("acStudent").value.trim(),
          allowed_scope: $("acScope").value.trim() || "*",
          max_devices: Number($("acDevices").value) || 2,
          valid_days: Number($("acDays").value) || 90,
        }),
      });
      const c = data.code;
      msg.innerHTML = '<div class="msg ok">کد اشتراک صادر شد؛ این کد فقط همین یک‌بار کامل نمایش داده می‌شود:</div>';
      resBox.innerHTML = `<div class="code-pill">${esc(c.plain_code)}</div>`;
      $("acStudent").value = "";
      loadAccessCodes();
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function revokeAccessCode(id) {
    if (!confirm("این کد اشتراک فوراً مسدود شود؟")) return;
    await apiFetch(`/api/admin/access-codes/${encodeURIComponent(id)}/revoke`, { method: "POST" });
    loadAccessCodes();
  }

  async function resetCodeDevices(id) {
    await apiFetch(`/api/admin/access-codes/${encodeURIComponent(id)}/reset-devices`, { method: "POST" });
    loadAccessCodes();
  }


  // ==================== v8.0 COURSE STOREFRONT (HOME) ====================
  function renderCoursesStorefront(list) {
    coursesCache = list || [];
    updateSummaryCounters();
    const box = $("coursesStoreGrid");
    if (!box) return;

    const enrolledIds = new Set((userEnrollments || []).map((e) => e.course_id));
    const q = courseSearchQuery.trim().toLowerCase();

    const filtered = coursesCache.filter((c) => {
      const priceOk =
        coursePriceFilter === "all" ||
        (coursePriceFilter === "free" && !c.is_paid) ||
        (coursePriceFilter === "paid" && c.is_paid);
      const searchOk =
        !q ||
        String(c.title || "").toLowerCase().includes(q) ||
        String(c.topic || "").toLowerCase().includes(q) ||
        String(c.description || "").toLowerCase().includes(q);
      return priceOk && searchOk;
    });

    if (!filtered.length) {
      box.innerHTML = `<div class="empty-state">
        <svg class="ic ic-lg"><use href="#i-home"/></svg>
        <strong>${coursesCache.length ? "دوره‌ای با این فیلتر پیدا نشد" : "هنوز دوره‌ای در صفحه اصلی تعریف نشده است"}</strong>
        <span>${coursesCache.length ? "فیلتر رایگان/ویژه یا عبارت جستجو را تغییر دهید." : "مدرس می‌تواند از پنل مدیریت، دوره‌های رایگان و ویژه را تعریف کند تا اینجا نمایش داده شوند."}</span>
      </div>`;
      return;
    }

    box.innerHTML = filtered
      .map((c) => {
        const isEnrolled = enrolledIds.has(c.id);
        const hasDiscount = c.is_paid && c.discount_price_toman > 0 && c.discount_price_toman < c.price_toman;
        const priceHtml = !c.is_paid
          ? '<span class="price-main free">کاملاً رایگان</span>'
          : `<div>${hasDiscount ? `<span class="price-old tnum">${formatToman(c.price_toman)}</span>` : ""}<span class="price-main">${formatToman(c.effective_price_toman)}</span></div>`;

        const statusBadge = isEnrolled
          ? '<span class="cover-status open"><svg class="ic ic-sm"><use href="#i-check"/></svg>ثبت‌نام شده</span>'
          : c.is_paid
          ? '<span class="cover-status locked"><svg class="ic ic-sm"><use href="#i-card"/></svg>دوره ویژه</span>'
          : '<span class="cover-status open"><svg class="ic ic-sm"><use href="#i-unlock"/></svg>دوره رایگان</span>';

        const btnText = isEnrolled
          ? "ورود به دوره در پنل من"
          : c.is_paid
          ? "مشاهده سرفصل و خرید دوره"
          : "ثبت‌نام رایگان و شروع";
        const btnAction = isEnrolled ? "go-my-courses" : "open-checkout";

        return `
          <article class="course-card">
            <div class="course-cover theme-${esc(c.cover_theme || "blue")}">
              <div class="course-cover-top">
                <span class="cover-topic">${esc(c.topic)}</span>
                ${statusBadge}
              </div>
              <div class="cover-math-mark tnum">
                <span>اعتبار ${toFaDigits(c.valid_days)} روز</span>
                <span>•</span>
                <span>${toFaDigits((c.syllabus || []).length || 1)} سرفصل</span>
              </div>
            </div>
            <div class="course-body">
              <h3><a href="/course/${encodeURIComponent(c.id)}" style="color:inherit;text-decoration:none;">${esc(c.title)}</a></h3>
              <p>${esc(c.description || "آموزش مفهومی و حل تست‌های برگزیده کنکور ریاضی مثلب")}</p>
              <div class="price-row">
                ${priceHtml}
                <span class="badge neutral tnum">حداکثر ${toFaDigits(c.max_devices)} دستگاه</span>
              </div>
              <button class="btn full ${isEnrolled ? "ghost" : ""}" data-action="${btnAction}" data-id="${esc(c.id)}">
                <span>${btnText}</span>
                <svg class="ic ic-sm"><use href="#i-arrow-left"/></svg>
              </button>
            </div>
          </article>`;
      })
      .join("");
  }

  // ==================== CHECKOUT MODAL & PAYMENT GATEWAYS ====================
  function stopSmartPayTimers() {
    clearInterval(smartPollTimer);
    clearInterval(smartTickTimer);
    smartPollTimer = null;
    smartTickTimer = null;
  }

  function closeCheckoutModal() {
    stopSmartPayTimers();
    activeCheckoutCourse = null;
    activeSmartOrder = null;
    activeC2cQuote = null;
    const m = $("checkoutModal");
    if (m) m.classList.add("hidden");
  }

  function openCheckoutModal(courseId) {
    stopSmartPayTimers();
    activeSmartOrder = null;
    activeC2cQuote = null;
    const course = coursesCache.find((c) => c.id === courseId);
    if (!course) return;
    activeCheckoutCourse = course;
    $("ckTitle").textContent = course.title;
    $("ckMetaBadges").innerHTML = `
      <span class="badge">${esc(course.topic)}</span>
      <span class="badge ${course.is_paid ? "warn" : "ok"}">${course.is_paid ? "دوره ویژه (دارای کد اشتراک)" : "دوره رایگان"}</span>
      <span class="badge neutral tnum">اعتبار: ${toFaDigits(course.valid_days)} روز • ${toFaDigits(course.max_devices)} دستگاه</span>`;
    $("ckDesc").textContent = course.description || "";
    $("ckMsg").innerHTML = "";

    const syl = course.syllabus || [];
    $("ckSyllabusWrap").innerHTML = syl.length
      ? `<strong style="font-size:0.86rem;">سرفصل‌های این دوره:</strong>
         <ul class="syllabus-list">${syl
           .map((s, i) => `<li><span class="badge neutral tnum">${toFaDigits(i + 1)}</span><span>${esc(s)}</span></li>`)
           .join("")}</ul>`
      : "";

    const hasDiscount = course.is_paid && course.discount_price_toman > 0 && course.discount_price_toman < course.price_toman;
    $("ckPriceBox").innerHTML = `
      <span style="font-weight:700;font-size:0.88rem;">مبلغ قابل پرداخت:</span>
      <div>${hasDiscount ? `<span class="price-old tnum">${formatToman(course.price_toman)}</span>` : ""}
      <span class="price-main ${course.is_paid ? "" : "free"}">${course.is_paid ? formatToman(course.effective_price_toman) : "رایگان (۰ تومان)"}</span></div>`;

    renderCheckoutBody();
    $("checkoutModal").classList.remove("hidden");
    if (currentUser && course.is_paid && course.effective_price_toman > 0 && paymentConfig?.card_to_card?.unique_amount_enabled) {
      apiFetch("/api/payments/c2c-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course_id: course.id }),
      })
        .then((q) => {
          if (activeCheckoutCourse && activeCheckoutCourse.id === course.id && !activeSmartOrder) {
            activeC2cQuote = q;
            renderCheckoutBody();
          }
        })
        .catch(() => {});
    }
  }

  function renderCheckoutBody() {
    const body = $("ckBodyArea");
    const course = activeCheckoutCourse;
    if (!body || !course) return;

    if (!currentUser) {
      body.innerHTML = `
        <div class="msg warn">برای دریافت دوره و ثبت کد اشتراک در پنل کاربری، ابتدا وارد حساب خود شوید یا در ۳۰ ثانیه ثبت‌نام کنید.</div>
        <button class="btn full lg" data-action="checkout-need-login">ورود / ثبت‌نام سریع و ادامه خرید</button>`;
      return;
    }

    if (!course.is_paid || course.effective_price_toman <= 0) {
      body.innerHTML = `
        <div class="msg ok">حساب شما (${esc(currentUser.full_name)}) آماده ثبت‌نام رایگان است؛ پس از کلیک، کد اشتراک اختصاصی در پنل شما فعال می‌شود.</div>
        <button class="btn full lg" data-action="confirm-free-enroll">تایید ثبت‌نام رایگان و ورود به دوره</button>`;
      return;
    }

    const gws = paymentConfig?.gateways || [];
    if (!gws.length) {
      body.innerHTML = `
        <div class="msg warn">درگاه پرداخت آنلاین یا شماره کارت هنوز توسط مدرس فعال نشده است. لطفاً با پشتیبانی آکادمی در تلگرام هماهنگ کنید.</div>`;
      return;
    }

    if (!gws.find((g) => g.id === selectedGatewayId)) {
      selectedGatewayId = gws[0].id;
    }

    if (activeSmartOrder) {
      renderActiveSmartOrderSheet();
      return;
    }

    const cardInfo = paymentConfig.card_to_card;
    const isCard = selectedGatewayId === "card_to_card";
    const payableToman = Number(activeC2cQuote?.payable_amount_toman || course.effective_price_toman || 0);
    const payableRial = payableToman * 10;
    const hasUniqueOffset = Number(activeC2cQuote?.unique_offset_toman || 0) > 0;

    body.innerHTML = `
      ${
        gws.length > 1
          ? `<label class="mt-8">انتخاب روش پرداخت:</label>
             <div class="gw-options">
               ${gws
                 .map(
                   (g) => `
                 <button type="button" class="gw-option ${selectedGatewayId === g.id ? "selected" : ""}" data-action="pick-gateway" data-gw="${esc(g.id)}">
                   <span class="gw-radio"></span>
                   <span>${esc(g.label)}</span>
                 </button>`
                 )
                 .join("")}
             </div>`
          : ""
      }
      ${
        isCard && cardInfo
          ? `${
               hasUniqueOffset
                 ? `<div class="smart-pay-amount-box">
                      <small class="card-sub">مبلغ دقیق اختصاصی این فاکتور (برای تایید سریع‌تر دقیقاً همین مبلغ را واریز کنید):</small>
                      <div class="smart-pay-amount-main">${toFaDigits(payableToman.toLocaleString("en-US"))} تومان</div>
                      <div class="smart-pay-amount-rial">معادل دقیق: <strong>${toFaDigits(payableRial.toLocaleString("en-US"))} ریال</strong></div>
                      <div class="btn-group mt-8" style="justify-content:center;">
                        <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${payableToman}">کپی تومان</button>
                        <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${payableRial}">کپی ریال</button>
                      </div>
                    </div>`
                 : ""
             }
             <div class="bank-card-box">
               <div class="card-row">
                 <strong>${esc(cardInfo.card_bank || "کارت بانکی آکادمی")}</strong>
                 <span>${esc(cardInfo.card_holder || "")}</span>
               </div>
               <div class="bank-card-num">${esc(cardInfo.card_number)}</div>
               <div class="card-row">
                 <small style="opacity:0.86;">${esc(cardInfo.instructions || "")}</small>
                 <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${esc(cardInfo.card_number)}">کپی شماره کارت</button>
               </div>
             </div>
             <label for="ckReceiptNote">شماره پیگیری بانکی (۶ تا ۲۰ رقم — الزامی):</label>
             <input id="ckReceiptNote" dir="ltr" placeholder="مثلاً: 748291045" />
             <label for="ckReceiptFile">تصویر اصلی رسید بانکی (${cardInfo.require_receipt_image ? "الزامی برای تایید خودکار" : "اختیاری"} — حداکثر ۵ مگابایت):</label>
             <input id="ckReceiptFile" type="file" accept="image/*" />
             <button id="ckSubmitBtn" class="btn full lg" data-action="confirm-paid-checkout">${cardInfo.provisional_mode ? "بررسی ضدتقلب و فعال‌سازی فوری دوره" : "ثبت فیش واریزی و ارسال برای تایید مدرس"}</button>`
          : `<button id="ckSubmitBtn" class="btn full lg" data-action="confirm-paid-checkout">انتقال به درگاه پرداخت و دریافت آنی کد اشتراک</button>`
      }`;
  }

  async function confirmFreeEnroll() {
    if (!activeCheckoutCourse) return;
    const msg = $("ckMsg");
    msg.innerHTML = '<div class="msg ok">در حال ثبت‌نام و صدور کد اشتراک رایگان...</div>';
    try {
      const res = await apiFetch(`/api/courses/${encodeURIComponent(activeCheckoutCourse.id)}/enroll-free`, {
        method: "POST",
      });
      await unlockCodeAutomatically(res.access_code);
      await refreshUserAccount();
      renderCoursesStorefront(coursesCache);
      closeCheckoutModal();
      showTab("account");
      showUserSection("courses");
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function confirmPaidCheckout() {
    if (!activeCheckoutCourse) return;
    const msg = $("ckMsg");
    const btn = $("ckSubmitBtn");
    if (btn) btn.disabled = true;
    msg.innerHTML = '<div class="msg ok">در حال برقراری ارتباط با سامانه پرداخت...</div>';

    try {
      let receiptUrl = "";
      let receiptNote = "";
      if (selectedGatewayId === "card_to_card") {
        receiptNote = ($("ckReceiptNote")?.value || "").trim();
        const fileEl = $("ckReceiptFile");
        if (fileEl && fileEl.files && fileEl.files[0]) {
          msg.innerHTML = '<div class="msg ok">در حال بارگذاری تصویر فیش واریزی...</div>';
          const fd = new FormData();
          fd.append("file", fileEl.files[0]);
          const up = await apiFetch("/api/account/upload-receipt", { method: "POST", body: fd });
          receiptUrl = up.receipt_url || "";
        }
      }

      const res = await apiFetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_id: activeCheckoutCourse.id,
          gateway: selectedGatewayId,
          receipt_note: receiptNote,
          receipt_url: receiptUrl,
        }),
      });

      if (res.mode === "redirect" && res.payment_url) {
        window.location.href = res.payment_url;
        return;
      }

      if (res.mode === "provisional") {
        msg.innerHTML = "";
        activeSmartOrder = {
          mode: "provisional",
          order_code: res.order_code,
          course_title: res.course_title || activeCheckoutCourse?.title || "",
          payable_amount_toman: Number(res.amount_toman || 0),
          provisional_hours: Number(res.provisional_hours || 24),
          issued_code_plain: res.issued_code_plain || "",
          status: "provisional",
        };
        renderActiveSmartOrderSheet();
        if (res.issued_code_plain) {
          await unlockCodeAutomatically(res.issued_code_plain);
        }
        await refreshUserAccount();
        renderCoursesStorefront(coursesCache);
        return;
      }

      if (res.mode === "card_to_card") {
        msg.innerHTML = "";
        activeSmartOrder = {
          mode: "card_to_card",
          order_code: res.order_code,
          course_title: res.course_title || activeCheckoutCourse?.title || "",
          payable_amount_toman: Number(res.amount_toman || activeCheckoutCourse?.effective_price_toman || 0),
          status: "pending_review",
          telegram_notified: Boolean(res.telegram_notified),
        };
        renderActiveSmartOrderSheet();
        startSmartOrderLivePolling();
        refreshUserAccount();
        return;
      }

      if (res.mode === "free" && res.access_code) {
        await unlockCodeAutomatically(res.access_code);
        await refreshUserAccount();
        closeCheckoutModal();
        showTab("account");
      }
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function unlockCodeAutomatically(plainCode) {
    if (!plainCode) return false;
    try {
      await apiFetch("/api/student/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_code: plainCode, device_id: getStableDeviceId() }),
      });
      await refreshStudentSession();
      await loadVaultVideos();
      return true;
    } catch (e) {
      alert(e.message);
      return false;
    }
  }

  async function handlePaymentResultHash() {
    const h = window.location.hash || "";
    if (!h.startsWith("#payment-result")) return;
    const qs = new URLSearchParams(h.split("?")[1] || "");
    const orderCode = qs.get("order") || "";
    const status = qs.get("status") || "";
    const card = $("paymentResultCard");
    if (!card) return;
    card.classList.remove("hidden");

    if (status === "paid" && orderCode) {
      card.innerHTML = '<div class="msg ok">پرداخت تایید شد؛ در حال دریافت رسید و کد اشتراک اختصاصی...</div>';
      try {
        const res = await apiFetch(`/api/payments/orders/${encodeURIComponent(orderCode)}`);
        const o = res.order;
        card.innerHTML = `
          <div class="card-row">
            <div>
              <h3 class="card-title st-ok">پرداخت موفق و فعال‌سازی دوره انجام شد!</h3>
              <p class="card-sub">دوره: <strong>${esc(o.course_title || "")}</strong> • شماره پیگیری بانک: <code class="tnum">${esc(o.gateway_ref_id)}</code> • کد سفارش: <code>${esc(o.order_code)}</code></p>
            </div>
            <button class="btn secondary sm" data-action="dismiss-payment-result">بستن</button>
          </div>
          <div class="enrollment-code-box mt-12">
            <div>
              <small class="card-sub">کد اشتراک اختصاصی شما:</small><br/>
              <code>${esc(o.issued_code_plain)}</code>
            </div>
            <div class="btn-group">
              <button class="btn secondary sm" data-action="copy-text" data-copy="${esc(o.issued_code_plain)}">کپی کد</button>
              <button class="btn sm" data-action="activate-and-watch" data-code="${esc(o.issued_code_plain)}">فعال‌سازی روی این دستگاه و ورود به کلاس</button>
            </div>
          </div>`;
        await refreshUserAccount();
      } catch {
        card.innerHTML = `<div class="msg ok">پرداخت سفارش <code>${esc(orderCode)}</code> با موفقیت تایید شد! برای مشاهده کد اشتراک، وارد بخش «پنل کاربری من ← دوره‌های من» شوید.</div>`;
      }
    } else {
      card.innerHTML = `
        <div class="card-row">
          <div class="msg err mb-0" style="flex:1;">پرداخت ناموفق بود یا توسط شما لغو شد (سفارش: ${esc(orderCode || "—")}). در صورت کسر وجه، مبلغ حداکثر تا ۷۲ ساعت به حساب بانکی شما بازمی‌گردد.</div>
          <button class="btn secondary sm" data-action="dismiss-payment-result">بستن</button>
        </div>`;
    }
    history.replaceState(null, "", window.location.pathname);
  }


  function renderActiveSmartOrderSheet() {
    const body = $("ckBodyArea");
    const o = activeSmartOrder;
    if (!body || !o) return;
    const card = o.card || paymentConfig.card_to_card || {};
    const payableToman = Number(o.payable_amount_toman || 0);
    const payableRial = Number(o.payable_amount_rial || payableToman * 10);

    if (o.status === "paid" && o.issued_code_plain) {
      stopSmartPayTimers();
      if ($("ckMsg")) $("ckMsg").innerHTML = "";
      body.innerHTML = `
        <div class="msg ok">پرداخت شما تایید شد و دوره با موفقیت فعال گردید!</div>
        <div class="enrollment-code-box">
          <div>
            <small class="card-sub">کد اشتراک اختصاصی شما (سفارش ${esc(o.order_code)}):</small><br/>
            <code>${esc(o.issued_code_plain)}</code>
          </div>
          <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${esc(o.issued_code_plain)}">کپی کد</button>
        </div>
        <button class="btn full lg" data-action="activate-and-watch" data-code="${esc(o.issued_code_plain)}">فعال‌سازی روی این دستگاه و ورود مستقیم به کلاس‌ها</button>`;
      return;
    }

    if (o.mode === "provisional" && o.issued_code_plain) {
      stopSmartPayTimers();
      if ($("ckMsg")) $("ckMsg").innerHTML = "";
      body.innerHTML = `
        <div class="msg ok">
          <strong>دسترسی موقت محافظت‌شده (${toFaDigits(o.provisional_hours || 24)} ساعته) برای شما فعال شد!</strong><br/>
          بررسی امنیتی اولیه انجام شد و شما همین الان می‌توانید روی ۱ دستگاه وارد کلاس‌ها شوید. پس از تایید نهایی مدرس در تلگرام، اعتبار اشتراک شما خودکار به دوره کامل ارتقا می‌یابد.
        </div>
        <div class="enrollment-code-box">
          <div>
            <small class="card-sub">کد اشتراک فعال شما (سفارش ${esc(o.order_code)}):</small><br/>
            <code>${esc(o.issued_code_plain)}</code>
          </div>
          <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${esc(o.issued_code_plain)}">کپی کد</button>
        </div>
        <button class="btn full lg" data-action="activate-and-watch" data-code="${esc(o.issued_code_plain)}">ورود مستقیم به کلاس‌های دوره</button>`;
      return;
    }

    if (o.status === "rejected" || o.status === "revoked_fraud") {
      stopSmartPayTimers();
      body.innerHTML = `
        <button type="button" class="btn secondary full" data-action="close-checkout">بستن و بازگشت</button>`;
      return;
    }

    if (o.mode === "card_to_card" || o.status === "pending_review") {
      body.innerHTML = `
        <div class="card-row">
          <span class="smart-pay-pulse"><span class="smart-pay-dot"></span> در انتظار تایید فوری مدرس...</span>
          <span class="badge neutral">کد سفارش: <code>${esc(o.order_code)}</code></span>
        </div>
        <div class="msg ok mt-12">
          ${o.telegram_notified
            ? "مشخصات واریز شما با موفقیت به تلگرام مدرس ارسال شد! به محض لمس دکمه تایید توسط مدرس، همین صفحه خودکار سبز می‌شود و کد اشتراک نمایش داده می‌شود."
            : "فیش واریزی شما ثبت شد و در انتظار تایید مدرس است؛ به محض تایید، همین صفحه خودکار سبز می‌شود."}
        </div>
        <p class="card-sub">اگر نمی‌خواهید منتظر بمانید، می‌توانید این پنجره را ببندید؛ کد اشتراک پس از تایید، همیشه در بخش «پنل کاربری من ← دوره‌های من» در دسترس شما خواهد بود.</p>
        <div class="btn-group mt-12">
          <button type="button" class="btn" style="flex:1;" data-action="check-smart-order-now">بررسی فوری وضعیت</button>
          <button type="button" class="btn secondary sm" data-action="go-my-courses">رفتن به پنل کاربری من</button>
        </div>`;
      return;
    }

    body.innerHTML = `
      <div class="card-row">
        <span class="smart-pay-pulse"><span class="smart-pay-dot"></span> در انتظار دریافت پیامک واریز بانکی...</span>
        <span id="smartCountdownBadge" class="timer-pill">--:--</span>
      </div>

      <div class="smart-pay-amount-box">
        <small class="card-sub">مبلغ دقیق و یکتای قابل واریز (تا آخرین رقم دقیق بزنید):</small>
        <div class="smart-pay-amount-main">${toFaDigits(payableToman.toLocaleString("en-US"))} تومان</div>
        <div class="smart-pay-amount-rial">معادل دقیق: <strong>${toFaDigits(payableRial.toLocaleString("en-US"))} ریال</strong></div>
        <div class="btn-group mt-8" style="justify-content:center;">
          <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${payableToman}">کپی مبلغ به تومان</button>
          <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${payableRial}">کپی مبلغ به ریال</button>
        </div>
      </div>

      <div class="bank-card-box">
        <div class="card-row">
          <strong>${esc(card.card_bank || "کارت بانکی آکادمی")}</strong>
          <span>${esc(card.card_holder || "")}</span>
        </div>
        <div class="bank-card-num">${esc(card.card_number || "—")}</div>
        <div class="card-row">
          <small style="opacity:0.86;">کد سفارش: <code>${esc(o.order_code)}</code></small>
          <button type="button" class="btn secondary sm" data-action="copy-text" data-copy="${esc(card.card_number || "")}">کپی شماره کارت</button>
        </div>
      </div>

      <div class="msg warn mb-0">
        <strong>نکته حیاتی:</strong> از اپلیکیشن بانکی خودتان دقیقاً مبلغ <strong>${toFaDigits(payableToman.toLocaleString("en-US"))} تومان</strong> (${toFaDigits(payableRial.toLocaleString("en-US"))} ریال) را واریز کنید. به محض واریز، این صفحه خودکار سبز می‌شود و کد اشتراک نمایش داده می‌شود.
      </div>

      <div class="btn-group mt-12">
        <button type="button" class="btn" style="flex:1;" data-action="check-smart-order-now">واریز کردم — بررسی فوری</button>
        <button type="button" class="btn secondary sm" data-action="toggle-smart-fallback">تاخیر در پیامک؟ ثبت دستی پیگیری</button>
      </div>

      <div id="smartFallbackBox" class="hidden mt-12">
        <label for="smartFallbackNote">کد پیگیری / ۴ رقم آخر کارت واریزکننده:</label>
        <input id="smartFallbackNote" placeholder="مثلاً: کد پیگیری 748291" />
        <button type="button" class="btn secondary full" data-action="submit-smart-fallback">ارسال برای تایید دستی مدرس</button>
      </div>`;
  }

  async function pollSmartOrderStatus(manual = false) {
    if (!activeSmartOrder || !activeSmartOrder.order_code) return;
    try {
      const st = await apiFetch(`/api/payments/orders/${encodeURIComponent(activeSmartOrder.order_code)}/status`);
      if (st.status === "paid") {
        activeSmartOrder.status = "paid";
        activeSmartOrder.issued_code_plain = st.issued_code_plain;
        if ($("ckMsg")) $("ckMsg").innerHTML = "";
        renderActiveSmartOrderSheet();
        await unlockCodeAutomatically(st.issued_code_plain);
        await refreshUserAccount();
        renderCoursesStorefront(coursesCache);
        return;
      }
      if (st.status === "rejected" || st.status === "revoked_fraud") {
        stopSmartPayTimers();
        activeSmartOrder.status = "rejected";
        if ($("ckMsg")) {
          $("ckMsg").innerHTML = '<div class="msg err">این فیش واریزی توسط مدرس رد شد؛ لطفاً کد پیگیری یا مبلغ واریزی را بررسی کرده و دوباره تلاش کنید یا با پشتیبانی تلگرام هماهنگ نمایید.</div>';
        }
        renderActiveSmartOrderSheet();
        await refreshUserAccount();
        return;
      }
      if (st.status === "expired") {
        stopSmartPayTimers();
        $("ckMsg").innerHTML = '<div class="msg err">مهلت واریز این فاکتور به پایان رسید؛ لطفاً پنجره را ببندید و دوباره فاکتور جدید بگیرید.</div>';
        return;
      }
      if (manual) {
        const waitTxt =
          activeSmartOrder.mode === "card_to_card"
            ? "در حال انتظار برای تایید مدرس از تلگرام؛ سیستم هر ۵ ثانیه خودکار بررسی می‌کند."
            : "هنوز پیامک واریز از بانک نرسیده است؛ سیستم هر ۵ ثانیه خودکار بررسی می‌کند.";
        $("ckMsg").innerHTML = `<div class="msg warn">${waitTxt}</div>`;
      }
    } catch {}
  }

  function startSmartOrderLivePolling() {
    stopSmartPayTimers();
    const updateCountdown = () => {
      const el = $("smartCountdownBadge");
      if (!el || !activeSmartOrder) return;
      const left = Math.max(0, Number(activeSmartOrder.expires_at_ts || 0) - Math.floor(Date.now() / 1000));
      const m = String(Math.floor(left / 60)).padStart(2, "0");
      const s = String(left % 60).padStart(2, "0");
      el.textContent = `${m}:${s}`;
      el.classList.toggle("low", left <= 300 && left > 60);
      el.classList.toggle("critical", left <= 60);
      if (Number(activeSmartOrder.expires_at_ts || 0) > 0 && left <= 0) stopSmartPayTimers();
    };
    updateCountdown();
    smartTickTimer = setInterval(updateCountdown, 1000);
    smartPollTimer = setInterval(() => pollSmartOrderStatus(false), 5000);
  }

  async function loadAdminBlacklist() {
    const box = $("adminBlacklistTable");
    if (!box) return;
    try {
      const data = await apiFetch("/api/admin/blacklist");
      const rows = data.items || [];
      if (!rows.length) {
        box.innerHTML = '<p class="card-sub">لیست سیاه ضدتقلب خالی است (هنوز مورد متخلفی مسدود نشده است).</p>';
        return;
      }
      box.innerHTML = `
        <table>
          <thead><tr><th>نوع</th><th>مقدار مسدودشده</th><th>علت</th><th>تاریخ</th><th>عملیات</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (r) => `<tr>
                  <td><span class="badge bad">${r.entry_type === "phone" ? "موبایل" : "هش IP"}</span></td>
                  <td><code>${esc(r.entry_value)}</code></td>
                  <td>${esc(r.reason || "—")}</td>
                  <td>${esc(new Date(r.created_at).toLocaleString("fa-IR"))}</td>
                  <td><button class="btn secondary sm" data-action="unban-blacklist" data-id="${esc(r.id)}">رفع مسدودیت</button></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function removeBlacklistItem(id) {
    if (!confirm("این مورد از لیست سیاه خارج و در صورت شماره موبایل، حساب کاربر مجدداً فعال شود؟")) return;
    try {
      await apiFetch(`/api/admin/blacklist/${encodeURIComponent(id)}`, { method: "DELETE" });
      loadAdminBlacklist();
      loadAdminStudents();
    } catch (e) {
      alert(e.message);
    }
  }


  // ==================== v8.5 ADMIN LIVE CHAT INBOX & WIDGET SETTINGS ====================
  async function loadAdminChatSessions(silent = false) {
    const box = $("adminChatSessionsList");
    try {
      const data = await apiFetch("/api/admin/chat/sessions");
      adminChatSessions = data.sessions || [];
      const totalUnread = Number(data.total_unread || 0);
      const badge = $("adminChatUnreadBadge");
      if (badge) {
        badge.textContent = toFaDigits(totalUnread);
        badge.classList.toggle("hidden", totalUnread <= 0);
      }
      if (!box) return;
      if (!adminChatSessions.length) {
        box.innerHTML = '<p class="card-sub" style="padding:16px;">هنوز هیچ گفتگویی در چت زنده سایت ثبت نشده است.</p>';
        return;
      }
      box.innerHTML = adminChatSessions
        .map(
          (s) => `
          <button type="button" class="admin-chat-item ${activeAdminChatId === s.id ? "active" : ""}" data-action="open-admin-chat" data-id="${esc(s.id)}">
            <div class="card-row">
              <strong>${esc(s.visitor_name)}</strong>
              ${Number(s.unread_admin || 0) > 0 ? `<span class="badge bad">${toFaDigits(s.unread_admin)} جدید</span>` : `<span class="badge ${s.status === "open" ? "ok" : "neutral"}">${s.status === "open" ? "باز" : "بسته"}</span>`}
            </div>
            <div class="card-sub tnum"><code>${esc(s.short_code)}</code> • ${esc(s.visitor_phone)}</div>
            <div class="card-sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(s.last_message_preview || "")}</div>
          </button>`
        )
        .join("");
    } catch (e) {
      if (!silent && box) box.innerHTML = `<div class="msg err" style="margin:12px;">${esc(e.message)}</div>`;
    }
  }

  function renderAdminChatMessageHtml(m) {
    const isAdmin = m.sender === "admin" || m.sender === "system";
    const imgHtml = m.attachment_url
      ? `<div><a href="${esc(safeHref(m.attachment_url))}" target="_blank" rel="noopener noreferrer"><img src="${esc(safeHref(m.attachment_url))}" style="max-width:220px;border-radius:8px;margin-top:6px;" alt="پیوست" /></a></div>`
      : "";
    return `
      <div class="mlchat-row ${isAdmin ? "is-user" : "is-bot"}">
        <div class="mlchat-bubble" style="max-width:82%;">
          <div style="font-size:0.72rem;font-weight:800;opacity:0.85;">${esc(m.sender_name || (isAdmin ? "پشتیبانی مثلب" : "دانش‌آموز"))}</div>
          ${m.body ? `<div>${esc(m.body).replace(/\n/g, "<br/>")}</div>` : ""}
          ${imgHtml}
          <div class="mlchat-bubble-meta"><span>${esc(new Date(m.created_at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }))}</span></div>
        </div>
      </div>`;
  }

  async function openAdminChatSession(sessionId) {
    activeAdminChatId = sessionId;
    activeAdminChatLastId = 0;
    const thread = $("adminChatThread");
    const inp = $("adminChatReplyInput");
    const btn = $("adminChatReplyBtn");
    if (thread) thread.innerHTML = '<p class="card-sub" style="text-align:center;">در حال بارگذاری پیام‌ها...</p>';
    try {
      const data = await apiFetch(`/api/admin/chat/sessions/${encodeURIComponent(sessionId)}/messages?after_id=0`);
      const s = data.session;
      const msgs = data.messages || [];
      $("adminChatActiveTitle").textContent = `${s.visitor_name} (${s.visitor_phone}) — ${s.short_code}`;
      $("adminChatActiveActions").innerHTML = `
        <button type="button" class="btn secondary sm" data-action="toggle-admin-chat-status" data-id="${esc(s.id)}" data-next="${s.status === "open" ? "closed" : "open"}">${s.status === "open" ? "بستن گفتگو" : "بازگشایی گفتگو"}</button>`;
      if (thread) {
        thread.innerHTML = msgs.map(renderAdminChatMessageHtml).join("") || '<p class="card-sub">هنوز پیامی ارسال نشده است.</p>';
        thread.scrollTop = thread.scrollHeight;
      }
      if (msgs.length) activeAdminChatLastId = Number(msgs[msgs.length - 1].id || 0);
      if (inp) { inp.disabled = false; inp.focus(); }
      if (btn) btn.disabled = false;
      loadAdminChatSessions(true);
    } catch (e) {
      if (thread) thread.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function pollActiveAdminChatDelta() {
    if (!activeAdminChatId) return;
    try {
      const data = await apiFetch(
        `/api/admin/chat/sessions/${encodeURIComponent(activeAdminChatId)}/messages?after_id=${activeAdminChatLastId}`
      );
      const msgs = data.messages || [];
      if (!msgs.length) return;
      const thread = $("adminChatThread");
      if (thread) {
        msgs.forEach((m) => {
          thread.insertAdjacentHTML("beforeend", renderAdminChatMessageHtml(m));
          if (Number(m.id) > activeAdminChatLastId) activeAdminChatLastId = Number(m.id);
        });
        thread.scrollTop = thread.scrollHeight;
      }
    } catch {}
  }

  async function sendAdminChatReply(e) {
    if (e) e.preventDefault();
    if (!activeAdminChatId) return;
    const inp = $("adminChatReplyInput");
    const text = (inp?.value || "").trim();
    if (!text) return;
    inp.value = "";
    try {
      const res = await apiFetch(`/api/admin/chat/sessions/${encodeURIComponent(activeAdminChatId)}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const m = res.message;
      const thread = $("adminChatThread");
      if (thread && m) {
        thread.insertAdjacentHTML("beforeend", renderAdminChatMessageHtml(m));
        thread.scrollTop = thread.scrollHeight;
        if (Number(m.id) > activeAdminChatLastId) activeAdminChatLastId = Number(m.id);
      }
      loadAdminChatSessions(true);
    } catch (err) {
      alert(err.message);
    }
  }

  async function toggleAdminChatStatus(sid, nextStatus) {
    await apiFetch(`/api/admin/chat/sessions/${encodeURIComponent(sid)}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    openAdminChatSession(sid);
  }

  async function loadAdminChatSettings() {
    try {
      const data = await apiFetch("/api/admin/chat/settings");
      const s = data.settings || {};
      if ($("csChatEnabled")) $("csChatEnabled").checked = s.chat_enabled !== false;
      if ($("csChatOnline")) $("csChatOnline").checked = s.chat_online !== false;
      if ($("csChatTitle")) $("csChatTitle").value = s.chat_title || "پشتیبانی مثلب";
      if ($("csChatSubtitle")) $("csChatSubtitle").value = s.chat_subtitle || "";
      if ($("csChatWelcome")) $("csChatWelcome").value = s.chat_welcome || "";
      if ($("csChatOfflineNote")) $("csChatOfflineNote").value = s.chat_offline_note || "";
      if ($("csChatFaqsJson")) $("csChatFaqsJson").value = JSON.stringify(s.chat_faq_items || [], null, 2);
    } catch {}
  }

  async function saveAdminChatSettings() {
    const msg = $("adminChatSettingsMsg");
    msg.innerHTML = "";
    try {
      let faqs = [];
      const rawFaq = ($("csChatFaqsJson")?.value || "").trim();
      if (rawFaq) faqs = JSON.parse(rawFaq);
      const res = await apiFetch("/api/admin/chat/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_enabled: $("csChatEnabled").checked,
          chat_online: $("csChatOnline").checked,
          chat_title: $("csChatTitle").value.trim(),
          chat_subtitle: $("csChatSubtitle").value.trim(),
          chat_welcome: $("csChatWelcome").value.trim(),
          chat_offline_note: $("csChatOfflineNote").value.trim(),
          chat_faq_items: faqs,
        }),
      });
      chatConfigCache = res.settings;
      window.dispatchEvent(new CustomEvent("mathlab:bootstrap-ready"));
      msg.innerHTML = '<div class="msg ok">تنظیمات چت آنلاین سایت با موفقیت ذخیره و اعمال شد!</div>';
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function setupAdminTelegramWebhook() {
    const msg = $("tgApprovalMsg");
    msg.innerHTML = '<div class="msg ok">در حال ثبت وبهوک امن در تلگرام و ساخت لینک اتصال...</div>';
    try {
      const res = await apiFetch("/api/admin/telegram/setup-webhook", { method: "POST" });
      msg.innerHTML = `<div class="msg ok">وبهوک ربات <strong>@${esc(res.bot_username)}</strong> با موفقیت فعال شد! حالا روی دکمه <strong>«۲. اتصال تلگرام من»</strong> بزنید و در تلگرام <strong>Start</strong> را لمس کنید.</div>`;
      const linkBtn = $("tgPairLinkBtn");
      if (linkBtn && res.pair_deep_link) {
        linkBtn.href = res.pair_deep_link;
        linkBtn.classList.remove("hidden");
      }
      loadAdminPaymentSettings();
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function sendAdminTelegramTestButton() {
    const msg = $("tgApprovalMsg");
    msg.innerHTML = '<div class="msg ok">در حال ارسال پیام تست با دکمه شیشه‌ای به تلگرام شما...</div>';
    try {
      const res = await apiFetch("/api/admin/telegram/test-button", { method: "POST" });
      msg.innerHTML = `<div class="msg ok">پیام تست به چت <code>${esc(res.chat_id)}</code> ارسال شد! تلگرام را باز کنید و روی دکمه شیشه‌ای ضربه بزنید.</div>`;
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }


  // ==================== FULL STUDENT ACCOUNT PORTAL ====================
  function switchAuthMode(mode) {
    const isReg = mode === "register";
    $("authSwitchLogin").classList.toggle("active", !isReg);
    $("authSwitchRegister").classList.toggle("active", isReg);
    $("userLoginForm").classList.toggle("hidden", isReg);
    $("userRegisterForm").classList.toggle("hidden", !isReg);
    $("userAuthMsg").innerHTML = "";
  }

  function updateHeaderAndSidebarAccountUI() {
    const topTxt = $("topbarAccountText");
    const sideTitle = $("sidePassTitle");
    const sideSub = $("sidePassSub");
    const heroBtn = $("heroCtaAccountBtn");
    if (currentUser) {
      if (topTxt) topTxt.textContent = currentUser.full_name;
      if (sideTitle) sideTitle.textContent = currentUser.full_name;
      if (sideSub) sideSub.textContent = `${currentUser.grade} • ${toFaDigits(userEnrollments.length)} دوره فعال`;
      if (heroBtn) heroBtn.querySelector("span").textContent = "ورود به دوره‌های من";
    } else {
      if (topTxt) topTxt.textContent = "ورود / ثبت‌نام";
      if (sideTitle) sideTitle.textContent = "حساب کاربری دانش‌آموز";
      if (sideSub) sideSub.textContent = "ورود یا ثبت‌نام برای دریافت دوره‌ها";
      if (heroBtn) heroBtn.querySelector("span").textContent = "ورود به پنل کاربری";
    }
  }

  function renderUserDashboard() {
    if (!currentUser) {
      $("userAuthCard").classList.remove("hidden");
      $("userDashboardView").classList.add("hidden");
      updateHeaderAndSidebarAccountUI();
      return;
    }

    $("userAuthCard").classList.add("hidden");
    $("userDashboardView").classList.remove("hidden");
    $("uDashWelcome").textContent = `خوش آمدید، ${currentUser.full_name}`;
    $("uDashGradeBadge").textContent = currentUser.grade || "دانش‌آموز مثلب";
    $("uDashPhoneLine").textContent = `شماره موبایل ثبت‌شده: ${toFaDigits(currentUser.phone)}`;

    $("uProfName").value = currentUser.full_name || "";
    $("uProfGrade").value = currentUser.grade || "دوازدهم تجربی";

    $("uStatCourses").textContent = toFaDigits(userEnrollments.length);
    $("uStatExams").textContent = toFaDigits(userExamHistory.length);
    $("uStatOrders").textContent = toFaDigits(userOrders.length);
    if (userExamHistory.length) {
      const avg = Math.round(
        userExamHistory.reduce((acc, s) => acc + Number(s.estimated_taraz || 0), 0) / userExamHistory.length
      );
      $("uStatAvgTaraz").textContent = toFaDigits(avg);
    } else {
      $("uStatAvgTaraz").textContent = "—";
    }

    // 1) My Courses & Auto-Issued Access Codes
    const eGrid = $("userEnrollmentsGrid");
    if (!userEnrollments.length) {
      eGrid.innerHTML = `<div class="empty-state">
        <svg class="ic ic-lg"><use href="#i-video"/></svg>
        <strong>هنوز در دوره‌ای ثبت‌نام نکرده‌اید</strong>
        <span>از صفحه اصلی می‌توانید در دوره‌های رایگان ثبت‌نام کنید یا دوره ویژه تهیه کنید.</span>
        <div class="mt-12"><button class="btn sm" data-tab="home">مشاهده دوره‌های مثلب</button></div>
      </div>`;
    } else {
      eGrid.innerHTML = userEnrollments
        .map((e) => {
          const expStr = e.expires_at ? new Date(e.expires_at * 1000).toLocaleDateString("fa-IR") : "نامحدود";
          return `
            <article class="course-card">
              <div class="course-cover theme-${esc(e.cover_theme || "blue")}">
                <div class="course-cover-top">
                  <span class="cover-topic">${esc(e.course_topic)}</span>
                  <span class="cover-status open">${e.revoked ? "مسدود" : "فعال"}</span>
                </div>
                <div class="cover-math-mark tnum">
                  <span>اعتبار تا ${expStr}</span>
                  <span>•</span>
                  <span>دستگاه: ${toFaDigits(e.active_devices)}/${toFaDigits(e.max_devices)}</span>
                </div>
              </div>
              <div class="course-body">
                <h3>${esc(e.course_title)}</h3>
                <div class="enrollment-code-box">
                  <code>${esc(e.access_code_plain || "—")}</code>
                  <button class="btn secondary sm" data-action="copy-text" data-copy="${esc(e.access_code_plain || "")}">کپی کد</button>
                </div>
                <button class="btn full" data-action="activate-and-watch" data-code="${esc(e.access_code_plain || "")}">
                  <svg class="ic ic-sm"><use href="#i-video"/></svg>
                  <span>فعال‌سازی و ورود به کلاس‌های دوره</span>
                </button>
              </div>
            </article>`;
        })
        .join("");
    }

    // 2) Exam History Table
    const exBox = $("userExamHistoryTable");
    exBox.innerHTML = userExamHistory.length
      ? `<table><thead><tr><th>عنوان آزمون</th><th>درصد</th><th>تراز</th><th>صحیح / غلط / نزده</th><th>تاریخ</th></tr></thead><tbody>
          ${userExamHistory
            .map(
              (s) => `<tr>
                <td><strong>${esc(s.exam_title || "آزمون مثلب")}</strong></td>
                <td class="tnum"><strong>${toFaDigits(Number(s.percentage))}%</strong></td>
                <td class="tnum">${toFaDigits(Number(s.estimated_taraz))}</td>
                <td class="tnum">${toFaDigits(s.correct_count)} / ${toFaDigits(s.wrong_count)} / ${toFaDigits(s.blank_count)}</td>
                <td>${esc(new Date(s.created_at).toLocaleDateString("fa-IR"))}</td>
              </tr>`
            )
            .join("")}</tbody></table>`
      : '<p class="card-sub">هنوز در آزمونی شرکت نکرده‌اید؛ پس از شرکت در هر آزمون کارنامه شما اینجا ثبت می‌شود.</p>';

    // 3) Orders & Receipts Table
    const ordBox = $("userOrdersTable");
    const statusMap = {
      paid: { txt: "پرداخت موفق", cls: "ok" },
      pending_sms: { txt: "در انتظار واریز هوشمند", cls: "warn" },
      provisional: { txt: "فعال موقت (در انتظار تایید نهایی)", cls: "ok" },
      revoked_fraud: { txt: "ابطال امنیتی", cls: "bad" },
      pending_review: { txt: "در انتظار تایید فیش", cls: "warn" },
      pending: { txt: "ناتمام / در انتظار درگاه", cls: "neutral" },
      failed: { txt: "ناموفق", cls: "bad" },
      rejected: { txt: "رد شده", cls: "bad" },
    };
    ordBox.innerHTML = userOrders.length
      ? `<table><thead><tr><th>کد سفارش</th><th>دوره</th><th>مبلغ</th><th>روش</th><th>وضعیت</th><th>کد اشتراک / پیگیری</th></tr></thead><tbody>
          ${userOrders
            .map((o) => {
              const st = statusMap[o.status] || { txt: o.status, cls: "neutral" };
              return `<tr>
                <td><code>${esc(o.order_code)}</code></td>
                <td><strong>${esc(o.course_title || "")}</strong></td>
                <td class="tnum">${formatToman(o.amount_toman)}</td>
                <td>${esc(o.gateway)}</td>
                <td><span class="badge ${st.cls}">${st.txt}</span></td>
                <td>${o.issued_code_plain ? `<code>${esc(o.issued_code_plain)}</code>` : esc(o.gateway_ref_id || o.receipt_note || "—")}</td>
              </tr>`;
            })
            .join("")}</tbody></table>`
      : '<p class="card-sub">هنوز سفارشی ثبت نشده است.</p>';

    updateHeaderAndSidebarAccountUI();
  }

  async function refreshUserAccount() {
    try {
      const data = await apiFetch("/api/account/me");
      if (data.authenticated && data.user) {
        currentUser = data.user;
        userEnrollments = data.enrollments || [];
        userOrders = data.orders || [];
        userExamHistory = data.exam_history || [];
      } else {
        currentUser = null;
        userEnrollments = [];
        userOrders = [];
        userExamHistory = [];
      }
      renderUserDashboard();
      renderCoursesStorefront(coursesCache);
    } catch {}
  }

  async function doUserLogin(e) {
    e.preventDefault();
    const msg = $("userAuthMsg");
    msg.innerHTML = "";
    try {
      await apiFetch("/api/account/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: $("uLoginPhone").value.trim(),
          password: $("uLoginPass").value,
        }),
      });
      $("uLoginPass").value = "";
      await refreshUserAccount();
      if (pendingCheckoutCourseId) {
        const cid = pendingCheckoutCourseId;
        pendingCheckoutCourseId = null;
        showTab("home");
        openCheckoutModal(cid);
      }
    } catch (err) {
      msg.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
    }
  }

  async function doUserRegister(e) {
    e.preventDefault();
    const msg = $("userAuthMsg");
    msg.innerHTML = "";
    try {
      await apiFetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: $("uRegName").value.trim(),
          phone: $("uRegPhone").value.trim(),
          grade: $("uRegGrade").value,
          password: $("uRegPass").value,
        }),
      });
      $("uRegPass").value = "";
      await refreshUserAccount();
      if (pendingCheckoutCourseId) {
        const cid = pendingCheckoutCourseId;
        pendingCheckoutCourseId = null;
        showTab("home");
        openCheckoutModal(cid);
      }
    } catch (err) {
      msg.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
    }
  }

  async function doUserLogout() {
    try { await apiFetch("/api/account/logout", { method: "POST" }); } catch {}
    currentUser = null;
    userEnrollments = [];
    userOrders = [];
    userExamHistory = [];
    renderUserDashboard();
    renderCoursesStorefront(coursesCache);
  }

  async function doUserProfileUpdate(e) {
    e.preventDefault();
    const msg = $("userProfileMsg");
    msg.innerHTML = "";
    try {
      await apiFetch("/api/account/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: $("uProfName").value.trim(),
          grade: $("uProfGrade").value,
          current_password: $("uProfCurPass").value || undefined,
          new_password: $("uProfNewPass").value || undefined,
        }),
      });
      $("uProfCurPass").value = "";
      $("uProfNewPass").value = "";
      msg.innerHTML = '<div class="msg ok">اطلاعات پروفایل با موفقیت ذخیره شد.</div>';
      refreshUserAccount();
    } catch (err) {
      msg.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
    }
  }

  // ==================== ADMIN: COURSES, ORDERS, GATEWAYS & STUDENTS ====================
  async function loadAdminCourses() {
    const box = $("adminCoursesTable");
    const sel = $("grantCourseSelect");
    if (!box) return;
    try {
      const data = await apiFetch("/api/admin/courses");
      const list = data.courses || [];
      if (sel) {
        sel.innerHTML = list.length
          ? list.map((c) => `<option value="${esc(c.id)}">${esc(c.title)} (${c.is_paid ? formatToman(c.effective_price_toman) : "رایگان"})</option>`).join("")
          : '<option value="">ابتدا دوره بسازید</option>';
      }
      if (!list.length) {
        box.innerHTML = '<p class="card-sub">هنوز دوره‌ای ساخته نشده است.</p>';
        return;
      }
      box.innerHTML = `
        <table>
          <thead><tr><th>عنوان دوره</th><th>مبحث / اسکوپ</th><th>نوع و قیمت</th><th>دانش‌آموزان</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>
            ${list
              .map(
                (c) => `<tr>
                  <td><strong>${esc(c.title)}</strong></td>
                  <td>${esc(c.topic)} / <code>${esc(c.access_scope)}</code></td>
                  <td class="tnum">${c.is_paid ? `<span class="badge warn">${formatToman(c.effective_price_toman)}</span>` : '<span class="badge ok">رایگان</span>'}</td>
                  <td class="tnum">${toFaDigits(c.enrolled_count)} نفر</td>
                  <td><span class="badge ${c.status === "published" ? "ok" : "neutral"}">${c.status === "published" ? "منتشرشده" : "پیش‌نویس"}</span></td>
                  <td>
                    <div class="btn-group">
                      <button class="btn secondary sm" data-action="toggle-course-status" data-id="${esc(c.id)}" data-cur="${esc(c.status)}">${c.status === "published" ? "مخفی کن" : "انتشار"}</button>
                      <button class="btn danger sm" data-action="delete-course" data-id="${esc(c.id)}">حذف</button>
                    </div>
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function createAdminCourse() {
    const msg = $("courseCreateMsg");
    msg.innerHTML = "";
    try {
      const isPaid = $("cType").value === "paid";
      await apiFetch("/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: $("cTitle").value.trim(),
          topic: $("cTopic").value.trim() || "ریاضی کنکور",
          is_paid: isPaid,
          price_toman: isPaid ? Number($("cPrice").value || 0) : 0,
          discount_price_toman: isPaid ? Number($("cDiscount").value || 0) : 0,
          valid_days: Number($("cDays").value || 180),
          max_devices: Number($("cDevices").value || 2),
          access_scope: $("cScope").value.trim() || "*",
          cover_theme: $("cTheme").value,
          description: $("cDesc").value.trim(),
          syllabus: $("cSyllabus").value.trim(),
          status: "published",
        }),
      });
      msg.innerHTML = '<div class="msg ok">دوره با موفقیت ساخته شد و در صفحه اصلی منتشر گردید!</div>';
      $("cTitle").value = "";
      $("cDesc").value = "";
      $("cSyllabus").value = "";
      loadAdminCourses();
      apiFetch("/api/courses").then((d) => renderCoursesStorefront(d.courses || [])).catch(() => {});
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function toggleCourseStatus(id, curStatus) {
    const next = curStatus === "published" ? "draft" : "published";
    await apiFetch(`/api/admin/courses/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    loadAdminCourses();
    apiFetch("/api/courses").then((d) => renderCoursesStorefront(d.courses || [])).catch(() => {});
  }

  async function deleteAdminCourse(id) {
    if (!confirm("این دوره از صفحه اصلی حذف شود؟")) return;
    await apiFetch(`/api/admin/courses/${encodeURIComponent(id)}`, { method: "DELETE" });
    loadAdminCourses();
    apiFetch("/api/courses").then((d) => renderCoursesStorefront(d.courses || [])).catch(() => {});
  }

  async function grantCourseManual() {
    const msg = $("grantCourseMsg");
    msg.innerHTML = "";
    try {
      const res = await apiFetch("/api/admin/students/grant-course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: $("grantPhone").value.trim(),
          course_id: $("grantCourseSelect").value,
        }),
      });
      msg.innerHTML = `<div class="msg ok">دوره «${esc(res.course_title)}» برای ${esc(res.student_name)} فعال شد! کد اشتراک: <code>${esc(res.access_code)}</code></div>`;
      $("grantPhone").value = "";
      loadAdminCourses();
      loadAccessCodes();
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function loadAdminOrders() {
    const box = $("adminOrdersTable");
    if (!box) return;
    try {
      const data = await apiFetch("/api/admin/orders");
      const rows = data.orders || [];
      if (!rows.length) {
        box.innerHTML = '<p class="card-sub">هنوز سفارشی ثبت نشده است.</p>';
        return;
      }
      box.innerHTML = `
        <table>
          <thead><tr><th>سفارش</th><th>دانش‌آموز / موبایل</th><th>دوره و مبلغ</th><th>درگاه / فیش</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (o) => `<tr>
                  <td><code>${esc(o.order_code)}</code></td>
                  <td><strong>${esc(o.student_name)}</strong><div class="card-sub tnum">${toFaDigits(o.student_phone)}</div></td>
                  <td>${esc(o.course_title || "")}<div class="card-sub tnum">${formatToman(o.payable_amount_toman || o.amount_toman)}</div></td>
                  <td>
                    <span class="badge neutral">${esc(o.gateway)}</span>
                    ${o.receipt_note ? `<div class="card-sub">${esc(o.receipt_note)}</div>` : ""}
                    ${o.receipt_url ? `<div><a href="${esc(safeHref(o.receipt_url))}" target="_blank" rel="noopener noreferrer">مشاهده تصویر فیش</a></div>` : ""}
                  </td>
                  <td>
                    <span class="badge ${o.status === "paid" ? "ok" : o.status === "provisional" || o.status === "pending_review" ? "warn" : "bad"}">${esc(o.status)}</span>
                    ${Number(o.risk_score || 0) > 0 ? `<div class="card-sub">ریسک: <strong>${toFaDigits(Number(o.risk_score))}/۱۰۰</strong></div>` : ""}
                    ${o.issued_code_plain ? `<div><code>${esc(o.issued_code_plain)}</code></div>` : ""}
                  </td>
                  <td>
                    ${
                      o.status !== "paid" && o.status !== "revoked_fraud"
                        ? `<div class="btn-group">
                             <button class="btn sm" data-action="approve-order" data-id="${esc(o.id)}">${o.status === "provisional" ? "تایید نهایی" : "تایید و صدور کد"}</button>
                             <button class="btn secondary sm" data-action="reject-order" data-id="${esc(o.id)}">رد</button>
                             <button class="btn danger sm" data-action="ban-order" data-id="${esc(o.id)}">ابطال+بن</button>
                           </div>`
                        : o.status === "paid"
                        ? `<small class="st-ok">تکمیل شده</small>`
                        : `<small class="st-bad">ابطال امنیتی</small>`
                    }
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function handleOrderAction(id, action) {
    if (action === "approve" && !confirm("پرداخت تایید شود و کد اشتراک خودکار برای دانش‌آموز صادر گردد؟")) return;
    if (action === "reject" && !confirm("این سفارش رد شود؟")) return;
    if (action === "ban" && !confirm("هشدار: کد اشتراک فوراً باطل، دستگاه‌ها پاک و حساب دانش‌آموز مسدود (Suspended) شود؟")) return;
    try {
      const res = await apiFetch(`/api/admin/orders/${encodeURIComponent(id)}/${action}`, { method: "POST" });
      if (action === "approve") {
        alert(`تایید شد! کد اشتراک صادرشده: ${res.issued_code_plain}`);
      }
      loadAdminOrders();
      loadAdminCourses();
      loadAccessCodes();
      if (action === "ban") loadAdminBlacklist();
    } catch (e) {
      alert(e.message);
    }
  }

  async function loadAdminStudents() {
    const box = $("adminStudentsTable");
    if (!box) return;
    try {
      const data = await apiFetch("/api/admin/students");
      const rows = data.students || [];
      box.innerHTML = rows.length
        ? `<table><thead><tr><th>نام و نام خانوادگی</th><th>موبایل</th><th>پایه</th><th>دوره‌های فعال</th><th>تاریخ عضویت</th></tr></thead><tbody>
            ${rows
              .map(
                (u) => `<tr>
                  <td><strong>${esc(u.full_name)}</strong></td>
                  <td class="tnum"><code>${esc(u.phone)}</code></td>
                  <td>${esc(u.grade)}</td>
                  <td class="tnum">${toFaDigits(u.courses_count)} دوره</td>
                  <td>${esc(new Date(u.created_at).toLocaleDateString("fa-IR"))}</td>
                </tr>`
              )
              .join("")}</tbody></table>`
        : '<p class="card-sub">هنوز دانش‌آموزی ثبت‌نام نکرده است.</p>';
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  async function loadAdminPaymentSettings() {
    try {
      const data = await apiFetch("/api/admin/payment-settings");
      const s = data.settings || {};
      const sec = data.secrets_status || {};
      $("psZpEnabled").checked = Boolean(s.zarinpal_enabled);
      $("psZpSandbox").checked = Boolean(s.zarinpal_sandbox);
      $("psZbEnabled").checked = Boolean(s.zibal_enabled);
      $("psZbSandbox").checked = Boolean(s.zibal_sandbox);
      $("psPpEnabled").checked = Boolean(s.payping_enabled);
      $("psCardEnabled").checked = Boolean(s.card_to_card_enabled);
      $("psCardNumber").value = s.card_number || "";
      $("psCardHolder").value = s.card_holder || "";
      $("psCardBank").value = s.card_bank || "";
      $("psCardInst").value = s.card_instructions || "";
      if ($("psTgApprovalEnabled")) $("psTgApprovalEnabled").checked = s.tg_approval_enabled !== false;
      if ($("psTgStrictIp")) $("psTgStrictIp").checked = Boolean(s.tg_strict_ip_filter);
      if ($("psTgAdminChatId")) $("psTgAdminChatId").value = s.tg_admin_chat_id || "";
      const linkBtn = $("tgPairLinkBtn");
      if (linkBtn) {
        if (sec.tg_pair_deep_link) {
          linkBtn.href = sec.tg_pair_deep_link;
          linkBtn.classList.remove("hidden");
        } else {
          linkBtn.classList.add("hidden");
        }
      }
      const tgBadges = $("tgApprovalBadges");
      if (tgBadges) {
        const ids = sec.tg_admin_chat_ids || [];
        tgBadges.innerHTML = `
          <span class="badge ${sec.tg_bot_configured ? "ok" : "bad"}">ربات تلگرام: ${sec.tg_bot_configured ? (sec.tg_bot_username ? "@" + esc(sec.tg_bot_username) : "متصل") : "تنظیم نشده"}</span>
          <span class="badge ${sec.tg_webhook_ready ? "ok" : "warn"}">وبهوک ربات: ${sec.tg_webhook_ready ? "ثبت‌شده (256-bit)" : "نیازمند کلیک روی دکمه ۱"}</span>
          <span class="badge ${ids.length ? "ok" : "warn"}">تلگرام مدرس: ${ids.length ? "متصل (" + esc(ids[0]) + ")" : "هنوز Start نخورده"}</span>`;
      }
      if ($("psAfMode")) $("psAfMode").value = s.af_c2c_mode === "strict" ? "strict" : "provisional";
      if ($("psAfProvHours")) $("psAfProvHours").value = Number(s.af_provisional_hours || 24);
      if ($("psAfMaxToman")) $("psAfMaxToman").value = Number(s.af_provisional_max_toman ?? 1500000);
      if ($("psAfMaxRisk")) $("psAfMaxRisk").value = Number(s.af_max_risk_score ?? 25);
      if ($("psAfRequireImg")) $("psAfRequireImg").checked = s.af_require_receipt_image !== false;
      if ($("psAfUniqueAmt")) $("psAfUniqueAmt").checked = s.af_unique_amount_enabled !== false;

      $("paySettingsStatus").innerHTML = `
        <div class="btn-group">
          <span class="badge ${sec.zarinpal_merchant_set ? "ok" : "neutral"}">کلید زرین‌پال: ${sec.zarinpal_merchant_set ? "متصل" : "تنظیم نشده"}</span>
          <span class="badge ${sec.zibal_merchant_set ? "ok" : "neutral"}">کلید زیبال: ${sec.zibal_merchant_set ? "متصل" : "تنظیم نشده"}</span>
          <span class="badge ${sec.payping_token_set ? "ok" : "neutral"}">توکن پی‌پینگ: ${sec.payping_token_set ? "متصل" : "تنظیم نشده"}</span>
          <span class="badge ${sec.proxy_set ? "ok" : "neutral"}">پراکسی IP ایران: ${sec.proxy_set ? "فعال" : "خاموش"}</span>
        </div>`;
    } catch {}
  }

  async function saveAdminPaymentSettings() {
    const msg = $("paySettingsMsg");
    msg.innerHTML = "";
    try {
      const res = await apiFetch("/api/admin/payment-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zarinpal_enabled: $("psZpEnabled").checked,
          zarinpal_sandbox: $("psZpSandbox").checked,
          zibal_enabled: $("psZbEnabled").checked,
          zibal_sandbox: $("psZbSandbox").checked,
          payping_enabled: $("psPpEnabled").checked,
          tg_approval_enabled: $("psTgApprovalEnabled") ? $("psTgApprovalEnabled").checked : true,
          tg_strict_ip_filter: $("psTgStrictIp") ? $("psTgStrictIp").checked : false,
          tg_admin_chat_id: $("psTgAdminChatId") ? $("psTgAdminChatId").value.trim() : "",
          af_c2c_mode: $("psAfMode") ? $("psAfMode").value : "provisional",
          af_provisional_hours: $("psAfProvHours") ? Number($("psAfProvHours").value || 24) : 24,
          af_provisional_max_toman: $("psAfMaxToman") ? Number($("psAfMaxToman").value || 0) : 1500000,
          af_max_risk_score: $("psAfMaxRisk") ? Number($("psAfMaxRisk").value || 25) : 25,
          af_require_receipt_image: $("psAfRequireImg") ? $("psAfRequireImg").checked : true,
          af_unique_amount_enabled: $("psAfUniqueAmt") ? $("psAfUniqueAmt").checked : true,
          card_to_card_enabled: $("psCardEnabled").checked,
          card_number: $("psCardNumber").value.trim(),
          card_holder: $("psCardHolder").value.trim(),
          card_bank: $("psCardBank").value.trim(),
          card_instructions: $("psCardInst").value.trim(),
        }),
      });
      msg.innerHTML = `<div class="msg ok">تنظیمات درگاه ذخیره شد! درگاه‌های فعال فعلی: ${(res.active_gateways || []).map((g) => g.label).join("، ") || "هیچکدام"}</div>`;
      loadAdminPaymentSettings();
      apiFetch("/api/courses").then((d) => {
        if (d.payment_config) paymentConfig = d.payment_config;
      }).catch(() => {});
    } catch (e) {
      msg.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  // ---- GLOBAL EVENT DELEGATION (STRICT CSP: ZERO INLINE JS) ----
  document.addEventListener("click", (e) => {
    const adminSecBtn = e.target.closest("[data-admin-sec]");
    if (adminSecBtn) return showAdminSection(adminSecBtn.dataset.adminSec);

    const userSecBtn = e.target.closest("[data-user-sec]");
    if (userSecBtn) return showUserSection(userSecBtn.dataset.userSec);

    const btn = e.target.closest("[data-action], [data-tab]");
    if (!btn) return;
    if (btn.dataset.tab) return showTab(btn.dataset.tab);

    switch (btn.dataset.action) {
      case "toggle-theme": return toggleTheme();
      case "filter-exam-topic":
        examTopicFilter = btn.dataset.topic || "all";
        return renderExamsList(examsCache);
      case "filter-lesson-topic":
        lessonTopicFilter = btn.dataset.topic || "all";
        return renderLessonsAndVaultFiltered();
      case "filter-review": return filterKarnamehReview(btn.dataset.status || "all");
      case "start-exam": return startExam(btn.dataset.id);
      case "pick-opt": return pickOpt(btn.dataset.qid, Number(btn.dataset.oi));
      case "jump-q": return jumpToQuestion(btn.dataset.qid);
      case "exit-exam": return exitExam();
      case "submit-exam": return submitCurrentExam(false);
      case "print-karnameh": return window.print();
      case "flush-queue": return flushPendingQueue();
      case "logout": return ownerLogout(false);
      case "logout-all": return ownerLogout(true);
      case "backup": return downloadBackup();
      case "refresh-storage": return loadStorageStatus();
      case "refresh-subs": return loadSubmissions();
      case "refresh-security": return loadSecurityPanel();
      case "upload-file": return uploadCloudFile();
      case "cancel-upload": return cancelActiveUpload();
      case "publish-lesson": return publishLesson();
      case "publish-exam": return publishExam();
      case "delete-exam": return deleteExamById(btn.dataset.id);
      case "delete-lesson": return deleteLessonById(btn.dataset.id);
      case "play-vault": return playVaultVideo(btn.dataset.id);
      case "close-vault-player": return closeVaultPlayer();
      case "student-logout": return handleStudentLogout();
      case "refresh-vault-quota": loadVaultQuota(); return loadAdminVaultVideos();
      case "purge-vault-video": return purgeVaultVideo(btn.dataset.id);
      case "create-access-code": return createAccessCode();
      case "refresh-access-codes": return loadAccessCodes();
      case "revoke-code": return revokeAccessCode(btn.dataset.id);
      case "reset-code-devices": return resetCodeDevices(btn.dataset.id);
      case "filter-course-price":
        coursePriceFilter = btn.dataset.price || "all";
        document.querySelectorAll("#coursePriceFilterPills .pill").forEach((p) => {
          p.classList.toggle("active", p.dataset.price === coursePriceFilter);
        });
        return renderCoursesStorefront(coursesCache);
      case "open-checkout": return openCheckoutModal(btn.dataset.id);
      case "close-checkout": return closeCheckoutModal();
      case "checkout-need-login":
        pendingCheckoutCourseId = activeCheckoutCourse ? activeCheckoutCourse.id : null;
        closeCheckoutModal();
        showTab("account");
        switchAuthMode("register");
        return;
      case "pick-gateway":
        selectedGatewayId = btn.dataset.gw || "";
        return renderCheckoutBody();
      case "confirm-free-enroll": return confirmFreeEnroll();
      case "confirm-paid-checkout": return confirmPaidCheckout();
      case "go-my-courses":
        closeCheckoutModal();
        showTab("account");
        return showUserSection("courses");
      case "switch-auth-mode": return switchAuthMode(btn.dataset.mode || "login");
      case "user-refresh": return refreshUserAccount();
      case "user-logout": return doUserLogout();
      case "copy-text": return copyText(btn.dataset.copy || "", btn);
      case "activate-and-watch":
        return unlockCodeAutomatically(btn.dataset.code || "").then((ok) => {
          if (ok) {
            closeCheckoutModal();
            showTab("lessons");
          }
        });
      case "dismiss-payment-result":
        if ($("paymentResultCard")) $("paymentResultCard").classList.add("hidden");
        return;
      case "create-course": return createAdminCourse();
      case "refresh-admin-courses": return loadAdminCourses();
      case "toggle-course-status": return toggleCourseStatus(btn.dataset.id, btn.dataset.cur);
      case "delete-course": return deleteAdminCourse(btn.dataset.id);
      case "grant-course": return grantCourseManual();
      case "refresh-admin-orders": return loadAdminOrders();
      case "approve-order": return handleOrderAction(btn.dataset.id, "approve");
      case "reject-order": return handleOrderAction(btn.dataset.id, "reject");
      case "ban-order": return handleOrderAction(btn.dataset.id, "ban");
      case "refresh-admin-students": return loadAdminStudents();
      case "save-payment-settings": return saveAdminPaymentSettings();
      case "check-smart-order-now": return pollSmartOrderStatus(true);
      case "setup-tg-webhook": return setupAdminTelegramWebhook();
      case "test-tg-button": return sendAdminTelegramTestButton();
      case "refresh-blacklist": return loadAdminBlacklist();
      case "unban-blacklist": return removeBlacklistItem(btn.dataset.id);
      case "refresh-admin-chats": return loadAdminChatSessions();
      case "open-admin-chat": return openAdminChatSession(btn.dataset.id);
      case "toggle-admin-chat-status": return toggleAdminChatStatus(btn.dataset.id, btn.dataset.next);
      case "admin-chat-canned": {
        const inp = $("adminChatReplyInput");
        if (inp && !inp.disabled) {
          inp.value = btn.dataset.text || "";
          inp.focus();
        }
        return;
      }
      case "save-chat-settings": return saveAdminChatSettings();
      case "copy-input": {
        const target = $(btn.dataset.target || "");
        if (target) copyText(target.value, btn);
        return;
      }
    }
  });

  function updateOfflineIndicator() {
    const b = $("cloudBadge");
    if (!b) return;
    if (navigator.onLine) b.classList.add("hidden");
    else {
      b.textContent = "حالت آفلاین";
      b.classList.remove("hidden");
    }
  }

  window.addEventListener("online", () => {
    updateOfflineIndicator();
    refreshUserAccount();
    handlePaymentResultHash();
    flushPendingQueue();
  });
  window.addEventListener("offline", updateOfflineIndicator);

  // Hidden owner shortcut: Ctrl+Shift+A
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
      e.preventDefault();
      showTab("admin");
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    // Apply saved theme immediately (defaults to clean academic light mode)
    let savedTheme = "light";
    try { savedTheme = localStorage.getItem(THEME_KEY) || "light"; } catch {}
    applyTheme(savedTheme);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    $("adminLoginForm").addEventListener("submit", doOwnerLogin);
    $("studentUnlockForm").addEventListener("submit", handleStudentUnlock);
    $("userLoginForm").addEventListener("submit", doUserLogin);
    $("userRegisterForm").addEventListener("submit", doUserRegister);
    $("userProfileForm").addEventListener("submit", doUserProfileUpdate);
    if ($("adminChatReplyForm")) $("adminChatReplyForm").addEventListener("submit", sendAdminChatReply);

    // Shared bridge for public/chat.js (0ms live access to courses, exams, user & modals)
    window.MATHLAB_BRIDGE = {
      getCourses: () => coursesCache,
      getExams: () => examsCache,
      getUser: () => currentUser,
      getUserOrders: () => userOrders,
      getChatConfig: () => chatConfigCache,
      showTab: (t) => showTab(t),
      openCheckout: (cid) => openCheckoutModal(cid),
      startExam: (eid) => startExam(eid),
    };
    if ($("courseSearchInput")) {
      $("courseSearchInput").addEventListener("input", (e) => {
        courseSearchQuery = e.target.value || "";
        renderCoursesStorefront(coursesCache);
      });
    }
    $("studentName").addEventListener("input", saveDraft);
    $("eQuestions").addEventListener("input", previewExamJson);

    if ($("examSearchInput")) {
      $("examSearchInput").addEventListener("input", (e) => {
        examSearchQuery = e.target.value || "";
        renderExamsList(examsCache);
      });
    }
    if ($("lessonSearchInput")) {
      $("lessonSearchInput").addEventListener("input", (e) => {
        lessonSearchQuery = e.target.value || "";
        renderLessonsAndVaultFiltered();
      });
    }

    // Hidden mobile/desktop owner shortcut: 5 rapid taps on brand logo
    let logoTaps = 0;
    let logoTimer = null;
    document.querySelectorAll("[data-brand-trigger]").forEach((brandEl) => {
      brandEl.addEventListener("click", () => {
        logoTaps++;
        clearTimeout(logoTimer);
        if (logoTaps >= 5) {
          logoTaps = 0;
          showTab("admin");
        } else {
          logoTimer = setTimeout(() => { logoTaps = 0; }, 1500);
        }
      });
    });

    updateOfflineIndicator();
    setPendingQueue(getPendingQueue());
    if (window.location.hash === "#admin") showTab("admin");

    // 1) 0ms INSTANT HYDRATE from localStorage
    try {
      const cached = JSON.parse(localStorage.getItem(BOOT_CACHE_KEY) || "null");
      if (cached) {
        if (cached.payment_config) paymentConfig = cached.payment_config;
        if (cached.chat_config) chatConfigCache = cached.chat_config;
        renderCoursesStorefront(cached.courses || []);
        renderExamsList(cached.exams);
        vaultVideosCache = cached.vault_videos || [];
        lessonsCache = cached.lessons || [];
        renderLessonsAndVaultFiltered();
      }
    } catch {}

    // 2) Load Vazirmatn Variable Font asynchronously (single compact WOFF2, never blocks FCP!)
    loadStylesheetAsync(
      "https://cdn.jsdelivr.net/npm/@fontsource-variable/vazirmatn@5.3.0/index.min.css",
      "vazirmatn-var-css"
    );

    // 3) Single parallel Edge-cached /api/bootstrap + silent student session check
    apiFetch("/api/bootstrap")
      .then((boot) => {
        if (boot.payment_config) paymentConfig = boot.payment_config;
        if (boot.chat_config) chatConfigCache = boot.chat_config;
        window.dispatchEvent(new CustomEvent('mathlab:bootstrap-ready'));
        try {
          const sp = new URLSearchParams(window.location.search);
          const deepCourse = sp.get("course");
          const deepExam = sp.get("exam");
          if (deepCourse) {
            showTab("home");
            openCheckoutModal(deepCourse);
            history.replaceState(null, "", "/");
          } else if (deepExam) {
            showTab("exams");
            startExam(deepExam);
            history.replaceState(null, "", "/");
          }
        } catch {}
        renderCoursesStorefront(boot.courses || []);
        renderExamsList(boot.exams);
        vaultVideosCache = boot.vault_videos || [];
        lessonsCache = boot.lessons || [];
        renderLessonsAndVaultFiltered();

        if (boot.turnstile_enabled && boot.turnstile_site_key) {
          turnstileSiteKey = boot.turnstile_site_key;
          loadTurnstileScript(turnstileSiteKey);
        }
        try {
          localStorage.setItem(
            BOOT_CACHE_KEY,
            JSON.stringify({
              courses: boot.courses || [],
              payment_config: boot.payment_config || { gateways: [], card_to_card: null },
              chat_config: boot.chat_config || null,
              exams: boot.exams || [],
              lessons: boot.lessons || [],
              vault_videos: boot.vault_videos || [],
            })
          );
        } catch {}
      })
      .catch(() => {
        if (!examsCache.length) loadExams();
      });

    apiFetch("/api/student/me")
      .then((st) => {
        if (st && st.unlocked) {
          refreshStudentSession();
          loadVaultVideos();
        }
      })
      .catch(() => {});

    flushPendingQueue();
  });
})();
