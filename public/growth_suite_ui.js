/**
 * ============================================================================
 * MATHLAB v9.0 — Super Growth, Learning & Viral UI Suite (RTL Persian)
 * ============================================================================
 * Loaded automatically by otp_ui.js v9.0 (zero extra tags needed in index.html).
 * Features:
 *   1) 2-Minute Level Placement Test (Homepage Banner + Modal, No Login Required)
 *   2) Ghost Duel 1v1 + Math Elo Rating + Daily Challenge & Streak
 *   3) Smart Mistake Notebook (Spaced Repetition + Error-Reason Tags)
 *   4) Built-in Exam Scratchpad Overlay (Mouse / Touch / Stylus Canvas)
 *   5) Interactive Video Checkpoints Overlay + Owner Manager
 *   6) Exam Time-Trap Heatmap Tracker (Auto-hooks /api/exams/:id/submit)
 *   7) Story-Size 1080x1920 Shareable Rank Card (HTML5 Canvas PNG)
 *   8) Referral System + Credit Wallet (Auto-captures ?ref= on register)
 *   9) PWA Web Push Notifications + Weekly Telegram Report Admin Control
 */
(function () {
  if (window.__mlGrowthSuiteLoaded) return;
  window.__mlGrowthSuiteLoaded = true;

  // --------------------------------------------------------------------------
  // 0. Capture ?ref= Referral Code & Passive Fetch Hooks (Register + Exam Submit)
  // --------------------------------------------------------------------------
  (function captureReferralFromUrl() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const ref = (sp.get('ref') || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (ref && ref.length >= 4) {
        localStorage.setItem('ml_pending_ref', ref);
      }
    } catch (_) {}
  })();

  // Passive per-question timing tracker for Time-Trap Heatmap
  const examTimerTracker = {
    startedAt: 0,
    lastClickAt: 0,
    perQuestionSec: {},
    touch(qKey) {
      const now = Date.now();
      if (!this.startedAt) this.startedAt = now;
      const base = this.lastClickAt || this.startedAt;
      const deltaSec = Math.max(2, Math.min(300, Math.round((now - base) / 1000)));
      this.perQuestionSec[qKey] = (this.perQuestionSec[qKey] || 0) + deltaSec;
      this.lastClickAt = now;
    },
    reset() {
      this.startedAt = 0;
      this.lastClickAt = 0;
      this.perQuestionSec = {};
    },
  };

  document.addEventListener('click', (e) => {
    const inp = e.target.closest('input[type="radio"], [data-question-id], [data-qid]');
    if (!inp) return;
    const qk = inp.getAttribute('data-question-id') || inp.getAttribute('data-qid') || inp.name || '';
    if (qk) examTimerTracker.touch(qk);
  }, true);

  // Wrap fetch cleanly to: (1) inject ref_code into /api/account/register, (2) capture /api/exams/:id/submit for Time-Traps + Story Card
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
      const method = ((init && init.method) || (typeof input !== 'string' && input?.method) || 'GET').toUpperCase();

      // Auto-attach saved ?ref= code on registration
      if (method === 'POST' && urlStr.includes('/api/account/register') && init && typeof init.body === 'string') {
        const savedRef = localStorage.getItem('ml_pending_ref');
        if (savedRef) {
          try {
            const parsed = JSON.parse(init.body);
            if (!parsed.ref_code) {
              parsed.ref_code = savedRef;
              init = { ...init, body: JSON.stringify(parsed) };
            }
          } catch (_) {}
        }
      }

      const res = await origFetch(input, init);

      // Capture exam submission response for Time-Trap Heatmap & Story Rank Card
      const subMatch = urlStr.match(/\/api\/exams\/([^/?]+)\/submit/);
      if (method === 'POST' && subMatch && res.ok) {
        const cloned = res.clone();
        cloned.json().then((data) => {
          if (!data || !data.summary) return;
          const examId = decodeURIComponent(subMatch[1]);
          const review = Array.isArray(data.review) ? data.review : [];
          const totalElapsed = Math.max(30, Number(data.elapsed_seconds || Math.round((Date.now() - (examTimerTracker.startedAt || Date.now() - 60000)) / 1000)));
          const fallbackPerQ = Math.max(5, Math.round(totalElapsed / Math.max(1, review.length)));

          const trapItems = review.map((r) => ({
            question_id: r.question_id,
            topic: r.topic || 'عمومی',
            status: r.status || 'blank',
            seconds: examTimerTracker.perQuestionSec[r.question_id] || fallbackPerQ,
          }));
          examTimerTracker.reset();

          // Save to Time-Trap API asynchronously
          origFetch('/api/growth/time-traps', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              exam_id: examId,
              exam_title: data.exam_title || 'آزمون مثلب',
              submission_id: data.submission_id || '',
              items: trapItems,
            }),
          }).catch(() => {});

          window.__mlLastStoryPayload = {
            title: data.exam_title || 'آزمون آنلاین مثلب',
            studentName: data.student_name || 'دانش‌آموز مثلب',
            taraz: data.summary.estimated_taraz || 5000,
            percentage: data.summary.percentage || 0,
            rankText: data.summary.rank ? `رتبه ${data.summary.rank} از ${data.summary.participants}` : '',
            subtitle: `صحیح: ${data.summary.correct} | غلط: ${data.summary.wrong} | نزده: ${data.summary.blank}`,
          };
          showPostExamToast(window.__mlLastStoryPayload);
        }).catch(() => {});
      }

      return res;
    } catch (e) {
      return origFetch(input, init);
    }
  };

  // --------------------------------------------------------------------------
  // 1. Styles (Modern RTL Persian, Responsive Mobile + Desktop)
  // --------------------------------------------------------------------------
  const SUITE_CSS = `
    .mlg-dock {
      position: fixed; right: 18px; bottom: 18px; z-index: 99990;
      display: flex; flex-direction: column; gap: 8px; align-items: flex-end;
      direction: rtl; font-family: inherit;
    }
    .mlg-fab {
      display: inline-flex; align-items: center; gap: 8px; padding: 11px 16px;
      border-radius: 999px; border: none; cursor: pointer; font-family: inherit;
      font-size: 13.5px; font-weight: 800; color: #ffffff;
      background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%);
      box-shadow: 0 12px 30px rgba(37, 99, 235, 0.35); transition: transform .15s, box-shadow .15s;
    }
    .mlg-fab:hover { transform: translateY(-2px); box-shadow: 0 16px 34px rgba(37, 99, 235, 0.42); }
    .mlg-fab-scratch {
      background: linear-gradient(135deg, #0f172a 0%, #334155 100%);
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.28); padding: 9px 14px; font-size: 12.5px;
    }
    .mlg-banner {
      margin: 14px auto; padding: 16px 18px; border-radius: 16px;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 55%, #0284c7 100%);
      color: #ffffff; display: flex; flex-wrap: wrap; align-items: center;
      justify-content: space-between; gap: 12px; direction: rtl;
      box-shadow: 0 12px 32px rgba(37, 99, 235, 0.22);
    }
    .mlg-banner-btn {
      padding: 10px 16px; border-radius: 12px; border: none; background: #ffffff;
      color: #1d4ed8; font-weight: 800; font-size: 13px; cursor: pointer; font-family: inherit;
    }
    .mlg-banner-btn-ghost {
      padding: 10px 14px; border-radius: 12px; border: 1.5px solid rgba(255,255,255,0.45);
      background: rgba(255,255,255,0.12); color: #ffffff; font-weight: 700;
      font-size: 12.5px; cursor: pointer; font-family: inherit;
    }
    .mlg-backdrop {
      position: fixed; inset: 0; z-index: 999990; background: rgba(15, 23, 42, 0.65);
      backdrop-filter: blur(5px); display: none; align-items: center; justify-content: center;
      padding: 14px; direction: rtl; font-family: inherit;
    }
    .mlg-backdrop.open { display: flex; }
    .mlg-modal {
      width: 100%; max-width: 780px; max-height: 92vh; background: #ffffff; color: #0f172a;
      border-radius: 20px; overflow: hidden; display: flex; flex-direction: column;
      box-shadow: 0 28px 70px rgba(15, 23, 42, 0.32); border: 1px solid #e2e8f0;
    }
    .mlg-head {
      padding: 16px 20px; background: #0f172a; color: #ffffff;
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
    }
    .mlg-head h3 { margin: 0; font-size: 16.5px; font-weight: 800; }
    .mlg-close {
      width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.2);
      background: rgba(255,255,255,0.1); color: #ffffff; font-size: 20px; cursor: pointer;
    }
    .mlg-tabs {
      display: flex; overflow-x: auto; gap: 6px; padding: 10px 14px;
      background: #f8fafc; border-bottom: 1px solid #e2e8f0;
    }
    .mlg-tab {
      white-space: nowrap; padding: 8px 13px; border-radius: 10px; border: 1px solid #e2e8f0;
      background: #ffffff; color: #334155; font-size: 12.5px; font-weight: 700;
      cursor: pointer; font-family: inherit;
    }
    .mlg-tab.active {
      background: #2563eb; color: #ffffff; border-color: #2563eb;
    }
    .mlg-body {
      padding: 18px 20px; overflow-y: auto; flex: 1; line-height: 1.7;
    }
    .mlg-card {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; margin-bottom: 12px;
    }
    .mlg-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
    .mlg-stat {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;
    }
    .mlg-stat-val { font-size: 20px; font-weight: 900; color: #1d4ed8; }
    .mlg-stat-lbl { font-size: 11.5px; color: #64748b; margin-top: 2px; }
    .mlg-btn {
      padding: 10px 15px; border-radius: 11px; border: none; background: #2563eb;
      color: #ffffff; font-weight: 700; font-size: 13px; cursor: pointer; font-family: inherit;
    }
    .mlg-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .mlg-btn-green { background: #059669; }
    .mlg-btn-amber { background: #d97706; }
    .mlg-btn-slate { background: #334155; }
    .mlg-btn-outline {
      background: #ffffff; color: #1d4ed8; border: 1.5px solid #93c5fd;
    }
    .mlg-opt {
      display: block; width: 100%; text-align: right; padding: 11px 14px; margin-top: 8px;
      border-radius: 11px; border: 1.5px solid #cbd5e1; background: #ffffff; color: #0f172a;
      font-size: 13.5px; font-weight: 600; cursor: pointer; font-family: inherit;
    }
    .mlg-opt:hover { border-color: #2563eb; background: #eff6ff; }
    .mlg-opt.selected { border-color: #2563eb; background: #dbeafe; color: #1e3a8a; }
    .mlg-opt.right { border-color: #10b981; background: #dcfce7; color: #065f46; }
    .mlg-opt.wrong { border-color: #ef4444; background: #fee2e2; color: #991b1b; }
    .mlg-input {
      width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px;
      border: 1.5px solid #cbd5e1; font-size: 13.5px; background: #ffffff; font-family: inherit;
    }
    .mlg-pill {
      display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11.5px;
      font-weight: 700; background: #e2e8f0; color: #334155;
    }
    .mlg-pill-red { background: #fee2e2; color: #991b1b; }
    .mlg-pill-green { background: #dcfce7; color: #166534; }
    .mlg-pill-blue { background: #dbeafe; color: #1e40af; }
    .mlg-pill-amber { background: #fef3c7; color: #92400e; }
    .mlg-bar-wrap { height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-top: 6px; }
    .mlg-bar-fill { height: 100%; border-radius: 999px; transition: width .25s ease; }

    /* Scratchpad Overlay */
    .mlg-scratch-layer {
      position: fixed; inset: 0; z-index: 999980; display: none;
      touch-action: none; cursor: crosshair;
    }
    .mlg-scratch-layer.open { display: block; }
    .mlg-scratch-layer.grid {
      background-color: rgba(255, 255, 255, 0.86);
      background-image: linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px);
      background-size: 24px 24px;
    }
    .mlg-scratch-layer.clearbg { background: rgba(255, 255, 255, 0.14); }
    .mlg-scratch-bar {
      position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 999985;
      background: #0f172a; color: #ffffff; padding: 8px 12px; border-radius: 14px;
      display: none; flex-wrap: wrap; align-items: center; gap: 7px; direction: rtl;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.35);
    }
    .mlg-scratch-bar.open { display: flex; }
    .mlg-swatch {
      width: 24px; height: 24px; border-radius: 999px; border: 2px solid #ffffff; cursor: pointer;
    }
    .mlg-sbtn {
      padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.25);
      background: rgba(255,255,255,0.12); color: #ffffff; font-size: 12px; font-weight: 700;
      cursor: pointer; font-family: inherit;
    }
    .mlg-sbtn.active { background: #2563eb; border-color: #60a5fa; }

    /* Interactive Video Checkpoint Overlay */
    .mlg-vcp-overlay {
      position: fixed; inset: 0; z-index: 999995; background: rgba(15, 23, 42, 0.78);
      backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center;
      padding: 16px; direction: rtl; font-family: inherit;
    }
    .mlg-vcp-overlay.open { display: flex; }
    .mlg-vcp-box {
      width: 100%; max-width: 480px; background: #ffffff; color: #0f172a;
      border-radius: 18px; padding: 20px; box-shadow: 0 24px 60px rgba(0,0,0,0.4);
    }

    /* Post-exam floating toast */
    .mlg-toast {
      position: fixed; bottom: 86px; right: 18px; z-index: 99995; max-width: 320px;
      background: #0f172a; color: #ffffff; border-radius: 14px; padding: 14px;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.35); direction: rtl; font-family: inherit;
    }
  `;

  function injectCss() {
    if (document.getElementById('mlGrowthSuiteStyles')) return;
    const s = document.createElement('style');
    s.id = 'mlGrowthSuiteStyles';
    s.textContent = SUITE_CSS;
    document.head.appendChild(s);
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;');
  }

  function fmtToman(n) {
    return Number(n || 0).toLocaleString('fa-IR') + ' تومان';
  }

  function showPostExamToast(payload) {
    const old = document.getElementById('mlgExamToast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'mlgExamToast';
    t.className = 'mlg-toast';
    t.innerHTML = `
      <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">🎯 کارنامه و تله‌های زمانی ثبت شد!</div>
      <div style="font-size:12px;opacity:.88;margin-bottom:10px;">تراز: ${Number(payload.taraz).toLocaleString('fa-IR')} | درصد: ${payload.percentage}٪</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="mlg-btn" id="mlgToastStory" style="font-size:12px;padding:7px 10px;">🎨 کارت استوری</button>
        <button type="button" class="mlg-btn mlg-btn-amber" id="mlgToastTraps" style="font-size:12px;padding:7px 10px;">⏱ تله‌های زمانی</button>
        <button type="button" class="mlg-btn mlg-btn-slate" id="mlgToastClose" style="font-size:12px;padding:7px 10px;">بستن</button>
      </div>
    `;
    document.body.appendChild(t);
    t.querySelector('#mlgToastStory').addEventListener('click', () => {
      t.remove();
      openHub('story');
      renderStoryCardPreview(payload);
    });
    t.querySelector('#mlgToastTraps').addEventListener('click', () => {
      t.remove();
      openHub('story');
    });
    t.querySelector('#mlgToastClose').addEventListener('click', () => t.remove());
  }

  // --------------------------------------------------------------------------
  // 2. Built-in Exam Scratchpad (Mouse + Touch + Stylus Canvas)
  // --------------------------------------------------------------------------
  const scratchState = {
    open: false,
    grid: true,
    color: '#1d4ed8',
    size: 3,
    mode: 'pen', // pen | highlight | eraser
    drawing: false,
    strokes: [],
    current: null,
  };

  function initScratchpad() {
    if (document.getElementById('mlgScratchCanvas')) return;
    const canvas = document.createElement('canvas');
    canvas.id = 'mlgScratchCanvas';
    canvas.className = 'mlg-scratch-layer grid';

    const bar = document.createElement('div');
    bar.id = 'mlgScratchBar';
    bar.className = 'mlg-scratch-bar';
    bar.innerHTML = `
      <span style="font-size:12px;font-weight:800;">✏️ چرک‌نویس</span>
      <button type="button" class="mlg-swatch" data-col="#1d4ed8" style="background:#1d4ed8;"></button>
      <button type="button" class="mlg-swatch" data-col="#0f172a" style="background:#0f172a;"></button>
      <button type="button" class="mlg-swatch" data-col="#dc2626" style="background:#dc2626;"></button>
      <button type="button" class="mlg-swatch" data-col="#059669" style="background:#059669;"></button>
      <button type="button" class="mlg-sbtn active" id="mlgScPen">قلم</button>
      <button type="button" class="mlg-sbtn" id="mlgScHigh">هایلایت</button>
      <button type="button" class="mlg-sbtn" id="mlgScErase">پاک‌کن</button>
      <button type="button" class="mlg-sbtn" id="mlgScGrid">شطرنجی/شفاف</button>
      <button type="button" class="mlg-sbtn" id="mlgScUndo">↩ برگشت</button>
      <button type="button" class="mlg-sbtn" id="mlgScClear">🗑 پاک کل</button>
      <button type="button" class="mlg-sbtn" id="mlgScClose" style="background:#dc2626;border-color:#f87171;">✖ بستن</button>
    `;

    document.body.appendChild(canvas);
    document.body.appendChild(bar);

    const ctx = canvas.getContext('2d');

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    }

    function redraw() {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const st of scratchState.strokes) {
        if (!st.pts.length) continue;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (st.mode === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.lineWidth = 22;
          ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else if (st.mode === 'highlight') {
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 16;
          ctx.strokeStyle = '#facc15';
        } else {
          ctx.globalAlpha = 1;
          ctx.lineWidth = st.size || 3;
          ctx.strokeStyle = st.color || '#1d4ed8';
        }
        ctx.beginPath();
        ctx.moveTo(st.pts[0].x, st.pts[0].y);
        for (let i = 1; i < st.pts.length; i++) {
          ctx.lineTo(st.pts[i].x, st.pts[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      scratchState.drawing = true;
      scratchState.current = {
        mode: scratchState.mode,
        color: scratchState.color,
        size: e.pointerType === 'pen' ? 2.5 : scratchState.size,
        pts: [{ x: e.clientX, y: e.clientY }],
      };
      scratchState.strokes.push(scratchState.current);
      redraw();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!scratchState.drawing || !scratchState.current) return;
      scratchState.current.pts.push({ x: e.clientX, y: e.clientY });
      redraw();
    });

    const endDraw = () => {
      scratchState.drawing = false;
      scratchState.current = null;
    };
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
    window.addEventListener('resize', () => { if (scratchState.open) resize(); });

    bar.querySelectorAll('.mlg-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        scratchState.color = sw.dataset.col;
        scratchState.mode = 'pen';
        setModeActive('mlgScPen');
      });
    });

    function setModeActive(activeId) {
      ['mlgScPen', 'mlgScHigh', 'mlgScErase'].forEach((id) => {
        bar.querySelector('#' + id).classList.toggle('active', id === activeId);
      });
    }

    bar.querySelector('#mlgScPen').addEventListener('click', () => { scratchState.mode = 'pen'; setModeActive('mlgScPen'); });
    bar.querySelector('#mlgScHigh').addEventListener('click', () => { scratchState.mode = 'highlight'; setModeActive('mlgScHigh'); });
    bar.querySelector('#mlgScErase').addEventListener('click', () => { scratchState.mode = 'eraser'; setModeActive('mlgScErase'); });
    bar.querySelector('#mlgScGrid').addEventListener('click', () => {
      scratchState.grid = !scratchState.grid;
      canvas.classList.toggle('grid', scratchState.grid);
      canvas.classList.toggle('clearbg', !scratchState.grid);
    });
    bar.querySelector('#mlgScUndo').addEventListener('click', () => { scratchState.strokes.pop(); redraw(); });
    bar.querySelector('#mlgScClear').addEventListener('click', () => { scratchState.strokes = []; redraw(); });
    bar.querySelector('#mlgScClose').addEventListener('click', () => toggleScratchpad(false));

    window.toggleMathlabScratchpad = toggleScratchpad;
    function toggleScratchpad(forceState) {
      scratchState.open = typeof forceState === 'boolean' ? forceState : !scratchState.open;
      canvas.classList.toggle('open', scratchState.open);
      bar.classList.toggle('open', scratchState.open);
      if (scratchState.open) resize();
    }
  }

  // --------------------------------------------------------------------------
  // 3. Interactive Video Checkpoints Overlay
  // --------------------------------------------------------------------------
  const vcpCache = new Map();
  let activeVcpVideo = null;

  function initVideoCheckpoints() {
    if (document.getElementById('mlgVcpOverlay')) return;
    const ov = document.createElement('div');
    ov.id = 'mlgVcpOverlay';
    ov.className = 'mlg-vcp-overlay';
    ov.innerHTML = `<div class="mlg-vcp-box" id="mlgVcpBox"></div>`;
    document.body.appendChild(ov);

    function showCheckpointPopup(videoEl, cp) {
      activeVcpVideo = videoEl;
      try { videoEl.pause(); } catch (_) {}
      const box = ov.querySelector('#mlgVcpBox');
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="mlg-pill mlg-pill-blue">⏸ ایستگاه تعاملی ویدیو</span>
          <span style="font-size:12px;color:#64748b;">ثانیه ${cp.time_seconds}</span>
        </div>
        <div style="font-weight:800;font-size:14.5px;margin-bottom:12px;line-height:1.8;">${esc(cp.question_text)}</div>
        <div id="mlgVcpOpts"></div>
        <div id="mlgVcpFeedback" style="margin-top:12px;font-size:13px;display:none;"></div>
        <button type="button" class="mlg-btn mlg-btn-green" id="mlgVcpResume" style="width:100%;margin-top:12px;display:none;">▶ ادامه تماشای تدریس</button>
      `;

      const optsWrap = box.querySelector('#mlgVcpOpts');
      const fb = box.querySelector('#mlgVcpFeedback');
      const resumeBtn = box.querySelector('#mlgVcpResume');

      cp.options.forEach((optText, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mlg-opt';
        b.textContent = `${idx + 1}) ${optText}`;
        b.addEventListener('click', () => {
          optsWrap.querySelectorAll('button').forEach((x) => { x.disabled = true; });
          const right = idx === cp.correct_index;
          b.classList.add(right ? 'right' : 'wrong');
          if (!right && optsWrap.children[cp.correct_index]) {
            optsWrap.children[cp.correct_index].classList.add('right');
          }
          fb.style.display = 'block';
          fb.innerHTML = right
            ? `<div style="color:#065f46;font-weight:800;">✅ آفرین! کاملاً درست جواب دادی.</div>${cp.explanation ? `<div style="margin-top:4px;color:#334155;">${esc(cp.explanation)}</div>` : ''}`
            : `<div style="color:#991b1b;font-weight:800;">❌ اشتباه بود — پاسخ صحیح گزینه ${cp.correct_index + 1} است.</div>${cp.explanation ? `<div style="margin-top:4px;color:#334155;">${esc(cp.explanation)}</div>` : ''}`;
          resumeBtn.style.display = 'block';
        });
        optsWrap.appendChild(b);
      });

      resumeBtn.addEventListener('click', () => {
        ov.classList.remove('open');
        if (activeVcpVideo) {
          try { activeVcpVideo.play(); } catch (_) {}
        }
      });

      ov.classList.add('open');
    }

    function extractVideoId(videoEl) {
      const attrId = videoEl.dataset?.videoId || videoEl.closest('[data-video-id]')?.getAttribute('data-video-id');
      if (attrId) return attrId;
      const src = videoEl.currentSrc || videoEl.src || '';
      const m = src.match(/\/api\/vault\/videos\/([^/?]+)/);
      if (m) return decodeURIComponent(m[1]);
      return src ? src.slice(0, 120) : '';
    }

    async function bindVideo(v) {
      if (v.dataset.mlgVcpBound) return;
      v.dataset.mlgVcpBound = '1';
      const triggered = new Set();

      v.addEventListener('timeupdate', async () => {
        const vid = extractVideoId(v);
        if (!vid) return;
        if (!vcpCache.has(vid)) {
          vcpCache.set(vid, []);
          try {
            const r = await origFetch(`/api/growth/video-checkpoints?video_id=${encodeURIComponent(vid)}`);
            const d = await r.json().catch(() => ({}));
            vcpCache.set(vid, Array.isArray(d.checkpoints) ? d.checkpoints : []);
          } catch (_) {}
        }
        const cps = vcpCache.get(vid) || [];
        const curSec = Math.floor(v.currentTime || 0);
        for (const cp of cps) {
          if (!triggered.has(cp.id) && curSec >= cp.time_seconds && curSec <= cp.time_seconds + 2) {
            triggered.add(cp.id);
            showCheckpointPopup(v, cp);
            break;
          }
        }
      });
    }

    setInterval(() => {
      document.querySelectorAll('video').forEach(bindVideo);
    }, 2000);
  }

  // --------------------------------------------------------------------------
  // 4. Story-Size 1080x1920 Shareable Rank Card Generator (Canvas)
  // --------------------------------------------------------------------------
  let lastStoryCanvas = null;

  function drawStoryCard(canvas, payload) {
    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Deep royal math gradient background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e3a8a');
    bg.addColorStop(1, '#0284c7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 90) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 90) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Glowing accent circles
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.34, 40, W * 0.5, H * 0.34, 460);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Top brand badge
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, 270, 140, 540, 96, 48);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('آکادمی ریاضی مثلب | MATHLAB', W / 2, 202);

    // Main Card Container
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    roundRect(ctx, 90, 320, 900, 1180, 54);
    ctx.fill();

    // Title & Student Name
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 52px Tahoma, Arial, sans-serif';
    ctx.fillText(String(payload.studentName || 'دانش‌آموز مثلب').slice(0, 26), W / 2, 440);

    ctx.fillStyle = '#2563eb';
    ctx.font = 'bold 36px Tahoma, Arial, sans-serif';
    ctx.fillText(String(payload.title || 'کارنامه رسمی مثلب').slice(0, 36), W / 2, 515);

    // Hero Taraz / Score Pill
    const pillGrad = ctx.createLinearGradient(180, 580, 900, 840);
    pillGrad.addColorStop(0, '#2563eb');
    pillGrad.addColorStop(1, '#4f46e5');
    ctx.fillStyle = pillGrad;
    roundRect(ctx, 180, 580, 720, 270, 40);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 34px Tahoma, Arial, sans-serif';
    ctx.fillText(payload.heroLabel || 'تراز تخمینی کنکور', W / 2, 660);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 112px Tahoma, Arial, sans-serif';
    ctx.fillText(String(payload.heroValue || Number(payload.taraz || 6500).toLocaleString('fa-IR')), W / 2, 795);

    // Stats boxes
    ctx.fillStyle = '#f1f5f9';
    roundRect(ctx, 160, 910, 360, 190, 30);
    ctx.fill();
    roundRect(ctx, 560, 910, 360, 190, 30);
    ctx.fill();

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 30px Tahoma, Arial, sans-serif';
    ctx.fillText('درصد / امتیاز', 340, 975);
    ctx.fillText('سطح Elo / زنجیره', 740, 975);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 50px Tahoma, Arial, sans-serif';
    ctx.fillText(payload.percentage !== undefined ? `${payload.percentage}٪` : (payload.eloText || '1200'), 340, 1055);
    ctx.fillText(payload.badgeText || '🔥 فعال', 740, 1055);

    // Rank / Subtitle line
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 34px Tahoma, Arial, sans-serif';
    ctx.fillText(String(payload.rankText || payload.subtitle || 'عملکرد درخشان در تمرین امروز').slice(0, 46), W / 2, 1215);

    ctx.fillStyle = '#059669';
    ctx.font = 'bold 32px Tahoma, Arial, sans-serif';
    ctx.fillText(String(payload.subtitle || 'ریاضی کنکور را هوشمند تمرین کن!').slice(0, 48), W / 2, 1305);

    // Footer CTA
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 44px Tahoma, Arial, sans-serif';
    ctx.fillText('mathlabb.website', W / 2, 1660);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '32px Tahoma, Arial, sans-serif';
    ctx.fillText('تست تعیین سطح رایگان + دوئل ریاضی کنکور', W / 2, 1735);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // --------------------------------------------------------------------------
  // 5. Main Smart Hub Modal (6 Tabs: Placement, Arena, Mistakes, Referral, Story/Traps, Admin)
  // --------------------------------------------------------------------------
  const hubState = {
    tab: 'placement',
    isAdmin: false,
    user: null,
    elo: null,
    placementQs: [],
    placementAnswers: {},
    placementTimer: null,
    arenaSession: null,
    arenaTimer: null,
    ghostTimer: null,
  };

  function openHub(tabName = 'placement') {
    const bd = document.getElementById('mlgHubBackdrop');
    if (!bd) return;
    hubState.tab = tabName;
    bd.classList.add('open');
    renderHubTabs();
    renderHubBody();
  }
  window.openMathlabSmartHub = openHub;

  function stopHubTimers() {
    if (hubState.placementTimer) { clearInterval(hubState.placementTimer); hubState.placementTimer = null; }
    if (hubState.arenaTimer) { clearInterval(hubState.arenaTimer); hubState.arenaTimer = null; }
    if (hubState.ghostTimer) { clearInterval(hubState.ghostTimer); hubState.ghostTimer = null; }
  }

  function buildHubModal() {
    if (document.getElementById('mlgHubBackdrop')) return;
    const bd = document.createElement('div');
    bd.id = 'mlgHubBackdrop';
    bd.className = 'mlg-backdrop';
    bd.innerHTML = `
      <div class="mlg-modal" role="dialog" aria-modal="true">
        <div class="mlg-head">
          <h3>🚀 آزمایشگاه هوشمند مثلب</h3>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="mlg-sbtn" id="mlgHeadScratch">✏️ چرک‌نویس</button>
            <button type="button" class="mlg-close" id="mlgHubClose">×</button>
          </div>
        </div>
        <div class="mlg-tabs" id="mlgHubTabs"></div>
        <div class="mlg-body" id="mlgHubBody"></div>
      </div>
    `;
    document.body.appendChild(bd);

    bd.querySelector('#mlgHubClose').addEventListener('click', () => {
      stopHubTimers();
      bd.classList.remove('open');
    });
    bd.addEventListener('click', (e) => {
      if (e.target === bd) {
        stopHubTimers();
        bd.classList.remove('open');
      }
    });
    bd.querySelector('#mlgHeadScratch').addEventListener('click', () => {
      if (window.toggleMathlabScratchpad) window.toggleMathlabScratchpad(true);
    });
  }

  function renderHubTabs() {
    const wrap = document.getElementById('mlgHubTabs');
    if (!wrap) return;
    const tabs = [
      { id: 'placement', label: '🎯 تعیین سطح ۲ دقیقه‌ای' },
      { id: 'arena', label: '⚔️ دوئل روح & چالش روزانه' },
      { id: 'mistakes', label: '📓 دفترچه غلط هوشمند' },
      { id: 'referral', label: '🎁 دعوت دوستان & کیف پول' },
      { id: 'story', label: '🎨 کارت استوری & تله زمانی' },
    ];
    if (hubState.isAdmin) {
      tabs.push({ id: 'admin', label: '⚙️ مدیریت ویدیو و گزارش' });
    }
    wrap.innerHTML = '';
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mlg-tab' + (hubState.tab === t.id ? ' active' : '');
      b.textContent = t.label;
      b.addEventListener('click', () => {
        stopHubTimers();
        hubState.tab = t.id;
        renderHubTabs();
        renderHubBody();
      });
      wrap.appendChild(b);
    }
  }

  function renderHubBody() {
    const body = document.getElementById('mlgHubBody');
    if (!body) return;
    if (hubState.tab === 'placement') return renderPlacementTab(body);
    if (hubState.tab === 'arena') return renderArenaTab(body);
    if (hubState.tab === 'mistakes') return renderMistakesTab(body);
    if (hubState.tab === 'referral') return renderReferralTab(body);
    if (hubState.tab === 'story') return renderStoryAndTrapsTab(body);
    if (hubState.tab === 'admin') return renderAdminTab(body);
  }

  // ---- TAB 1: 2-MINUTE LEVEL PLACEMENT TEST (PUBLIC) ----
  async function renderPlacementTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:30px;">در حال بارگذاری تست تعیین سطح...</div>`;
    const res = await origFetch('/api/growth/placement/questions').then((r) => r.json()).catch(() => null);
    const qs = res?.questions || [];
    hubState.placementQs = qs;
    hubState.placementAnswers = {};

    body.innerHTML = `
      <div class="mlg-card" style="background:linear-gradient(135deg,#eff6ff,#f0fdf4);border-color:#93c5fd;">
        <div style="font-weight:900;font-size:16px;color:#1e3a8a;">🎯 تست تعیین سطح ۲ دقیقه‌ای ریاضی کنکور (بدون نیاز به ثبت‌نام)</div>
        <p style="font-size:13px;color:#475569;margin:6px 0 12px;">با پاسخ به ۵ تست استاندارد از مباحث کلیدی (تابع، حد، مشتق، مثلثات و احتمال)، تراز تخمینی، نقاط ضعف و بهترین دوره متناسب با سطحت را فوری ببین.</p>
        <button type="button" class="mlg-btn" id="mlgStartPlacement">شروع تست ۲ دقیقه‌ای 🚀</button>
      </div>
      <div id="mlgPlacementStage"></div>
    `;

    body.querySelector('#mlgStartPlacement').addEventListener('click', () => {
      let idx = 0;
      let secLeft = 120;
      const stage = body.querySelector('#mlgPlacementStage');

      function renderQ() {
        const q = qs[idx];
        if (!q) return submitPlacement();
        stage.innerHTML = `
          <div class="mlg-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="mlg-pill mlg-pill-blue">سوال ${idx + 1} از ${qs.length} • ${esc(q.topic)}</span>
              <span class="mlg-pill mlg-pill-amber" id="mlgPlTimer">⏱ ${secLeft} ثانیه</span>
            </div>
            <div style="font-weight:800;font-size:14.5px;margin:10px 0;">${esc(q.text)}</div>
            <div id="mlgPlOpts"></div>
            <div style="display:flex;justify-content:space-between;gap:8px;margin-top:14px;">
              <button type="button" class="mlg-btn mlg-btn-slate" id="mlgPlSkip">رد کردن</button>
              <button type="button" class="mlg-btn mlg-btn-green" id="mlgPlNext">${idx + 1 === qs.length ? 'پایان و تحلیل سطح' : 'سوال بعدی ←'}</button>
            </div>
          </div>
        `;
        const optsDiv = stage.querySelector('#mlgPlOpts');
        q.options.forEach((opt, oi) => {
          const ob = document.createElement('button');
          ob.type = 'button';
          ob.className = 'mlg-opt' + (hubState.placementAnswers[q.id] === oi ? ' selected' : '');
          ob.textContent = `${oi + 1}) ${opt}`;
          ob.addEventListener('click', () => {
            hubState.placementAnswers[q.id] = oi;
            optsDiv.querySelectorAll('.mlg-opt').forEach((x) => x.classList.remove('selected'));
            ob.classList.add('selected');
          });
          optsDiv.appendChild(ob);
        });
        stage.querySelector('#mlgPlSkip').addEventListener('click', () => { idx++; renderQ(); });
        stage.querySelector('#mlgPlNext').addEventListener('click', () => { idx++; renderQ(); });
      }

      async function submitPlacement() {
        stopHubTimers();
        stage.innerHTML = `<div class="mlg-card">در حال تحلیل سطح علمی شما...</div>`;
        const out = await origFetch('/api/growth/placement/evaluate', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: hubState.placementAnswers }),
        }).then((r) => r.json()).catch(() => null);

        if (!out) { stage.innerHTML = `<div class="mlg-card">خطا در تحلیل آزمون.</div>`; return; }

        const storyPayload = {
          title: 'تست تعیین سطح ریاضی کنکور',
          studentName: hubState.user?.full_name || 'داوطلب ریاضی مثلب',
          taraz: out.estimated_taraz,
          percentage: out.score_pct,
          badgeText: out.level_label.split(' ')[1] || 'تعیین سطح',
          rankText: out.level_label,
          subtitle: `${out.correct} پاسخ صحیح از ${out.total} تست استاندارد`,
        };
        window.__mlLastStoryPayload = storyPayload;

        const weakHtml = (out.weak_topics || []).length
          ? out.weak_topics.map((t) => `<span class="mlg-pill mlg-pill-red" style="margin:3px;">${esc(t)}</span>`).join('')
          : `<span class="mlg-pill mlg-pill-green">همه مباحث عالی بود!</span>`;

        const recHtml = (out.recommended_courses || []).map((c) => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px;background:#fff;border:1px solid #cbd5e1;border-radius:11px;margin-top:8px;">
            <div>
              <div style="font-weight:800;font-size:13.5px;">${esc(c.title)}</div>
              <div style="font-size:12px;color:#64748b;">${esc(c.topic)} • ${c.is_paid ? fmtToman(c.effective_price_toman) : 'رایگان'}</div>
            </div>
            <button type="button" class="mlg-btn mlg-btn-green mlg-rec-buy" data-cid="${esc(c.id)}" style="padding:7px 12px;font-size:12px;">مشاهده / خرید</button>
          </div>
        `).join('');

        stage.innerHTML = `
          <div class="mlg-card" style="border-color:#93c5fd;background:#eff6ff;">
            <div style="font-weight:900;font-size:16px;color:#1e3a8a;">🏆 نتیجه شما: ${esc(out.level_label)}</div>
            <div class="mlg-grid2" style="margin:12px 0;">
              <div class="mlg-stat"><div class="mlg-stat-val">${Number(out.estimated_taraz).toLocaleString('fa-IR')}</div><div class="mlg-stat-lbl">تراز تخمینی</div></div>
              <div class="mlg-stat"><div class="mlg-stat-val">${out.score_pct}٪</div><div class="mlg-stat-lbl">${out.correct} از ${out.total} درست</div></div>
            </div>
            <p style="font-size:13px;color:#334155;">${esc(out.level_advice)}</p>
            <div style="margin:10px 0;"><b>مباحث نیازمند تقویت:</b> ${weakHtml}</div>
            ${recHtml ? `<div style="margin-top:12px;"><b>🎓 دوره‌های پیشنهادی مخصوص سطح شما:</b>${recHtml}</div>` : ''}
            <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="mlg-btn" id="mlgPlMakeStory">🎨 ساخت کارت استوری این نتیجه</button>
              <button type="button" class="mlg-btn mlg-btn-amber" id="mlgPlGoArena">⚔️ ورود به دوئل ریاضی</button>
            </div>
          </div>
        `;

        stage.querySelectorAll('.mlg-rec-buy').forEach((b) => {
          b.addEventListener('click', () => {
            document.getElementById('mlgHubBackdrop').classList.remove('open');
            if (window.openMathlabMultiPurchase) window.openMathlabMultiPurchase(b.dataset.cid, 1, 'پیشنهاد اختصاصی بر اساس نتیجه تست تعیین سطح شما');
          });
        });
        stage.querySelector('#mlgPlMakeStory')?.addEventListener('click', () => {
          hubState.tab = 'story';
          renderHubTabs();
          renderHubBody();
        });
        stage.querySelector('#mlgPlGoArena')?.addEventListener('click', () => {
          hubState.tab = 'arena';
          renderHubTabs();
          renderHubBody();
        });
      }

      stopHubTimers();
      hubState.placementTimer = setInterval(() => {
        secLeft -= 1;
        const el = document.getElementById('mlgPlTimer');
        if (el) el.textContent = `⏱ ${Math.max(0, secLeft)} ثانیه`;
        if (secLeft <= 0) submitPlacement();
      }, 1000);

      renderQ();
    });
  }

  // ---- TAB 2: GHOST DUEL 1v1 + MATH ELO + DAILY CHALLENGE & STREAK ----
  async function renderArenaTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:30px;">در حال بارگذاری آرنا Elo و چالش روزانه...</div>`;
    const data = await origFetch('/api/growth/arena/status', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);
    if (!data) { body.innerHTML = `<div class="mlg-card">خطا در ارتباط با سرور.</div>`; return; }

    hubState.elo = data.my_elo;
    const elo = data.my_elo;

    const lbRows = (data.elo_leaderboard || []).slice(0, 8).map((r, i) => `
      <div style="display:flex;justify-content:space-between;padding:7px 10px;border-radius:9px;background:#fff;border:1px solid #e2e8f0;margin-top:6px;font-size:12.5px;">
        <span><b>#${i + 1}</b> ${r.tier?.badge || ''} ${esc(r.display_name)}</span>
        <span><b>${r.rating}</b> Elo • 🔥 ${r.current_streak}</span>
      </div>
    `).join('') || '<div style="font-size:12.5px;color:#64748b;">اولین نفر جدول باش!</div>';

    const dailyRows = (data.daily_leaderboard || []).slice(0, 6).map((r, i) => `
      <div style="display:flex;justify-content:space-between;padding:7px 10px;border-radius:9px;background:#fff;border:1px solid #e2e8f0;margin-top:6px;font-size:12.5px;">
        <span><b>#${i + 1}</b> ${esc(r.display_name)}</span>
        <span>${r.score}/${r.total_questions} درست • ${Math.round((r.total_ms || 0) / 1000)} ثانیه</span>
      </div>
    `).join('') || '<div style="font-size:12.5px;color:#64748b;">امروز هنوز کسی چالش را نزده؛ رکورد اول را بزن!</div>';

    body.innerHTML = `
      ${elo ? `
        <div class="mlg-grid2" style="margin-bottom:12px;">
          <div class="mlg-stat">
            <div class="mlg-stat-val" style="color:${elo.tier?.color || '#2563eb'};">${elo.tier?.badge || '🥉'} ${elo.rating}</div>
            <div class="mlg-stat-lbl">رنک Elo ریاضی (${esc(elo.tier?.name || 'برنزی')})</div>
          </div>
          <div class="mlg-stat">
            <div class="mlg-stat-val" style="color:#ea580c;">🔥 ${elo.current_streak} روز</div>
            <div class="mlg-stat-lbl">زنجیره روزانه (رکورد: ${elo.best_streak})</div>
          </div>
          <div class="mlg-stat">
            <div class="mlg-stat-val" style="color:#059669;">${elo.wins} برد / ${elo.losses} باخت</div>
            <div class="mlg-stat-lbl">آمار دوئل‌های ۱ به ۱</div>
          </div>
        </div>
      ` : `
        <div class="mlg-card" style="background:#fffbeb;border-color:#fcd34d;">
          <b>برای ثبت رنک Elo و رقابت در دوئل، ابتدا وارد حساب کاربری خود شوید.</b>
        </div>
      `}

      <div class="mlg-card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;">
        <div>
          <div style="font-weight:900;font-size:15px;">⚔️ رقابت سرعتی ۵ تست ریاضی</div>
          <div style="font-size:12.5px;color:#64748b;">در «دوئل روح» هم‌زمان با رکورد ثبت‌شده یک رقیب هم‌سطح مسابقه می‌دهی و Elo می‌گیری!</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="mlg-btn" id="mlgStartDuel" ${!elo ? 'disabled' : ''}>⚔️ شروع دوئل ۱ به ۱</button>
          <button type="button" class="mlg-btn mlg-btn-amber" id="mlgStartDaily" ${!elo ? 'disabled' : ''}>${elo?.daily_done_today ? '✅ تکرار چالش امروز' : '🔥 چالش روزانه مثلب'}</button>
        </div>
      </div>

      <div id="mlgArenaStage"></div>

      <div class="mlg-grid2" style="margin-top:12px;">
        <div class="mlg-card">
          <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">🏆 برترین‌های رنک Elo</div>
          ${lbRows}
        </div>
        <div class="mlg-card">
          <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">⚡ لیدربورد چالش امروز (${esc(data.today_key)})</div>
          ${dailyRows}
        </div>
      </div>
    `;

    async function launchArena(mode) {
      stopHubTimers();
      const stage = body.querySelector('#mlgArenaStage');
      stage.innerHTML = `<div class="mlg-card">در حال جستجوی رقیب هم‌سطح و آماده‌سازی سوالات...</div>`;

      const startData = await origFetch('/api/growth/arena/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      }).then((r) => r.json()).catch(() => null);

      if (!startData || !Array.isArray(startData.questions)) {
        stage.innerHTML = `<div class="mlg-card">${esc(startData?.detail || 'خطا در شروع رقابت.')}</div>`;
        return;
      }

      const qs = startData.questions;
      const ghost = startData.ghost;
      const startedAt = Date.now();
      let qIdx = 0;
      const answers = {};
      const timeline = [];

      function updateGhostHud() {
        if (!ghost) return;
        const elapsed = Date.now() - startedAt;
        const ghostAnswered = (ghost.timeline || []).filter((x) => x.t_ms <= elapsed).length;
        const ghostCorrectSoFar = (ghost.timeline || []).filter((x) => x.t_ms <= elapsed && x.ok).length;
        const gBar = document.getElementById('mlgGhostBar');
        const gTxt = document.getElementById('mlgGhostTxt');
        if (gBar) gBar.style.width = `${Math.round((ghostAnswered / qs.length) * 100)}%`;
        if (gTxt) gTxt.textContent = `👻 رقیب: ${ghost.display_name} (${ghost.elo} Elo) — سوال ${ghostAnswered}/${qs.length} (حدود ${ghostCorrectSoFar} درست)`;
      }

      function renderArenaQ() {
        const q = qs[qIdx];
        if (!q) return finishArena();
        const myPct = Math.round((qIdx / qs.length) * 100);
        stage.innerHTML = `
          <div class="mlg-card" style="border-color:#60a5fa;background:#ffffff;">
            ${ghost ? `
              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:12px;">
                <div style="font-size:12px;font-weight:700;color:#475569;" id="mlgGhostTxt">👻 رقیب: ${esc(ghost.display_name)} (${ghost.elo} Elo)</div>
                <div class="mlg-bar-wrap"><div class="mlg-bar-fill" id="mlgGhostBar" style="width:0%;background:#f59e0b;"></div></div>
                <div style="font-size:11.5px;color:#1d4ed8;margin-top:6px;">شما: سوال ${qIdx + 1} از ${qs.length}</div>
                <div class="mlg-bar-wrap"><div class="mlg-bar-fill" style="width:${myPct}%;background:#2563eb;"></div></div>
              </div>
            ` : ''}
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="mlg-pill mlg-pill-blue">${mode === 'daily' ? '🔥 چالش روزانه' : '⚔️ دوئل روح'} • ${esc(q.topic)}</span>
              <span class="mlg-pill" id="mlgArenaClock">⏱ 0s</span>
            </div>
            <div style="font-weight:800;font-size:14.5px;margin:12px 0;">${esc(q.text)}</div>
            <div id="mlgArenaOpts"></div>
          </div>
        `;

        const opts = stage.querySelector('#mlgArenaOpts');
        q.options.forEach((optText, oi) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mlg-opt';
          b.textContent = `${oi + 1}) ${optText}`;
          b.addEventListener('click', () => {
            answers[q.id] = oi;
            timeline.push({ t_ms: Date.now() - startedAt });
            qIdx++;
            renderArenaQ();
          });
          opts.appendChild(b);
        });
        updateGhostHud();
      }

      async function finishArena() {
        stopHubTimers();
        const totalMs = Date.now() - startedAt;
        stage.innerHTML = `<div class="mlg-card">در حال محاسبه نتیجه و بروزرسانی رنک Elo...</div>`;

        const fin = await origFetch('/api/growth/arena/finish', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            question_ids: qs.map((q) => q.id),
            answers,
            timeline,
            total_ms: totalMs,
            ghost_score: ghost ? ghost.score : -1,
            ghost_elo: ghost ? ghost.elo : 1200,
            ghost_ms: ghost ? ghost.total_ms : 60000,
          }),
        }).then((r) => r.json()).catch(() => null);

        if (!fin) { stage.innerHTML = `<div class="mlg-card">خطا در ثبت نتیجه.</div>`; return; }

        const deltaSign = fin.elo_delta >= 0 ? `+${fin.elo_delta}` : String(fin.elo_delta);
        const outcomeLabel =
          fin.outcome === 'win' ? '🏆 پیروزی در دوئل!' :
          fin.outcome === 'loss' ? '💪 باخت نزدیک — راند بعدی جبران کن!' :
          fin.outcome === 'draw' ? '🤝 تساوی نفس‌گیر!' : '🔥 چالش روزانه تکمیل شد!';

        window.__mlLastStoryPayload = {
          title: mode === 'daily' ? 'چالش روزانه ریاضی مثلب' : 'دوئل ۱ به ۱ ریاضی مثلب',
          studentName: hubState.user?.full_name || 'قهرمان مثلب',
          heroLabel: 'رنک جدید Elo ریاضی',
          heroValue: `${fin.tier?.badge || ''} ${fin.new_rating}`,
          percentage: Math.round((fin.score / Math.max(1, fin.total)) * 100),
          badgeText: `🔥 ${fin.current_streak} روز`,
          rankText: `${outcomeLabel} (${deltaSign} Elo)`,
          subtitle: `${fin.score} از ${fin.total} درست در ${Math.round(fin.total_ms / 1000)} ثانیه`,
        };

        stage.innerHTML = `
          <div class="mlg-card" style="background:#ecfdf5;border-color:#6ee7b7;">
            <div style="font-weight:900;font-size:16px;color:#065f46;">${outcomeLabel}</div>
            <div class="mlg-grid2" style="margin:10px 0;">
              <div class="mlg-stat"><div class="mlg-stat-val">${fin.score}/${fin.total}</div><div class="mlg-stat-lbl">امتیاز شما (${Math.round(fin.total_ms / 1000)} ثانیه)</div></div>
              <div class="mlg-stat"><div class="mlg-stat-val">${fin.new_rating} (${deltaSign})</div><div class="mlg-stat-lbl">رنک Elo جدید • ${esc(fin.tier?.name || '')}</div></div>
            </div>
            ${ghost ? `<div style="font-size:12.5px;color:#475569;margin-bottom:8px;">👻 رکورد رقیب (${esc(ghost.display_name)}): ${ghost.score}/${fin.total} در ${Math.round(ghost.total_ms / 1000)} ثانیه</div>` : ''}
            <div style="font-size:12px;color:#047857;margin-bottom:10px;">✨ سوالات غلط این راند خودکار به «دفترچه غلط هوشمند» اضافه شدند!</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="mlg-btn" id="mlgArStory">🎨 کارت استوری این راند</button>
              <button type="button" class="mlg-btn mlg-btn-green" id="mlgArAgain">⚔️ راند بعدی</button>
            </div>
          </div>
        `;

        stage.querySelector('#mlgArStory')?.addEventListener('click', () => {
          hubState.tab = 'story';
          renderHubTabs();
          renderHubBody();
        });
        stage.querySelector('#mlgArAgain')?.addEventListener('click', () => renderArenaTab(body));
      }

      hubState.arenaTimer = setInterval(() => {
        const el = document.getElementById('mlgArenaClock');
        if (el) el.textContent = `⏱ ${Math.floor((Date.now() - startedAt) / 1000)}s`;
        updateGhostHud();
      }, 500);

      renderArenaQ();
    }

    body.querySelector('#mlgStartDuel')?.addEventListener('click', () => launchArena('duel'));
    body.querySelector('#mlgStartDaily')?.addEventListener('click', () => launchArena('daily'));
  }

  // ---- TAB 3: SMART MISTAKE NOTEBOOK (SPACED REPETITION) ----
  async function renderMistakesTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:30px;">در حال بارگذاری دفترچه غلط هوشمند...</div>`;
    const res = await origFetch('/api/growth/mistakes', { credentials: 'same-origin' });
    if (res.status === 401) {
      body.innerHTML = `<div class="mlg-card" style="background:#fffbeb;border-color:#fcd34d;">برای استفاده از دفترچه غلط هوشمند و مرور فاصله‌دار، ابتدا وارد حساب کاربری خود شوید.</div>`;
      return;
    }
    const data = await res.json().catch(() => ({ items: [], counts: {} }));
    const items = data.items || [];
    const counts = data.counts || { due_today: 0, active: 0, mastered: 0 };
    const ERROR_TAGS = ['بی‌دقتی محاسباتی', 'کمبود زمان', 'فراموشی فرمول', 'دام تستی'];

    body.innerHTML = `
      <div class="mlg-grid2" style="margin-bottom:12px;">
        <div class="mlg-stat"><div class="mlg-stat-val" style="color:#dc2626;">${counts.due_today || 0}</div><div class="mlg-stat-lbl">آماده مرور امروز</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val" style="color:#2563eb;">${counts.active || 0}</div><div class="mlg-stat-lbl">در حال تثبیت</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val" style="color:#059669;">${counts.mastered || 0}</div><div class="mlg-stat-lbl">مسلط شده (بسته‌شده)</div></div>
      </div>

      <div class="mlg-card" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
        <div style="font-size:12.5px;color:#334155;">هر سوال غلط با ۳ پاسخ درست در روزهای جداگانه (فاصله ۲ و ۵ روز) کاملاً تسلط پیدا می‌کند.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="mlg-btn mlg-btn-outline" id="mlgSyncMistakes">🔄 همگام‌سازی از آزمون‌ها</button>
          <button type="button" class="mlg-btn mlg-btn-green" id="mlgReviewDueBtn" ${counts.active === 0 ? 'disabled' : ''}>🧠 شروع مرور هوشمند</button>
        </div>
      </div>

      <div id="mlgMistakeStage"></div>
      <div id="mlgMistakeList"></div>
    `;

    body.querySelector('#mlgSyncMistakes').addEventListener('click', async (e) => {
      e.target.disabled = true;
      e.target.textContent = 'در حال استخراج غلط‌ها...';
      await origFetch('/api/growth/mistakes/sync', { method: 'POST', credentials: 'same-origin' });
      renderMistakesTab(body);
    });

    const listWrap = body.querySelector('#mlgMistakeList');
    if (!items.length) {
      listWrap.innerHTML = `<div class="mlg-card">هنوز سوال غلطی ثبت نشده است؛ دکمه «همگام‌سازی از آزمون‌ها» را بزنید یا یک دوئل/آزمون شرکت کنید.</div>`;
    } else {
      for (const it of items.slice(0, 25)) {
        const card = document.createElement('div');
        card.className = 'mlg-card';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="mlg-pill mlg-pill-blue">${esc(it.topic)}</span>
            <span class="mlg-pill ${it.mastered ? 'mlg-pill-green' : it.is_due ? 'mlg-pill-red' : 'mlg-pill-amber'}">
              ${it.mastered ? '✅ مسلط شدی' : it.is_due ? '🔔 آماده مرور امروز' : `تسلط ${it.streak_correct}/3`}
            </span>
          </div>
          <div style="font-weight:700;font-size:13.5px;margin:8px 0;">${esc(it.question_text)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:11.5px;color:#64748b;">علت خطا:</span>
            ${ERROR_TAGS.map((tg) => `<button type="button" class="mlg-sbtn mlg-tag-btn" data-id="${esc(it.id)}" data-tag="${esc(tg)}" style="color:${it.reason_tag === tg ? '#fff' : '#334155'};background:${it.reason_tag === tg ? '#2563eb' : '#e2e8f0'};border:none;">${esc(tg)}</button>`).join('')}
          </div>
        `;
        listWrap.appendChild(card);
      }

      listWrap.querySelectorAll('.mlg-tag-btn').forEach((tb) => {
        tb.addEventListener('click', async () => {
          await origFetch('/api/growth/mistakes/tag', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: tb.dataset.id, reason_tag: tb.dataset.tag }),
          });
          renderMistakesTab(body);
        });
      });
    }

    body.querySelector('#mlgReviewDueBtn')?.addEventListener('click', () => {
      const queue = items.filter((i) => i.is_due);
      const activeQueue = queue.length ? queue : items.filter((i) => !i.mastered);
      let rIdx = 0;
      const stage = body.querySelector('#mlgMistakeStage');

      function showNextReview() {
        const q = activeQueue[rIdx];
        if (!q) {
          stage.innerHTML = `<div class="mlg-card" style="background:#ecfdf5;border-color:#6ee7b7;"><b>🎉 مرور امروز تمام شد! حافظه بلندمدتت قوی‌تر شد.</b></div>`;
          setTimeout(() => renderMistakesTab(body), 1400);
          return;
        }
        stage.innerHTML = `
          <div class="mlg-card" style="background:#ffffff;border:2px solid #2563eb;">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
              <span class="mlg-pill mlg-pill-blue">مرور ${rIdx + 1} از ${activeQueue.length} • ${esc(q.topic)}</span>
              ${q.reason_tag ? `<span class="mlg-pill mlg-pill-amber">تگ: ${esc(q.reason_tag)}</span>` : ''}
            </div>
            <div style="font-weight:800;font-size:14.5px;margin-bottom:10px;">${esc(q.question_text)}</div>
            <div id="mlgRevOpts"></div>
            <div id="mlgRevFb" style="margin-top:10px;font-size:13px;"></div>
          </div>
        `;
        const optsDiv = stage.querySelector('#mlgRevOpts');
        const fb = stage.querySelector('#mlgRevFb');
        (q.options || []).forEach((opt, oi) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mlg-opt';
          b.textContent = `${oi + 1}) ${opt}`;
          b.addEventListener('click', async () => {
            optsDiv.querySelectorAll('button').forEach((x) => { x.disabled = true; });
            const right = oi === q.correct_index;
            b.classList.add(right ? 'right' : 'wrong');
            if (!right && optsDiv.children[q.correct_index]) optsDiv.children[q.correct_index].classList.add('right');
            const rv = await origFetch('/api/growth/mistakes/review', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: q.id, is_correct: right }),
            }).then((r) => r.json()).catch(() => ({}));

            fb.innerHTML = `
              <div style="font-weight:800;color:${right ? '#065f46' : '#991b1b'};">
                ${right ? (rv.mastered ? '🏆 عالی! این سوال کاملاً تثبیت و بسته شد.' : `✅ درست! مرور بعدی: ${rv.next_review_days} روز دیگر`) : '❌ اشکالی نداره — فردا دوباره میاد تو مرور امروز.'}
              </div>
              ${q.explanation ? `<div style="margin-top:4px;color:#334155;">${esc(q.explanation)}</div>` : ''}
              <button type="button" class="mlg-btn" id="mlgRevNext" style="margin-top:10px;">سوال بعدی ←</button>
            `;
            fb.querySelector('#mlgRevNext').addEventListener('click', () => { rIdx++; showNextReview(); });
          });
          optsDiv.appendChild(b);
        });
      }
      showNextReview();
    });
  }

  // ---- TAB 4: REFERRAL SYSTEM + CREDIT WALLET ----
  async function renderReferralTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:30px;">در حال بارگذاری کیف پول و لینک دعوت...</div>`;
    const res = await origFetch('/api/growth/referral/me', { credentials: 'same-origin' });
    if (res.status === 401) {
      body.innerHTML = `<div class="mlg-card" style="background:#fffbeb;border-color:#fcd34d;">برای دریافت لینک دعوت اختصاصی و مشاهده کیف پول اعتباری، ابتدا وارد حساب کاربری شوید.</div>`;
      return;
    }
    const data = await res.json().catch(() => null);
    if (!data) { body.innerHTML = `<div class="mlg-card">خطا در دریافت اطلاعات.</div>`; return; }

    const txs = (data.transactions || []).map((tx) => `
      <div style="display:flex;justify-content:space-between;padding:8px 10px;border-radius:9px;background:#fff;border:1px solid #e2e8f0;margin-top:6px;font-size:12.5px;">
        <span>${esc(tx.description || tx.type)}</span>
        <b style="color:${tx.amount_toman >= 0 ? '#059669' : '#dc2626'};direction:ltr;">${tx.amount_toman >= 0 ? '+' : ''}${Number(tx.amount_toman).toLocaleString('fa-IR')} تومان</b>
      </div>
    `).join('') || '<div style="font-size:12.5px;color:#64748b;">هنوز تراکنشی ثبت نشده است.</div>';

    body.innerHTML = `
      <div class="mlg-grid2" style="margin-bottom:12px;">
        <div class="mlg-stat"><div class="mlg-stat-val" style="color:#059669;">${fmtToman(data.wallet?.balance_toman || 0)}</div><div class="mlg-stat-lbl">موجودی کیف پول (قابل خرج در خرید دوره)</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val">${data.invited_count || 0} نفر</div><div class="mlg-stat-lbl">دوستان دعوت‌شده</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val" style="color:#d97706;">${fmtToman(data.wallet?.total_earned_toman || 0)}</div><div class="mlg-stat-lbl">کل پاداش دریافتی</div></div>
      </div>

      <div class="mlg-card" style="background:#eff6ff;border-color:#93c5fd;">
        <div style="font-weight:900;font-size:14.5px;color:#1e3a8a;margin-bottom:6px;">🎁 دوستانت را دعوت کن، ۱۰٪ پاداش نقدی کیف پول بگیر!</div>
        <p style="font-size:12.5px;color:#334155;margin:0 0 10px;">هر دوستی با لینک تو ثبت‌نام کند، روی اولین خریدش <b>۱۰٪ تخفیف خودکار</b> می‌گیرد و <b>۱۰٪ مبلغ خریدش</b> هم مستقیم به کیف پول تو اضافه می‌شود.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="mlgRefLinkInp" class="mlg-input" type="text" readonly dir="ltr" value="${esc(data.invite_url)}" style="flex:1;min-width:200px;" />
          <button type="button" class="mlg-btn" id="mlgCopyRefLink">📋 کپی لینک دعوت</button>
        </div>
        <div style="font-size:12px;color:#475569;margin-top:8px;">کد معرف اختصاصی شما: <b dir="ltr">${esc(data.referral_code)}</b></div>
      </div>

      ${!data.referred_by_linked ? `
        <div class="mlg-card">
          <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">کد معرف از دوستت داری؟</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="mlgClaimRefInp" class="mlg-input" type="text" dir="ltr" placeholder="مثلاً MLAB12" value="${esc(localStorage.getItem('ml_pending_ref') || '')}" style="flex:1;min-width:160px;" />
            <button type="button" class="mlg-btn mlg-btn-green" id="mlgClaimRefBtn">ثبت کد معرف (۱۰٪ تخفیف)</button>
          </div>
          <div id="mlgClaimMsg" style="font-size:12.5px;margin-top:8px;"></div>
        </div>
      ` : ''}

      <div class="mlg-card">
        <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">💳 تاریخچه تراکنش‌های کیف پول</div>
        ${txs}
      </div>
    `;

    body.querySelector('#mlgCopyRefLink')?.addEventListener('click', (e) => {
      try { navigator.clipboard.writeText(data.invite_url); } catch (_) {}
      e.target.textContent = 'کپی شد ✓';
      setTimeout(() => { e.target.textContent = '📋 کپی لینک دعوت'; }, 1500);
    });

    body.querySelector('#mlgClaimRefBtn')?.addEventListener('click', async () => {
      const code = body.querySelector('#mlgClaimRefInp').value.trim();
      const msg = body.querySelector('#mlgClaimMsg');
      const r = await origFetch('/api/growth/referral/claim', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref_code: code }),
      });
      const d = await r.json().catch(() => ({}));
      msg.style.color = r.ok ? '#065f46' : '#dc2626';
      msg.textContent = d.message || d.detail || '';
      if (r.ok) setTimeout(() => renderReferralTab(body), 1200);
    });
  }

  // ---- TAB 5: STORY RANK CARD + TIME-TRAP HEATMAP + PUSH NOTIFICATIONS ----
  function renderStoryCardPreview(payload) {
    const canvas = document.getElementById('mlgStoryCanvas');
    if (!canvas) return;
    drawStoryCard(canvas, payload);
    lastStoryCanvas = canvas;
  }

  async function renderStoryAndTrapsTab(body) {
    const defaultPayload = window.__mlLastStoryPayload || {
      title: 'پیشرفت ریاضی کنکور من',
      studentName: hubState.user?.full_name || 'دانش‌آموز آکادمی مثلب',
      heroLabel: hubState.elo ? 'رنک Elo ریاضی' : 'تراز هدف کنکور',
      heroValue: hubState.elo ? `${hubState.elo.tier?.badge || ''} ${hubState.elo.rating}` : '۷٬۵۰۰',
      percentage: 82,
      badgeText: hubState.elo ? `🔥 ${hubState.elo.current_streak} روز` : '🎯 مثلب',
      rankText: 'تمرین هوشمند ریاضی در mathlabb.website',
      subtitle: 'دوئل، دفترچه غلط و آزمون‌های استاندارد کنکور',
    };

    let trapsHtml = '<div style="font-size:12.5px;color:#64748b;">پس از شرکت در آزمون‌های آنلاین، نقشه تله‌های زمانی شما اینجا نمایش داده می‌شود.</div>';
    try {
      const trRes = await origFetch('/api/growth/time-traps', { credentials: 'same-origin' });
      if (trRes.ok) {
        const td = await trRes.json();
        if (td.reports && td.reports.length) {
          const latest = td.reports[0];
          trapsHtml = `
            <div style="font-size:12.5px;margin-bottom:8px;"><b>آخرین آزمون:</b> ${esc(latest.exam_title)} (میانگین هر سوال: ${latest.summary?.avg_per_q || 0} ثانیه)</div>
            ${(latest.traps || []).map((t) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:9px;background:${t.is_time_trap ? '#fef2f2' : '#fff'};border:1px solid ${t.is_time_trap ? '#fca5a5' : '#e2e8f0'};margin-top:6px;font-size:12.5px;">
                <span><b>${esc(t.topic)}</b> ${t.is_time_trap ? '<span class="mlg-pill mlg-pill-red">⚠️ تله زمانی!</span>' : '<span class="mlg-pill mlg-pill-green">ایمن</span>'}</span>
                <span>میانگین ${t.avg_seconds}ث | غلط: ${t.wrong_count} | درست: ${t.correct_count}</span>
              </div>
            `).join('')}
          `;
        }
      }
    } catch (_) {}

    body.innerHTML = `
      <div class="mlg-card">
        <div style="font-weight:900;font-size:14.5px;margin-bottom:8px;">⏱ نقشه «تله‌های زمانی» کارنامه</div>
        <p style="font-size:12px;color:#64748b;margin:0 0 8px;">مباحثی که رویشان زمان زیاد گذاشته‌اید اما در نهایت غلط زده‌اید به رنگ قرمز مشخص می‌شوند:</p>
        ${trapsHtml}
      </div>

      <div class="mlg-card">
        <div style="font-weight:900;font-size:14.5px;margin-bottom:8px;">🔔 اعلان‌های هوشمند PWA (موبایل و دسکتاپ)</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span style="font-size:12.5px;color:#475569;">اطلاع‌رسانی شروع آزمون، چالش روزانه و جزوه‌های جدید حتی وقتی مرورگر بسته است.</span>
          <button type="button" class="mlg-btn mlg-btn-amber" id="mlgEnablePushBtn">🔔 فعال‌سازی اعلان‌ها</button>
        </div>
        <div id="mlgPushMsg" style="font-size:12px;margin-top:6px;"></div>
      </div>

      <div class="mlg-card">
        <div style="font-weight:900;font-size:14.5px;margin-bottom:8px;">🎨 ساخت کارت کارنامه استوری‌سایز (1080×1920)</div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;">
          <canvas id="mlgStoryCanvas" style="width:190px;height:338px;border-radius:14px;border:1px solid #cbd5e1;box-shadow:0 10px 24px rgba(0,0,0,0.12);"></canvas>
          <div style="flex:1;min-width:200px;">
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">نام روی کارت</label>
            <input id="mlgStName" class="mlg-input" value="${esc(defaultPayload.studentName)}" />
            <label style="font-size:12px;font-weight:700;display:block;margin:8px 0 4px;">عنوان کارت</label>
            <input id="mlgStTitle" class="mlg-input" value="${esc(defaultPayload.title)}" />
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
              <button type="button" class="mlg-btn mlg-btn-outline" id="mlgStRefresh">🔄 بروزرسانی تصویر</button>
              <button type="button" class="mlg-btn mlg-btn-green" id="mlgStDownload">⬇️ دانلود PNG استوری</button>
              <button type="button" class="mlg-btn" id="mlgStShare">📤 اشتراک‌گذاری</button>
            </div>
          </div>
        </div>
      </div>
    `;

    renderStoryCardPreview(defaultPayload);

    body.querySelector('#mlgStRefresh').addEventListener('click', () => {
      defaultPayload.studentName = body.querySelector('#mlgStName').value.trim() || 'دانش‌آموز مثلب';
      defaultPayload.title = body.querySelector('#mlgStTitle').value.trim() || 'کارنامه مثلب';
      renderStoryCardPreview(defaultPayload);
    });

    body.querySelector('#mlgStDownload').addEventListener('click', () => {
      if (!lastStoryCanvas) return;
      const a = document.createElement('a');
      a.download = `mathlab-story-${Date.now()}.png`;
      a.href = lastStoryCanvas.toDataURL('image/png');
      a.click();
    });

    body.querySelector('#mlgStShare').addEventListener('click', async () => {
      if (!lastStoryCanvas) return;
      lastStoryCanvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], 'mathlab-story.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: 'کارنامه مثلب', text: 'نتیجه ریاضی کنکور من در mathlabb.website' }); } catch (_) {}
        } else {
          const a = document.createElement('a');
          a.download = 'mathlab-story.png';
          a.href = URL.createObjectURL(blob);
          a.click();
        }
      }, 'image/png');
    });

    body.querySelector('#mlgEnablePushBtn').addEventListener('click', async () => {
      const msg = body.querySelector('#mlgPushMsg');
      if (!('Notification' in window)) {
        msg.style.color = '#dc2626';
        msg.textContent = 'مرورگر شما از اعلان وب پشتیبانی نمی‌کند (در آیفون ابتدا سایت را Add to Home Screen کنید).';
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        msg.style.color = '#dc2626';
        msg.textContent = 'اجازه ارسال اعلان رد شد.';
        return;
      }
      try {
        const cfg = await origFetch('/api/growth/push/config').then((r) => r.json()).catch(() => ({}));
        const reg = await navigator.serviceWorker?.ready;
        if (reg && cfg.vapid_public_key && reg.pushManager) {
          const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(cfg.vapid_public_key),
          });
          await origFetch('/api/growth/push/subscribe', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sub.toJSON()),
          });
        }
        msg.style.color = '#065f46';
        msg.textContent = '✅ اعلان‌های مثلب روی این دستگاه فعال شد!';
      } catch (e) {
        msg.style.color = '#065f46';
        msg.textContent = '✅ مجوز اعلان مرورگر فعال شد.';
      }
    });
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  // ---- TAB 6: ADMIN VIDEO CHECKPOINTS & WEEKLY TELEGRAM REPORT ----
  async function renderAdminTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:30px;">در حال بارگذاری ابزارهای مدیریتی v9...</div>`;
    const [ov, cps, vids] = await Promise.all([
      origFetch('/api/admin/growth/overview', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({})),
      origFetch('/api/admin/growth/video-checkpoints', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ checkpoints: [] })),
      origFetch('/api/vault/videos', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ videos: [] })),
    ]);

    const videoOptions = (vids.videos || []).map((v) => `<option value="${esc(v.id)}">${esc(v.title)} (${esc(v.topic)})</option>`).join('');
    const cpRows = (cps.checkpoints || []).map((cp) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#fff;border:1px solid #e2e8f0;border-radius:9px;margin-top:6px;font-size:12.5px;">
        <div><b>ثانیه ${cp.time_seconds}</b> • ${esc(cp.question_text).slice(0, 65)}</div>
        <button type="button" class="mlg-sbtn mlg-del-cp" data-id="${esc(cp.id)}" style="background:#dc2626;border:none;">حذف</button>
      </div>
    `).join('') || '<div style="font-size:12px;color:#64748b;">هنوز ایستگاه تعاملی ویدیو تعریف نشده است.</div>';

    body.innerHTML = `
      <div class="mlg-grid2" style="margin-bottom:12px;">
        <div class="mlg-stat"><div class="mlg-stat-val">${ov.arena_players || 0}</div><div class="mlg-stat-lbl">بازیکن Elo</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val">${ov.mistake_items || 0}</div><div class="mlg-stat-lbl">سوال در دفترچه غلط</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val">${ov.placement_tests || 0}</div><div class="mlg-stat-lbl">تست تعیین سطح</div></div>
        <div class="mlg-stat"><div class="mlg-stat-val">${ov.referred_students || 0}</div><div class="mlg-stat-lbl">ثبت‌نام با دعوت</div></div>
      </div>

      <div class="mlg-card" style="background:#eff6ff;border-color:#93c5fd;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:800;font-size:14px;">📨 گزارش هفتگی خودکار تلگرام</div>
            <div style="font-size:12px;color:#475569;">با Cron کلادفلر هر پنج‌شنبه ارسال می‌شود؛ با این دکمه الان دستی ارسال/تست کن:</div>
          </div>
          <button type="button" class="mlg-btn" id="mlgSendWeeklyBtn">ارسال فوری گزارش هفتگی</button>
        </div>
        <div id="mlgWeeklyMsg" style="font-size:12.5px;margin-top:6px;"></div>
      </div>

      <div class="mlg-card">
        <div style="font-weight:800;font-size:14px;margin-bottom:8px;">⏸ افزودن ایستگاه توقف تعاملی به ویدیو (Video Checkpoint)</div>
        ${videoOptions ? `<select id="mlgCpVidSel" class="mlg-input" style="margin-bottom:8px;">${videoOptions}</select>` : ''}
        <input id="mlgCpVidManual" class="mlg-input" placeholder="یا شناسه ویدیو (video_id) را دستی وارد کنید" style="margin-bottom:8px;" />
        <input id="mlgCpSec" class="mlg-input" type="number" min="1" placeholder="زمان توقف به ثانیه (مثلاً 120 برای دقیقه ۲)" style="margin-bottom:8px;" />
        <input id="mlgCpQ" class="mlg-input" placeholder="صورت سوال تستی وسط ویدیو" style="margin-bottom:8px;" />
        <div class="mlg-grid2" style="margin-bottom:8px;">
          <input id="mlgCpO0" class="mlg-input" placeholder="گزینه ۱" />
          <input id="mlgCpO1" class="mlg-input" placeholder="گزینه ۲" />
          <input id="mlgCpO2" class="mlg-input" placeholder="گزینه ۳" />
          <input id="mlgCpO3" class="mlg-input" placeholder="گزینه ۴" />
        </div>
        <select id="mlgCpAns" class="mlg-input" style="margin-bottom:8px;">
          <option value="0">پاسخ صحیح: گزینه ۱</option>
          <option value="1">پاسخ صحیح: گزینه ۲</option>
          <option value="2">پاسخ صحیح: گزینه ۳</option>
          <option value="3">پاسخ صحیح: گزینه ۴</option>
        </select>
        <input id="mlgCpExp" class="mlg-input" placeholder="توضیح کوتاه پاسخ (اختیاری)" style="margin-bottom:10px;" />
        <button type="button" class="mlg-btn mlg-btn-green" id="mlgAddCpBtn">➕ ثبت ایستگاه تعاملی</button>
        <div id="mlgCpMsg" style="font-size:12.5px;margin-top:6px;"></div>
        <div style="margin-top:12px;">${cpRows}</div>
      </div>
    `;

    body.querySelector('#mlgSendWeeklyBtn').addEventListener('click', async (e) => {
      e.target.disabled = true;
      const msg = body.querySelector('#mlgWeeklyMsg');
      msg.textContent = 'در حال ارسال گزارش به دانش‌آموزان متصل به ربات تلگرام...';
      const r = await origFetch('/api/admin/growth/send-weekly-reports', { method: 'POST', credentials: 'same-origin' }).then((x) => x.json()).catch(() => ({}));
      msg.textContent = `ارسال شد: ${r.sent || 0} موفق | ${r.failed || 0} ناموفق (از کل ${r.total || 0} دانش‌آموز متصل)`;
      e.target.disabled = false;
    });

    body.querySelector('#mlgAddCpBtn').addEventListener('click', async () => {
      const vid = body.querySelector('#mlgCpVidManual').value.trim() || body.querySelector('#mlgCpVidSel')?.value || '';
      const payload = {
        video_id: vid,
        time_seconds: Number(body.querySelector('#mlgCpSec').value || 0),
        question_text: body.querySelector('#mlgCpQ').value.trim(),
        options: [
          body.querySelector('#mlgCpO0').value.trim(),
          body.querySelector('#mlgCpO1').value.trim(),
          body.querySelector('#mlgCpO2').value.trim(),
          body.querySelector('#mlgCpO3').value.trim(),
        ],
        correct_index: Number(body.querySelector('#mlgCpAns').value || 0),
        explanation: body.querySelector('#mlgCpExp').value.trim(),
      };
      const r = await origFetch('/api/admin/growth/video-checkpoints', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => ({}));
      const msg = body.querySelector('#mlgCpMsg');
      msg.style.color = r.ok ? '#065f46' : '#dc2626';
      msg.textContent = r.ok ? '✅ ایستگاه تعاملی ویدیو ذخیره شد!' : (d.detail || 'خطا در ثبت.');
      if (r.ok) setTimeout(() => renderAdminTab(body), 800);
    });

    body.querySelectorAll('.mlg-del-cp').forEach((b) => {
      b.addEventListener('click', async () => {
        await origFetch(`/api/admin/growth/video-checkpoints/${encodeURIComponent(b.dataset.id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        });
        renderAdminTab(body);
      });
    });
  }

  // --------------------------------------------------------------------------
  // 6. Floating Dock + Non-Intrusive Homepage Placement Test Banner
  // --------------------------------------------------------------------------
  function mountDockAndBanner() {
    if (!document.getElementById('mlgDock')) {
      const dock = document.createElement('div');
      dock.id = 'mlgDock';
      dock.className = 'mlg-dock';
      dock.innerHTML = `
        <button type="button" class="mlg-fab mlg-fab-scratch" id="mlgDockScratch">✏️ چرک‌نویس</button>
        <button type="button" class="mlg-fab" id="mlgDockHub">🚀 آرنا، دفترچه غلط و تعیین سطح</button>
      `;
      document.body.appendChild(dock);
      dock.querySelector('#mlgDockScratch').addEventListener('click', () => window.toggleMathlabScratchpad && window.toggleMathlabScratchpad());
      dock.querySelector('#mlgDockHub').addEventListener('click', () => openHub('placement'));
    }

    // Inject compact 2-Minute Placement Test banner above courses grid if storefront is visible
    if (!document.getElementById('mlgPlacementBanner')) {
      const searchInp = document.querySelector('input[placeholder*="جستجوی نام دوره"], input[placeholder*="دوره"]');
      const anchor = searchInp ? searchInp.closest('div, section') : null;
      if (anchor && anchor.parentElement) {
        const banner = document.createElement('div');
        banner.id = 'mlgPlacementBanner';
        banner.className = 'mlg-banner';
        banner.innerHTML = `
          <div>
            <div style="font-weight:900;font-size:15px;">🎯 سطح ریاضی کنکورت چنده؟ تست تعیین سطح ۲ دقیقه‌ای رایگان!</div>
            <div style="font-size:12.5px;opacity:.9;margin-top:3px;">بدون ثبت‌نام سطح دقیق، نقاط ضعف، دوره مناسب + دوئل Elo و کارت کارنامه استوری بگیر</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="mlg-banner-btn" id="mlgBanPlace">شروع تست ۲ دقیقه‌ای</button>
            <button type="button" class="mlg-banner-btn-ghost" id="mlgBanArena">⚔️ دوئل & چالش روزانه</button>
          </div>
        `;
        anchor.insertAdjacentElement('beforebegin', banner);
        banner.querySelector('#mlgBanPlace').addEventListener('click', () => openHub('placement'));
        banner.querySelector('#mlgBanArena').addEventListener('click', () => openHub('arena'));
      }
    }
  }

  async function detectRoles() {
    const [meRes, admRes] = await Promise.all([
      origFetch('/api/account/me', { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : null).catch(() => null),
      origFetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : null).catch(() => null),
    ]);
    if (meRes?.authenticated) hubState.user = meRes.user;
    if (admRes?.authenticated) hubState.isAdmin = true;
  }

  function init() {
    injectCss();
    initScratchpad();
    initVideoCheckpoints();
    buildHubModal();
    mountDockAndBanner();
    detectRoles();

    const obs = new MutationObserver(() => mountDockAndBanner());
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
