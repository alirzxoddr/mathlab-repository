/**
 * MATHLAB Enterprise Edge v4 — Strict-CSP Frontend Client (Zero inline JS)
 * - XSS-safe HTML escaping for all dynamic strings
 * - HttpOnly Cookie Auth (credentials: 'same-origin') + silent token refresh
 * - D1 Read Replication Bookmark propagation (X-D1-Bookmark)
 * - Zero-Loss Exam Auto-Save + Exponential Backoff & Random Jitter Queue
 * - Optional Cloudflare Turnstile Widget Integration
 */
(() => {
  "use strict";

  const API = window.location.origin;
  const DRAFT_KEY = "mathlab_active_exam_draft_v4";
  const QUEUE_KEY = "mathlab_pending_submissions_v4";
  const BOOT_CACHE_KEY = "mathlab_bootstrap_cache_v51";
  let katexReadyPromise = null;
  let hlsReadyPromise = null;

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

  function renderExamsList(list) {
    const box = $("examsGrid");
    examsCache = list || [];
    if (!examsCache.length) {
      box.innerHTML = '<div class="card">هنوز آزمونی منتشر نشده است.</div>';
      return;
    }
    box.innerHTML = examsCache
      .map(
        (ex) => `
        <div class="card">
          <span class="badge">${Number(ex.duration_minutes)} دقیقه • ${ex.questions.length} سوال</span>
          <h3 class="mt-12">${esc(ex.title)}</h3>
          <p class="card-sub">${esc(ex.subtitle)}</p>
          <button class="btn full" data-action="start-exam" data-id="${esc(ex.id)}">شروع آزمون</button>
        </div>`
      )
      .join("");
  }

  function renderLessonsList(lessons) {
    const box = $("lessonsGrid");
    const items = lessons || [];
    if (!items.length) {
      box.innerHTML = '<div class="card">هنوز تدریسی منتشر نشده است.</div>';
      return;
    }
    box.innerHTML = items
      .map(
        (l) => `
        <div class="card">
          <span class="badge">#${esc(l.topic)}</span>
          <h3 class="mt-12">${esc(l.title)}</h3>
          <p class="card-sub">${esc(l.description)}</p>
          ${renderVideoEmbed(l.video_url)}
          <div class="btn-group">
            <a class="btn" href="${esc(safeHref(l.video_url))}" target="_blank" rel="noopener noreferrer">▶️ باز کردن ویدیو</a>
            ${
              l.pdf_url
                ? `<a class="btn secondary" href="${esc(safeHref(l.pdf_url))}" target="_blank" rel="noopener noreferrer">📄 دانلود جزوه PDF</a>`
                : ""
            }
          </div>
        </div>`
      )
      .join("");
  }

  function renderVaultVideosList(vids) {
    const box = $("vaultVideosGrid");
    if (!box) return;
    const list = vids || [];
    if (!list.length) {
      box.innerHTML = '<div class="card">هنوز ویدیوی قفل‌داری در گاوصندوق منتشر نشده است.</div>';
      return;
    }
    box.innerHTML = list
      .map((v) => {
        const mins = v.duration_seconds ? `${Math.max(1, Math.round(v.duration_seconds / 60))} دقیقه` : "";
        return `
          <div class="card">
            <div class="card-row">
              <span class="badge">#${esc(v.topic)}</span>
              <span class="badge ${v.is_locked ? (v.can_play ? "ok" : "warn") : "ok"}">
                ${v.is_locked ? (v.can_play ? "🔓 قفل باز (AES-128)" : "🔒 قفل‌دار") : "رایگان (AES-128)"}
              </span>
            </div>
            <h3 class="mt-12">${esc(v.title)}</h3>
            <p class="card-sub">${esc(v.description || "")} ${mins ? `• ${mins}` : ""} • ${Number(v.size_mb)} MB</p>
            <button class="btn full ${v.can_play ? "" : "secondary"}" data-action="play-vault" data-id="${esc(v.id)}">
              ${v.can_play ? "▶️ پخش امن رمزگشایی‌شده" : "🔐 نیاز به کد اشتراک"}
            </button>
          </div>`;
      })
      .join("");
  }


  let d1Bookmark = "";
  let turnstileSiteKey = null;
  let turnstileWidgetId = null;
  let examsCache = [];
  let currentExam = null;
  let currentAnswers = {};
  let currentSessionKey = null;
  let timerInterval = null;
  let startedAt = 0;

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
      theme: "dark",
    });
  }

  function getTurnstileToken() {
    if (!turnstileSiteKey || !window.turnstile || turnstileWidgetId === null) return "";
    return window.turnstile.getResponse(turnstileWidgetId) || "";
  }

  function showTab(name) {
    ["exams", "lessons", "admin"].forEach((t) => $("tab-" + t).classList.add("hidden"));
    $("tab-" + name).classList.remove("hidden");
    document.querySelectorAll("nav.tabs button").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === name);
    });
    if (name === "admin") {
      checkAdminSession();
      previewExamJson();
    }
  }

  // ---- ANTI-SPIKE SUBMISSION QUEUE ----
  function getPendingQueue() {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function setPendingQueue(items) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    const badge = $("pendingQueueBadge");
    const banner = $("queueBanner");
    if (items.length > 0) {
      badge.textContent = `${items.length} کارنامه در صف ارسال`;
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

  // ---- EXAMS ----
  async function loadExams() {
    const box = $("examsGrid");
    try {
      const data = await apiFetch("/api/exams");
      examsCache = data.exams || [];
      if (!examsCache.length) {
        box.innerHTML =
          '<div class="card">هنوز آزمونی منتشر نشده است. از پنل کنترل مدرس اولین آزمون را بسازید.</div>';
        return;
      }
      box.innerHTML = examsCache
        .map(
          (ex) => `
          <div class="card">
            <span class="badge">${Number(ex.duration_minutes)} دقیقه • ${ex.questions.length} سوال</span>
            <h3 class="mt-12">${esc(ex.title)}</h3>
            <p class="card-sub">${esc(ex.subtitle)}</p>
            <button class="btn full" data-action="start-exam" data-id="${esc(ex.id)}">شروع آزمون</button>
          </div>`
        )
        .join("");
    } catch (e) {
      box.innerHTML = `<div class="card msg err">${esc(e.message)}</div>`;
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
    $("runSub").textContent = currentExam.subtitle || "";

    const qc = $("questionsContainer");
    qc.innerHTML = currentExam.questions
      .map(
        (q, idx) => `
        <div class="card">
          <div class="card-row">
            <strong>سوال ${idx + 1}</strong>
            <span class="badge">${esc(q.topic || "ریاضی")}</span>
          </div>
          <p>${esc(q.text)}</p>
          ${q.image_url ? `<img class="q-img" src="${esc(safeHref(q.image_url))}" alt="تصویر سوال" />` : ""}
          ${q.options
            .map(
              (opt, oi) => `
              <button class="opt ${currentAnswers[q.id] === oi ? "selected" : ""}"
                data-action="pick-opt" data-qid="${esc(q.id)}" data-oi="${oi}"
                id="opt-${esc(q.id)}-${oi}">${oi + 1}) ${esc(opt)}</button>`
            )
            .join("")}
        </div>`
      )
      .join("");
    renderMath(qc);

    const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
    let secLeft = Math.max(0, currentExam.duration_minutes * 60 - elapsedSec);
    clearInterval(timerInterval);
    const tick = () => {
      const m = String(Math.floor(secLeft / 60)).padStart(2, "0");
      const s = String(secLeft % 60).padStart(2, "0");
      $("timerBox").textContent = `${m}:${s}`;
      if (secLeft <= 0) {
        clearInterval(timerInterval);
        submitCurrentExam(true);
      }
      secLeft--;
    };
    tick();
    timerInterval = setInterval(tick, 1000);
    saveDraft();
  }

  function pickOpt(qid, oi) {
    if (currentAnswers[qid] === oi) delete currentAnswers[qid];
    else currentAnswers[qid] = oi;
    for (let i = 0; i < 4; i++) {
      const el = $(`opt-${qid}-${i}`);
      if (el) el.classList.toggle("selected", currentAnswers[qid] === i);
    }
    saveDraft();
  }

  function exitExam() {
    clearInterval(timerInterval);
    $("examRunnerView").classList.add("hidden");
    $("karnamehView").classList.add("hidden");
    $("examListView").classList.remove("hidden");
  }

  async function submitCurrentExam(autoTimeout = false) {
    let name = $("studentName").value.trim();
    if (name.length < 2) {
      if (autoTimeout) name = "دانش‌آموز (اتمام وقت)";
      else {
        alert("لطفاً نام و نام خانوادگی خود را وارد کنید.");
        return;
      }
    }

    clearInterval(timerInterval);
    const btn = $("submitExamBtn");
    const statusBox = $("submitStatusMsg");
    btn.disabled = true;
    statusBox.innerHTML = '<div class="msg ok">در حال ثبت ایمن پاسخنامه و محاسبه تراز و رتبه...</div>';

    const payload = {
      student_name: name,
      answers: currentAnswers,
      elapsed_seconds: Math.floor((Date.now() - startedAt) / 1000),
      idempotency_key: `${currentExam.id}:${currentSessionKey}`,
    };

    try {
      const res = await sendWithBackoffJitter(currentExam.id, payload, 5, (attempt, max, ms) => {
        statusBox.innerHTML = `<div class="msg warn">ترافیک لحظه‌ای بالاست؛ تلاش مجدد هوشمند (${attempt}/${max}) تا ${(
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
      statusBox.innerHTML = `<div class="msg warn">پاسخنامه شما در صف امن دستگاه ذخیره شد و به‌محض پایداری اینترنت ارسال می‌شود. (${esc(
        e.message
      )})</div>`;
    } finally {
      btn.disabled = false;
    }
  }

  function renderKarnameh(res) {
    $("examRunnerView").classList.add("hidden");
    $("examListView").classList.add("hidden");
    const kv = $("karnamehView");
    kv.classList.remove("hidden");
    const s = res.summary;

    const topicsHtml = Object.entries(res.topic_breakdown || {})
      .map(
        ([t, v]) => `
        <div class="mt-12">
          <div class="card-row">
            <strong>${esc(t)}</strong>
            <span>${Number(v.percentage)}% (${v.correct}✓ / ${v.wrong}✗ / ${v.blank}⚪)</span>
          </div>
          <div class="bar-bg"><div class="bar-fill" style="width:${Math.max(
            0,
            Math.min(100, Number(v.percentage))
          )}%"></div></div>
        </div>`
      )
      .join("");

    kv.innerHTML = `
      <div class="card">
        <h2 class="card-title">🎓 کارنامه هوشمند — ${esc(res.student_name)}</h2>
        <p class="card-sub">${esc(res.exam_title)}</p>
        <div class="grid">
          <div class="stat-box"><div class="num">${Number(s.percentage)}%</div><div>درصد کنکوری</div></div>
          <div class="stat-box"><div class="num">${Number(s.estimated_taraz)}</div><div>تراز تخمینی</div></div>
          <div class="stat-box"><div class="num">${Number(s.rank)} از ${Number(s.participants)}</div><div>رتبه زنده</div></div>
          <div class="stat-box"><div class="num">${s.correct}✓ / ${s.wrong}✗ / ${s.blank}⚪</div><div>صحیح / غلط / نزده</div></div>
        </div>
        ${topicsHtml}
        <div class="btn-group mt-12 no-print">
          <button class="btn" data-action="print-karnameh">🖨️ چاپ / ذخیره PDF کارنامه</button>
          <button class="btn secondary" data-action="exit-exam">بازگشت به آزمون‌ها</button>
        </div>
      </div>
      <div class="card">
        <h3 class="card-title">پاسخنامه تشریحی</h3>
        ${(res.review || [])
          .map((r, i) => {
            const cls = r.status === "correct" ? "st-ok" : r.status === "wrong" ? "st-bad" : "st-warn";
            const lbl = r.status === "correct" ? "صحیح" : r.status === "wrong" ? "غلط" : "نزده";
            return `
            <div class="review-item">
              <strong>سوال ${i + 1} (${esc(r.topic)})</strong> —
              وضعیت: <span class="${cls}">${lbl}</span> | گزینه صحیح: ${Number(r.correct_index) + 1}
              <div class="card-sub">${esc(r.explanation || "")}</div>
            </div>`;
          })
          .join("")}
      </div>`;
    renderMath(kv);
  }

  // ---- LESSONS (Range-Streaming Video Player + Zero-Bandwidth Aparat/Arvan Embed) ----
  function renderVideoEmbed(rawUrl) {
    const url = safeHref(rawUrl);
    if (url === "#") return "";
    // Aparat embed (zero S3 bandwidth!)
    const aparatMatch = url.match(/aparat\.com\/v\/([a-zA-Z0-9_-]+)/i);
    if (aparatMatch) {
      const vid = encodeURIComponent(aparatMatch[1]);
      return `<div class="video-wrap"><iframe class="video-iframe" src="https://www.aparat.com/video/video/embed/videohash/${vid}/vt/frame" allowfullscreen loading="lazy"></iframe></div>`;
    }
    // ArvanCloud player embed
    if (/player\.arvancloud\.ir/i.test(url)) {
      return `<div class="video-wrap"><iframe class="video-iframe" src="${esc(url)}" allowfullscreen loading="lazy"></iframe></div>`;
    }
    // Direct MP4/WebM/M4V from B2/R2/Arvan S3 -> preload="metadata" downloads 0 MB until Play & uses HTTP 206 Range streaming!
    if (/\.(mp4|webm|m4v)(\?|$)/i.test(url)) {
      return `<div class="video-wrap"><video class="video-player" controls preload="metadata" playsinline src="${esc(url)}"></video></div>`;
    }
    return "";
  }

  async function loadLessons() {
    const box = $("lessonsGrid");
    try {
      const data = await apiFetch("/api/lessons");
      const lessons = data.lessons || [];
      if (!lessons.length) {
        box.innerHTML = '<div class="card">هنوز تدریسی منتشر نشده است.</div>';
        return;
      }
      box.innerHTML = lessons
        .map(
          (l) => `
          <div class="card">
            <span class="badge">#${esc(l.topic)}</span>
            <h3 class="mt-12">${esc(l.title)}</h3>
            <p class="card-sub">${esc(l.description)}</p>
            ${renderVideoEmbed(l.video_url)}
            <div class="btn-group">
              <a class="btn" href="${esc(safeHref(l.video_url))}" target="_blank" rel="noopener noreferrer">▶️ باز کردن ویدیو</a>
              ${
                l.pdf_url
                  ? `<a class="btn secondary" href="${esc(safeHref(l.pdf_url))}" target="_blank" rel="noopener noreferrer">📄 دانلود جزوه PDF</a>`
                  : ""
              }
            </div>
          </div>`
        )
        .join("");
    } catch (e) {
      box.innerHTML = `<div class="card msg err">${esc(e.message)}</div>`;
    }
  }

  // ---- OWNER CONTROL PANEL ----
  async function checkAdminSession() {
    try {
      const me = await apiFetch("/api/auth/me");
      $("adminLoginCard").classList.add("hidden");
      $("adminDashboard").classList.remove("hidden");
      $("ownerLabel").textContent = `مالک تاییدشده: ${me.owner.sub} | نشست: ${String(me.owner.sid).slice(0, 8)}...`;
      $("defaultPassAlert").classList.toggle("hidden", !me.default_password_warning);
      loadStorageStatus();
      loadSubmissions();
      loadSecurityPanel();
      loadVaultQuota();
      loadAccessCodes();
      loadAdminVaultVideos();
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
                <td>${esc(s.id.slice(0, 8))}</td>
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
        <p>دیتابیس Edge: <strong>Cloudflare D1 (${esc(st.d1_quota_note)})</strong><br/>
        مجموع فضای فایل S3 متصل: <strong>${Number(st.total_pool_quota_gb)} گیگابایت</strong> | مصرف ثبت‌شده: <strong>${Number(
          st.total_used_mb
        )} مگابایت</strong></p>
        <div class="grid">
          ${
            st.nodes.length
              ? st.nodes
                  .map(
                    (n) => `
                <div class="stat-box right">
                  <strong>${esc(n.provider)}</strong>
                  <div class="card-sub">باکت: ${esc(n.bucket)} | ظرفیت: ${Number(n.quota_gb)} GB</div>
                  <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(
                    100,
                    Number(n.usage_percent)
                  )}%"></div></div>
                  <small>${Number(n.used_mb)} MB (${Number(n.file_count)} فایل)</small>
                </div>`
                  )
                  .join("")
              : '<div class="msg warn">هنوز باکت S3 (Backblaze B2 / ابرآروان / R2) متصل نشده است.</div>'
          }
        </div>`;
      const sel = $("cloudTargetNode");
      if (sel) {
        const cur = sel.value;
        sel.innerHTML =
          '<option value="">انتخاب هوشمند (باکت دارای فضای خالی بیشتر)</option>' +
          (st.nodes || [])
            .map(
              (n) =>
                `<option value="${esc(n.name)}">${esc(n.provider)} — ${esc(n.bucket)} (${Number(
                  n.free_gb ?? n.quota_gb
                )} GB خالی)</option>`
            )
            .join("");
        if (cur) sel.value = cur;
      }
    } catch (e) {
      box.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }

  let activeMultipart = null;

  async function cancelActiveUpload() {
    if (!activeMultipart) return;
    activeMultipart.cancelled = true;
    const snap = { ...activeMultipart };
    $("uploadMsg").innerHTML = '<div class="msg warn">در حال لغو آپلود و پاک‌سازی تکه‌های ناقص روی فضای ابری...</div>';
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
      if (activeMultipart?.cancelled) throw new Error("آپلود توسط شما لغو شد.");
      attempt++;
      try {
        const res = await fetch(url, { method: "PUT", body: blob });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const etag = res.headers.get("ETag") || res.headers.get("etag");
        if (!etag) {
          throw new Error(
            'مرورگر نتوانست هدر ETag را بخواند؛ در تنظیمات CORS باکت باید ExposeHeaders: ["ETag"] اضافه شود.'
          );
        }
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
    const tipBanner =
      f.size > 120 * 1024 * 1024
        ? `<div class="msg warn">💡 فایل شما ${sizeMb} مگابایت است. برای مصرف ۴ تا ۶ برابر کمتر از ترافیک، قبل از آپلود می‌توانید فایل را روی اسکریپت <code>tools/optimize-video.bat</code> بکشید تا با حفظ کیفیت و فعال‌سازی FastStart فشرده شود.</div>`
        : "";

    uploadBtn.disabled = true;
    try {
      // Small files (<= 15 MB): single fast upload via Worker
      if (f.size <= 15 * 1024 * 1024) {
        msg.innerHTML = `<div class="msg ok">در حال آپلود سریع (${sizeMb} MB)...</div>`;
        const fd = new FormData();
        fd.append("file", f);
        fd.append("folder", folder);
        if (preferredNode) fd.append("preferred_node", preferredNode);
        const data = await apiFetch("/api/storage/upload", { method: "POST", body: fd });
        const u = data.uploaded;
        msg.innerHTML = `<div class="msg ok">✅ فایل در ${esc(u.provider)} ذخیره شد!</div>`;
        resBox.innerHTML = `<label>لینک مستقیم فایل:</label><input value="${esc(u.url)}" readonly />`;
        loadStorageStatus();
        return;
      }

      // Large files (> 15 MB, up to 5 GB — e.g. 300 MB videos): Parallel S3 Multipart Engine
      progBox.classList.remove("hidden");
      cancelBtn.classList.remove("hidden");
      msg.innerHTML = `${tipBanner}<div class="msg ok">در حال آماده‌سازی جلسه آپلود قطعه‌ای (${sizeMb} MB)...</div>`;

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

      // Batch-fetch presigned URLs (25 parts per API call -> only 2 Worker calls for a 300 MB video!)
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

      // Upload 3 parts concurrently with per-part retry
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
      if (activeMultipart.cancelled) throw new Error("آپلود توسط شما لغو شد.");

      $("uploadPctText").textContent = "99% — در حال اتصال نهایی تکه‌ها روی فضای ابری...";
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

      $("uploadPctText").textContent = "100% ✅";
      $("uploadBarFill").style.width = "100%";
      const u = done.uploaded;
      msg.innerHTML = `<div class="msg ok">✅ ویدیوی حجیم (${sizeMb} MB) با موفقیت در ${esc(u.provider)} ذخیره شد!</div>`;
      resBox.innerHTML = `<label>لینک مستقیم استریم (کپی کنید و در فرم انتشار تدریس بگذارید):</label><input value="${esc(u.url)}" readonly />`;
      if ($("lVideo") && folder === "videos" && !$("lVideo").value.trim()) {
        $("lVideo").value = u.url;
      }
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
      box.innerHTML = `<small>پیش‌نمایش زنده سوال ۱ از ${qs.length}:</small><p>${esc(qs[0].text)}</p>`;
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
      msg.innerHTML = '<div class="msg ok">✅ تدریس منتشر شد و کش Edge بروزرسانی شد.</div>';
      loadLessons();
    refreshStudentSession();
    loadVaultVideos();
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
      msg.innerHTML = '<div class="msg ok">✅ آزمون با موفقیت منتشر شد و کش Edge بروزرسانی شد.</div>';
      loadExams();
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
          <thead><tr><th>دانش‌آموز</th><th>درصد</th><th>تراز</th><th>صحیح/غلط/نزده</th><th>تاریخ</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (r) => `<tr>
                  <td>${esc(r.student_name)}</td>
                  <td><strong>${Number(r.percentage)}%</strong></td>
                  <td>${Number(r.estimated_taraz)}</td>
                  <td>${r.correct_count} / ${r.wrong_count} / ${r.blank_count}</td>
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
      a.download = `mathlab-enterprise-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    } catch (e) {
      alert(e.message);
    }
  }


  // ==================== ENCRYPTED HLS VIDEO VAULT (v5) ====================
  const DEVICE_ID_KEY = "mathlab_device_fingerprint_v5";
  let activeHlsInstance = null;
  let watermarkTimer = null;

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
      if (data.unlocked && data.student) {
        badge.textContent = "دسترسی باز شد ✅";
        badge.className = "badge ok";
        unlockBox.classList.add("hidden");
        activeBox.classList.remove("hidden");
        const expDate = new Date(data.student.expires_at * 1000).toLocaleDateString("fa-IR");
        info.textContent = `دانش‌آموز: ${data.student.student_name} (${data.student.code_preview}) • اعتبار تا ${expDate}`;
      } else {
        badge.textContent = "قفل (نیازمند کد اشتراک)";
        badge.className = "badge warn";
        unlockBox.classList.remove("hidden");
        activeBox.classList.add("hidden");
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
      msg.innerHTML = `<div class="msg ok">✅ خوش آمدید ${esc(res.student_name)}! قفل ویدیوها روی این دستگاه باز شد.</div>`;
      await refreshStudentSession();
      await loadVaultVideos();
    } catch (err) {
      msg.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
    }
  }

  async function handleStudentLogout() {
    try {
      await apiFetch("/api/student/logout", { method: "POST" });
    } catch {}
    closeVaultPlayer();
    await refreshStudentSession();
    await loadVaultVideos();
  }

  async function loadVaultVideos() {
    const box = $("vaultVideosGrid");
    if (!box) return;
    try {
      const data = await apiFetch("/api/vault/videos");
      const vids = data.videos || [];
      if (!vids.length) {
        box.innerHTML =
          '<div class="card">هنوز ویدیوی رمزنگاری‌شده‌ای در گاوصندوق منتشر نشده است. با ابزار <code>tools/lock-and-upload.bat</code> اولین ویدیوی قفل‌دار AES-128 را آپلود کنید.</div>';
        return;
      }
      box.innerHTML = vids
        .map((v) => {
          const mins = v.duration_seconds ? `${Math.max(1, Math.round(v.duration_seconds / 60))} دقیقه` : "";
          return `
            <div class="card">
              <div class="card-row">
                <span class="badge">#${esc(v.topic)}</span>
                <span class="badge ${v.is_locked ? (v.can_play ? "ok" : "warn") : "ok"}">
                  ${v.is_locked ? (v.can_play ? "🔓 قفل باز (AES-128)" : "🔒 قفل‌دار") : "رایگان (AES-128)"}
                </span>
              </div>
              <h3 class="mt-12">${esc(v.title)}</h3>
              <p class="card-sub">${esc(v.description || "")} ${mins ? `• ${mins}` : ""} • ${Number(v.size_mb)} MB</p>
              <button class="btn full ${v.can_play ? "" : "secondary"}" data-action="play-vault" data-id="${esc(v.id)}">
                ${v.can_play ? "▶️ پخش امن رمزگشایی‌شده" : "🔐 نیاز به کد اشتراک"}
              </button>
            </div>`;
        })
        .join("");
    } catch (e) {
      box.innerHTML = `<div class="card msg err">${esc(e.message)}</div>`;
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
      $("vaultPlayerTitle").textContent = `🔐 ${sess.title}`;
      statusEl.textContent = "در حال دریافت کلید رمزگشایی AES-128 از Edge KMS...";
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
            if (url.startsWith(window.location.origin)) {
              xhr.withCredentials = true;
            }
          },
        });
        activeHlsInstance = hls;
        hls.loadSource(sess.playlist_url);
        hls.attachMedia(vEl);
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          statusEl.textContent = "✅ پخش رمزنگاری‌شده AES-128 فعال است (لینک‌های کپی‌شده خارج از این دستگاه کار نمی‌کنند).";
          vEl.play().catch(() => {});
        });
        hls.on(window.Hls.Events.ERROR, (_, errData) => {
          if (errData.fatal) {
            statusEl.textContent = `خطا در پخش رمزنگاری‌شده (${errData.details}). در صورت انقضای نشست، دوباره روی پخش بزنید.`;
          }
        });
      } else if (vEl.canPlayType("application/vnd.apple.mpegurl")) {
        // Native iOS / Safari HLS (automatically sends same-origin HttpOnly ml_student cookie!)
        vEl.src = sess.playlist_url;
        statusEl.textContent = "✅ پخش بومی رمزنگاری‌شده Safari/iOS فعال است.";
        vEl.play().catch(() => {});
      } else {
        statusEl.textContent = "مرورگر شما از پخش HLS پشتیبانی نمی‌کند؛ لطفاً از Chrome، Edge یا Safari استفاده کنید.";
      }
    } catch (e) {
      alert(e.message);
    }
  }

  // ---- OWNER: 100GB/MO QUOTA & ACCESS CODE MANAGER ----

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
        <h4 class="mt-12">ویدیوهای موجود روی فضای ابری شناور (حذف = آزادسازی فوری فضا):</h4>
        <table>
          <thead><tr><th>عنوان</th><th>شارد / ابر</th><th>حجم</th><th>قفل</th><th>عملیات</th></tr></thead>
          <tbody>
            ${vids
              .map(
                (v) => `<tr>
                  <td>${esc(v.title)}</td>
                  <td>${esc(v.provider)}</td>
                  <td>${Number(v.size_mb)} MB</td>
                  <td>${v.is_locked ? "🔒 قفل‌دار" : "رایگان"}</td>
                  <td><button class="btn danger sm" data-action="purge-vault-video" data-id="${esc(v.id)}">🗑️ حذف و آزادسازی فضا</button></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } catch {}
  }

  async function purgeVaultVideo(id) {
    if (!confirm("این ویدیو از دیتابیس و تکه‌های آن از فضای ابری حذف شود تا فضا برای ماه بعد آزاد شود؟")) return;
    try {
      const res = await apiFetch(`/api/vault/admin/videos/${encodeURIComponent(id)}?purge_cloud=true`, {
        method: "DELETE",
      });
      alert(`✅ حذف شد! حدود ${res.freed_mb} MB فضا آزاد شد (${res.purged_segments} تکه از فضای ابری پاک شد).`);
      loadVaultQuota();
      loadStorageStatus();
      loadVaultVideos();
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
          <strong>مصرف آپلود ماه ${esc(m.month)}: ${Number(m.used_gb)} GB از ${Number(m.quota_gb)} GB (${Number(m.video_count)} ویدیو)</strong>
          <span class="badge ok">باقی‌مانده: ${Number(m.remaining_gb)} GB</span>
        </div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, Number(m.usage_percent))}%"></div></div>
        <div class="grid mt-12">
          ${(data.shards || [])
            .map(
              (s) => `
            <div class="stat-box right">
              <strong>${esc(s.provider)}</strong>
              <div class="card-sub">شارد: <code>${esc(s.name)}</code> | خالی: ${Number(s.free_gb)} GB از ${Number(s.quota_gb)} GB</div>
              <small>${s.public_fast_mode ? "⚡ حالت تحویل سریع Ciphertext" : "🔐 حالت امضای SigV4 خصوصی"}</small>
            </div>`
            )
            .join("") || '<div class="msg warn">هنوز شارد S3 متصل نشده است.</div>'}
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
                  <td>${esc(c.student_name)}</td>
                  <td><code>${esc(c.code_preview)}</code></td>
                  <td>${esc(c.allowed_scope)}</td>
                  <td>${Number(c.active_devices)} / ${Number(c.max_devices)}</td>
                  <td>${esc(new Date(c.expires_at * 1000).toLocaleDateString("fa-IR"))}</td>
                  <td>
                    ${statusBadge}
                    ${
                      !c.revoked
                        ? `<button class="btn secondary sm" data-action="reset-code-devices" data-id="${esc(c.id)}">ریست دستگاه</button>
                           <button class="btn danger sm" data-action="revoke-code" data-id="${esc(c.id)}">مسدود</button>`
                        : ""
                    }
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
      msg.innerHTML = '<div class="msg ok">✅ کد اشتراک اختصاصی صادر شد! این کد فقط یک‌بار کامل نمایش داده می‌شود:</div>';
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

  // ---- GLOBAL EVENT DELEGATION (ZERO INLINE ONCLICK) ----
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action], [data-tab]");
    if (!btn) return;
    if (btn.dataset.tab) return showTab(btn.dataset.tab);
    switch (btn.dataset.action) {
      case "start-exam": return startExam(btn.dataset.id);
      case "pick-opt": return pickOpt(btn.dataset.qid, Number(btn.dataset.oi));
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
    if (navigator.onLine) {
      b.classList.add("hidden");
    } else {
      b.textContent = "حالت آفلاین";
      b.classList.remove("hidden");
    }
  }

  window.addEventListener("online", () => {
    updateOfflineIndicator();
    flushPendingQueue();
  });
  window.addEventListener("offline", updateOfflineIndicator);

  // Hidden owner shortcuts: Ctrl+Shift+A (Desktop) + 5 rapid taps on brand logo (Mobile)
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
      e.preventDefault();
      showTab("admin");
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    $("adminLoginForm").addEventListener("submit", doOwnerLogin);
    $("studentUnlockForm").addEventListener("submit", handleStudentUnlock);
    $("studentName").addEventListener("input", saveDraft);
    $("eQuestions").addEventListener("input", previewExamJson);

    let logoTaps = 0;
    let logoTimer = null;
    const brandEl = document.querySelector(".brand");
    if (brandEl) {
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
    }

    updateOfflineIndicator();
    setPendingQueue(getPendingQueue());
    if (window.location.hash === "#admin") showTab("admin");

    // 1) 0ms INSTANT HYDRATE from localStorage cache (zero waiting screen!)
    try {
      const cached = JSON.parse(localStorage.getItem(BOOT_CACHE_KEY) || "null");
      if (cached) {
        renderExamsList(cached.exams);
        renderLessonsList(cached.lessons);
        renderVaultVideosList(cached.vault_videos);
      }
    } catch {}

    // 2) Load Persian font asynchronously AFTER first paint (never blocks rendering!)
    loadStylesheetAsync(
      "https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css",
      "vazirmatn-css"
    );

    // 3) Single parallel Edge-cached /api/bootstrap + silent student session check
    apiFetch("/api/bootstrap")
      .then((boot) => {
        renderExamsList(boot.exams);
        renderLessonsList(boot.lessons);
        renderVaultVideosList(boot.vault_videos);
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

    // Check student license cookie silently in parallel; if unlocked, refresh personalized vault play flags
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
