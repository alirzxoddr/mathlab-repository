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
  const BOOT_CACHE_KEY = "mathlab_bootstrap_cache_v71";
  const THEME_KEY = "mathlab_theme_v71";
  const DEVICE_ID_KEY = "mathlab_device_fingerprint_v5";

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
    exams: "آزمون‌های آنلاین و کارنامه تحلیلی",
    lessons: "کلاس‌های تدریس و جزوات PDF",
    admin: "میز کار مدیریت مدرس",
  };

  function showTab(name) {
    ["exams", "lessons", "admin"].forEach((t) => {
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
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function showAdminSection(secKey) {
    ["overview", "codes", "content", "reports"].forEach((k) => {
      const el = $("admin-sec-" + k);
      if (el) el.classList.toggle("hidden", k !== secKey);
    });
    document.querySelectorAll("[data-admin-sec]").forEach((b) => {
      b.classList.toggle("active", b.dataset.adminSec === secKey);
    });
  }

  function updateSummaryCounters() {
    const totalLessons = (vaultVideosCache?.length || 0) + (lessonsCache?.length || 0);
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
            <h3 class="exam-card-title">${esc(ex.title)}</h3>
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
    $("studentName").value = restored ? restored.studentName || "" : "";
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

  // ---- GLOBAL EVENT DELEGATION (STRICT CSP: ZERO INLINE JS) ----
  document.addEventListener("click", (e) => {
    const adminSecBtn = e.target.closest("[data-admin-sec]");
    if (adminSecBtn) return showAdminSection(adminSecBtn.dataset.adminSec);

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
