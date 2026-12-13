/**
 * ============================================================================
 * MATHLAB v10.0 — Signature Learning, Graph Lab, Adaptive CAT,
 *                 Final Exam Rubric, Live Study Hall & 100% Offline PWA UI
 * ============================================================================
 * Loaded automatically by otp_ui.js v10.0 (Zero extra tags needed in index.html).
 * Zero external CDN dependencies -> works 100% offline in Iran!
 */
(function () {
  if (window.__mlSignatureSuiteLoaded) return;
  window.__mlSignatureSuiteLoaded = true;

  const CSS = `
    .mls-fab {
      display: inline-flex; align-items: center; gap: 8px; padding: 10px 15px;
      border-radius: 999px; border: none; cursor: pointer; font-family: inherit;
      font-size: 13px; font-weight: 800; color: #ffffff;
      background: linear-gradient(135deg, #059669 0%, #0d9488 100%);
      box-shadow: 0 12px 28px rgba(5, 150, 105, 0.34); transition: transform .15s;
    }
    .mls-fab:hover { transform: translateY(-2px); }
    .mls-backdrop {
      position: fixed; inset: 0; z-index: 999992; background: rgba(15, 23, 42, 0.68);
      backdrop-filter: blur(5px); display: none; align-items: center; justify-content: center;
      padding: 12px; direction: rtl; font-family: inherit;
    }
    .mls-backdrop.open { display: flex; }
    .mls-modal {
      width: 100%; max-width: 860px; max-height: 93vh; background: #ffffff; color: #0f172a;
      border-radius: 20px; overflow: hidden; display: flex; flex-direction: column;
      box-shadow: 0 28px 75px rgba(15, 23, 42, 0.36); border: 1px solid #e2e8f0;
    }
    .mls-head {
      padding: 15px 20px; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      color: #ffffff; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    }
    .mls-head h3 { margin: 0; font-size: 16px; font-weight: 800; }
    .mls-close {
      width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1); color: #ffffff; font-size: 20px; cursor: pointer;
    }
    .mls-tabs {
      display: flex; overflow-x: auto; gap: 6px; padding: 10px 14px;
      background: #f8fafc; border-bottom: 1px solid #e2e8f0;
    }
    .mls-tab {
      white-space: nowrap; padding: 8px 13px; border-radius: 10px; border: 1px solid #e2e8f0;
      background: #ffffff; color: #334155; font-size: 12.5px; font-weight: 700;
      cursor: pointer; font-family: inherit;
    }
    .mls-tab.active { background: #059669; color: #ffffff; border-color: #059669; }
    .mls-body { padding: 18px 20px; overflow-y: auto; flex: 1; line-height: 1.7; }
    .mls-card {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px;
      padding: 14px 16px; margin-bottom: 12px;
    }
    .mls-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
    .mls-stat {
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 11px; text-align: center;
    }
    .mls-stat-val { font-size: 19px; font-weight: 900; color: #047857; }
    .mls-stat-lbl { font-size: 11.5px; color: #64748b; margin-top: 2px; }
    .mls-btn {
      padding: 9px 14px; border-radius: 11px; border: none; background: #059669;
      color: #ffffff; font-weight: 700; font-size: 13px; cursor: pointer; font-family: inherit;
    }
    .mls-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .mls-btn-blue { background: #2563eb; }
    .mls-btn-amber { background: #d97706; }
    .mls-btn-red { background: #dc2626; }
    .mls-btn-slate { background: #334155; }
    .mls-btn-outline { background: #ffffff; color: #047857; border: 1.5px solid #6ee7b7; }
    .mls-input {
      width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px;
      border: 1.5px solid #cbd5e1; font-size: 13.5px; background: #ffffff; font-family: inherit;
    }
    .mls-opt {
      display: block; width: 100%; text-align: right; padding: 11px 14px; margin-top: 8px;
      border-radius: 11px; border: 1.5px solid #cbd5e1; background: #ffffff; color: #0f172a;
      font-size: 13.5px; font-weight: 600; cursor: pointer; font-family: inherit;
    }
    .mls-opt:hover { border-color: #059669; background: #ecfdf5; }
    .mls-opt.right { border-color: #10b981; background: #dcfce7; color: #065f46; }
    .mls-opt.wrong { border-color: #ef4444; background: #fee2e2; color: #991b1b; }
    .mls-pill {
      display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11.5px;
      font-weight: 700; background: #e2e8f0; color: #334155;
    }
    .mls-pill-green { background: #dcfce7; color: #166534; }
    .mls-pill-blue { background: #dbeafe; color: #1e40af; }
    .mls-pill-red { background: #fee2e2; color: #991b1b; }
    .mls-pill-amber { background: #fef3c7; color: #92400e; }

    /* Skill Tree SVG */
    .mls-tree-wrap {
      width: 100%; overflow-x: auto; background: #ffffff; border: 1px solid #cbd5e1;
      border-radius: 14px; padding: 8px; box-sizing: border-box;
    }
    .mls-node { cursor: pointer; transition: opacity .15s; }
    .mls-node:hover { opacity: 0.88; }

    /* Interactive Graph Lab */
    .mls-graph-canvas {
      width: 100%; height: 340px; border-radius: 14px; border: 1.5px solid #cbd5e1;
      background: #ffffff; display: block; touch-action: none; cursor: grab;
    }
    .mls-graph-canvas:active { cursor: grabbing; }
    .mls-slider-row {
      display: flex; align-items: center; gap: 10px; margin-top: 8px; font-size: 12.5px;
    }
    .mls-slider-row input[type="range"] { flex: 1; accent-color: #2563eb; }

    /* Descriptive Drawing Pad */
    .mls-pad {
      width: 100%; height: 220px; border-radius: 12px; border: 1.5px dashed #94a3b8;
      background-color: #ffffff;
      background-image: linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px);
      background-size: 20px 20px; touch-action: none; cursor: crosshair; display: block;
    }

    /* Study Hall Heatmap */
    .mls-heatmap {
      display: grid; grid-template-columns: repeat(14, 1fr); gap: 4px; margin-top: 8px;
    }
    .mls-hm-cell {
      aspect-ratio: 1 / 1; border-radius: 4px; background: #e2e8f0;
    }
    .mls-rubric-item {
      display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px;
      border-radius: 11px; border: 1px solid #cbd5e1; background: #ffffff;
      margin-top: 8px; cursor: pointer; font-size: 13px;
    }
    .mls-rubric-item input { margin-top: 4px; transform: scale(1.2); accent-color: #059669; }
  `;

  function injectCss() {
    if (document.getElementById('mlSignatureSuiteStyles')) return;
    const s = document.createElement('style');
    s.id = 'mlSignatureSuiteStyles';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;');
  }

  function getIranDateKey() {
    const ist = new Date(Date.now() + 210 * 60 * 1000);
    return ist.toISOString().slice(0, 10);
  }

  // --------------------------------------------------------------------------
  // 1. IndexedDB Storage Wrapper for 100% Offline PWA Mode
  // --------------------------------------------------------------------------
  const IDB_NAME = 'mathlab_offline_v10';
  const IDB_STORE = 'kv';

  function idbOpen() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function idbSet(key, val) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function pushOfflineQueueItem(item) {
    const q = (await idbGet('sync_queue')) || [];
    q.push({ ...item, queued_at: new Date().toISOString() });
    await idbSet('sync_queue', q);
    return q.length;
  }

  async function trySyncOfflineQueue() {
    if (!navigator.onLine) return { synced: false, reason: 'offline' };
    const q = (await idbGet('sync_queue')) || [];
    if (!q.length) return { synced: true, synced_count: 0 };
    try {
      const res = await fetch('/api/sig/offline/sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queue: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.synced) {
        await idbSet('sync_queue', []);
        return { synced: true, synced_count: data.synced_count || q.length };
      }
      return { synced: false, reason: data.detail || 'auth_required' };
    } catch {
      return { synced: false, reason: 'network_error' };
    }
  }

  window.addEventListener('online', () => {
    trySyncOfflineQueue();
  });

  // --------------------------------------------------------------------------
  // 2. Signature Hub State & Shell Modal
  // --------------------------------------------------------------------------
  const sigState = {
    tab: 'tree',
    isAdmin: false,
    graphPreset: 'tangent',
    catTopic: 'all',
    studyActive: false,
    studyTopic: 'مشتق و کاربرد مشتق',
    studyMode: 'pomodoro25',
    studyStartedAtSec: 0,
    studySecondsLeft: 25 * 60,
    studyElapsedSec: 0,
    studyTickTimer: null,
    studyPingTimer: null,
  };

  function openSignatureHub(tab = 'tree', opts = {}) {
    const bd = document.getElementById('mlsHubBackdrop');
    if (!bd) return;
    sigState.tab = tab;
    if (opts.graphPreset) sigState.graphPreset = opts.graphPreset;
    if (opts.catTopic) sigState.catTopic = opts.catTopic;
    bd.classList.add('open');
    renderTabs();
    renderBody();
  }
  window.openMathlabSignatureHub = openSignatureHub;

  function buildModal() {
    if (document.getElementById('mlsHubBackdrop')) return;
    const bd = document.createElement('div');
    bd.id = 'mlsHubBackdrop';
    bd.className = 'mls-backdrop';
    bd.innerHTML = `
      <div class="mls-modal" role="dialog" aria-modal="true">
        <div class="mls-head">
          <h3>⚡ مجموعه اختصاصی مثلب — یادگیری هوشمند، نهایی و آفلاین</h3>
          <div style="display:flex;align-items:center;gap:8px;">
            <span id="mlsNetBadge" class="mls-pill ${navigator.onLine ? 'mls-pill-green' : 'mls-pill-red'}">${navigator.onLine ? '🟢 آنلاین' : '✈️ آفلاین'}</span>
            <button type="button" class="mls-close" id="mlsHubClose">×</button>
          </div>
        </div>
        <div class="mls-tabs" id="mlsHubTabs"></div>
        <div class="mls-body" id="mlsHubBody"></div>
      </div>
    `;
    document.body.appendChild(bd);

    bd.querySelector('#mlsHubClose').addEventListener('click', () => bd.classList.remove('open'));
    bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); });

    const updateNetBadge = () => {
      const b = document.getElementById('mlsNetBadge');
      if (!b) return;
      b.className = 'mls-pill ' + (navigator.onLine ? 'mls-pill-green' : 'mls-pill-red');
      b.textContent = navigator.onLine ? '🟢 آنلاین' : '✈️ آفلاین';
    };
    window.addEventListener('online', updateNetBadge);
    window.addEventListener('offline', updateNetBadge);
  }

  function renderTabs() {
    const wrap = document.getElementById('mlsHubTabs');
    if (!wrap) return;
    const tabs = [
      { id: 'tree', label: '🌳 درخت مهارت ریاضی' },
      { id: 'graph', label: '📈 آزمایشگاه نمودار زنده' },
      { id: 'cat', label: '🧠 آزمون تطبیقی (CAT)' },
      { id: 'finals', label: '📝 امتحان نهایی (ریزبارم ۰.۲۵)' },
      { id: 'study', label: '📚 سالن مطالعه زنده (YPT)' },
      { id: 'offline', label: '✈️ تمرین ۱۰۰٪ آفلاین' },
    ];
    wrap.innerHTML = '';
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mls-tab' + (sigState.tab === t.id ? ' active' : '');
      b.textContent = t.label;
      b.addEventListener('click', () => {
        sigState.tab = t.id;
        renderTabs();
        renderBody();
      });
      wrap.appendChild(b);
    }
  }

  function renderBody() {
    const body = document.getElementById('mlsHubBody');
    if (!body) return;
    if (sigState.tab === 'tree') return renderSkillTreeTab(body);
    if (sigState.tab === 'graph') return renderGraphLabTab(body);
    if (sigState.tab === 'cat') return renderAdaptiveCatTab(body);
    if (sigState.tab === 'finals') return renderFinalExamTab(body);
    if (sigState.tab === 'study') return renderStudyHallTab(body);
    if (sigState.tab === 'offline') return renderOfflineTab(body);
  }

  // --------------------------------------------------------------------------
  // TAB 1: INTERACTIVE MATH SKILL TREE & KNOWLEDGE FRONTIER GRAPH
  // --------------------------------------------------------------------------
  async function renderSkillTreeTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:28px;">در حال ترسیم گراف پیش‌نیازهای ریاضی و مرز دانش شما...</div>`;
    const data = await fetch('/api/sig/skill-tree', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);
    if (!data || !Array.isArray(data.nodes)) {
      body.innerHTML = `<div class="mls-card">در حالت آفلاین هستید یا ارتباط با سرور برقرار نشد. می‌توانید از تب «✈️ تمرین ۱۰۰٪ آفلاین» یا «📈 آزمایشگاه نمودار زنده» بدون اینترنت استفاده کنید!</div>`;
      return;
    }

    const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
    const colorByState = {
      mastered: { fill: '#dcfce7', stroke: '#059669', text: '#065f46', label: '✅ مسلط' },
      frontier: { fill: '#dbeafe', stroke: '#2563eb', text: '#1e40af', label: '🚀 مرز دانش (آماده)' },
      root_cause: { fill: '#fee2e2', stroke: '#dc2626', text: '#991b1b', label: '⚠️ ریشه ضعف پیش‌نیاز' },
      in_progress: { fill: '#fef3c7', stroke: '#d97706', text: '#92400e', label: '⏳ در حال یادگیری' },
      locked: { fill: '#f1f5f9', stroke: '#94a3b8', text: '#475569', label: '🔒 نیازمند پیش‌نیاز' },
    };

    // Build SVG edges
    let edgesSvg = '';
    for (const n of data.nodes) {
      for (const pid of n.prereqs || []) {
        const p = nodeMap.get(pid);
        if (!p) continue;
        const isWarn = p.state === 'root_cause' && n.practiced && n.mastery < 65;
        edgesSvg += `<line x1="${p.x}" y1="${p.y + 28}" x2="${n.x}" y2="${n.y - 28}" stroke="${isWarn ? '#ef4444' : '#94a3b8'}" stroke-width="${isWarn ? 3 : 2}" stroke-dasharray="${isWarn ? '6,4' : ''}" marker-end="url(#mlsArrow)" />`;
      }
    }

    // Build SVG nodes
    let nodesSvg = '';
    for (const n of data.nodes) {
      const st = colorByState[n.state] || colorByState.locked;
      nodesSvg += `
        <g class="mls-node" data-nid="${esc(n.id)}" transform="translate(${n.x - 84}, ${n.y - 28})">
          <rect width="168" height="56" rx="14" fill="${st.fill}" stroke="${st.stroke}" stroke-width="2.2" />
          <text x="84" y="24" text-anchor="middle" font-size="13" font-weight="800" fill="${st.text}" font-family="Tahoma, sans-serif">${esc(n.topic)}</text>
          <text x="84" y="44" text-anchor="middle" font-size="11" font-weight="700" fill="${st.text}" font-family="Tahoma, sans-serif">${n.mastery}٪ تسلط • ${esc(n.grade)}</text>
        </g>
      `;
    }

    const recHtml = (data.recommended_next || []).map((r) => `
      <span class="mls-pill ${r.state === 'root_cause' ? 'mls-pill-red' : 'mls-pill-blue'}" style="margin:3px;">
        ${r.state === 'root_cause' ? '⚠️ ترمیم پیش‌نیاز:' : '🚀 قدم بعدی:'} ${esc(r.topic)} (${r.mastery}٪)
      </span>
    `).join('');

    body.innerHTML = `
      <div class="mls-card" style="background:linear-gradient(135deg,#ecfdf5,#eff6ff);border-color:#6ee7b7;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-weight:900;font-size:15px;color:#065f46;">🌳 نقشه درخت مهارت و «مرز دانش» ریاضی کنکور</div>
            <div style="font-size:12px;color:#475569;">روی هر گره کلیک کن تا پیش‌نیازها، ریشه خطاها و تمرین تطبیقی همان مبحث باز شود.</div>
          </div>
          <span class="mls-pill mlg-pill-green" style="font-size:13px;padding:6px 12px;background:#059669;color:#fff;">تسلط کل: ${data.overall_mastery || 0}٪</span>
        </div>
        <div style="margin-top:8px;">${recHtml || '<span class="mls-pill mls-pill-green">همه مباحث در وضعیت عالی هستند!</span>'}</div>
      </div>

      <div class="mls-tree-wrap">
        <svg viewBox="0 0 760 530" style="width:100%;min-width:600px;height:auto;display:block;">
          <defs>
            <marker id="mlsArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
            </marker>
          </defs>
          ${edgesSvg}
          ${nodesSvg}
        </svg>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;font-size:11.5px;">
        <span class="mls-pill mls-pill-green">✅ سبز: مسلط (+۷۵٪)</span>
        <span class="mls-pill mls-pill-blue">🚀 آبی: مرز دانش (آماده یادگیری)</span>
        <span class="mls-pill mls-pill-red">⚠️ قرمز: ریشه ضعف پیش‌نیاز</span>
        <span class="mls-pill mls-pill-amber">⏳ زرد: در حال یادگیری</span>
      </div>

      <div id="mlsNodeDetail"></div>
    `;

    const detailBox = body.querySelector('#mlsNodeDetail');

    function showNodeDetails(node) {
      const st = colorByState[node.state] || colorByState.locked;
      const prereqNames = (node.prereqs || []).map((pid) => {
        const pn = nodeMap.get(pid);
        return pn ? `${pn.topic} (${pn.mastery}٪)` : pid;
      });
      detailBox.innerHTML = `
        <div class="mls-card" style="background:#ffffff;border:2px solid ${st.stroke};">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div style="font-weight:900;font-size:15px;">${esc(node.topic)} <span class="mls-pill" style="background:${st.fill};color:${st.text};">${st.label}</span></div>
            <span style="font-size:12.5px;font-weight:800;">تسلط فعلی: ${node.mastery}٪</span>
          </div>
          <p style="font-size:12.5px;color:#475569;margin:6px 0;">${esc(node.desc)}</p>
          <div style="font-size:12px;margin-bottom:10px;">
            <b>پیش‌نیازها:</b> ${prereqNames.length ? esc(prereqNames.join(' ، ')) : 'مبحث پایه (بدون پیش‌نیاز)'}
            ${node.unmastered_mistakes > 0 ? ` • <span style="color:#dc2626;font-weight:700;">${node.unmastered_mistakes} غلط باز در دفترچه</span>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="mls-btn mls-btn-blue" id="mlsNodeCat">🧠 آزمون تطبیقی ${esc(node.topic)}</button>
            <button type="button" class="mls-btn" id="mlsNodeGraph">📈 نمودار تعاملی این مبحث</button>
          </div>
        </div>
      `;
      detailBox.querySelector('#mlsNodeCat').addEventListener('click', () => openSignatureHub('cat', { catTopic: node.topic }));
      detailBox.querySelector('#mlsNodeGraph').addEventListener('click', () => openSignatureHub('graph', { graphPreset: node.graphPreset || 'tangent' }));
    }

    body.querySelectorAll('.mls-node').forEach((g) => {
      g.addEventListener('click', () => {
        const node = nodeMap.get(g.getAttribute('data-nid'));
        if (node) showNodeDetails(node);
      });
    });

    if (data.recommended_next && data.recommended_next[0]) {
      const first = nodeMap.get(data.recommended_next[0].id);
      if (first) showNodeDetails(first);
    }
  }

  // --------------------------------------------------------------------------
  // TAB 2: INTERACTIVE MATH GRAPH & GEOMETRY LAB (100% Native HTML5 Canvas)
  // --------------------------------------------------------------------------
  function safeEvalMathExpr(expr, x, a, b, c, d) {
    try {
      const cleaned = String(expr || '')
        .replace(/\^/g, '**')
        .replace(/[^0-9xabcd+\-*/().,\sA-Za-z_]/g, '');
      // Allow ONLY safe math tokens
      const fn = new Function(
        'x', 'a', 'b', 'c', 'd', 'sin', 'cos', 'tan', 'abs', 'sqrt', 'log', 'exp', 'PI', 'pow',
        `"use strict"; return (${cleaned});`
      );
      const val = fn(x, a, b, c, d, Math.sin, Math.cos, Math.tan, Math.abs, Math.sqrt, Math.log, Math.exp, Math.PI, Math.pow);
      return Number.isFinite(val) ? val : NaN;
    } catch {
      return NaN;
    }
  }

  function renderGraphLabTab(body) {
    const PRESETS = {
      tangent: {
        label: '📐 شیب خط مماس و مشتق زنده',
        formula: 'a*x^3 + b*x^2 + c*x + d',
        defaults: { a: 0.3, b: 0, c: -1.5, d: 0.5, x0: 1.2 },
        showTangent: true,
        isUnitCircle: false,
        hint: 'نقطه x₀ را حرکت بده تا خط مماس، مقدار f(x₀) و شیب دقیق f\'(x₀) را زنده ببینی.',
      },
      quadratic: {
        label: '🔄 انتقال سهمی a(x-b)² + c',
        formula: 'a*(x - b)^2 + c',
        defaults: { a: 1, b: 1.5, c: -1, d: 0, x0: 2 },
        showTangent: true,
        isUnitCircle: false,
        hint: 'با تغییر a دهانه سهمی، با b انتقال افقی و با c انتقال عمودی را لمس کن.',
      },
      trig: {
        label: '⭕ دایره مثلثاتی تعاملی',
        formula: 'a*sin(b*x + c) + d',
        defaults: { a: 1, b: 1, c: 0, d: 0, x0: 0.8 },
        showTangent: false,
        isUnitCircle: true,
        hint: 'زاویه θ (بر حسب درجه) را جابه‌جا کن و مقادیر sin، cos و tan را روی دایره ببین.',
      },
      rational: {
        label: '⚡ تابع کسری و مجانب‌ها',
        formula: '(a*x + b) / (x - c)',
        defaults: { a: 2, b: 1, c: 1.5, d: 0, x0: 2.5 },
        showTangent: false,
        isUnitCircle: false,
        hint: 'مجانب قائم x = c و مجانب افقی y = a با خط‌چین قرمز رسم می‌شوند.',
      },
      exp_log: {
        label: '📊 تابع نمایی و لگاریتمی',
        formula: 'a*exp(b*x) + c',
        defaults: { a: 1, b: 0.6, c: -1, d: 0, x0: 1 },
        showTangent: true,
        isUnitCircle: false,
        hint: 'رشد نمایی، مجانب افقی y = c و شیب خط مماس تابع نمایی را ببین.',
      },
    };

    let activeKey = PRESETS[sigState.graphPreset] ? sigState.graphPreset : 'tangent';
    let st = {
      ...PRESETS[activeKey].defaults,
      formula: PRESETS[activeKey].formula,
      thetaDeg: 45,
      scale: 46,
      ox: 0,
      oy: 0,
      showTangent: PRESETS[activeKey].showTangent,
      isUnitCircle: PRESETS[activeKey].isUnitCircle,
    };

    body.innerHTML = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;" id="mlsGraphPresets">
        ${Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="mls-tab ${k === activeKey ? 'active' : ''}" data-pk="${k}">${p.label}</button>`).join('')}
      </div>

      <canvas id="mlsGraphCanvas" class="mls-graph-canvas"></canvas>

      <div id="mlsGraphReadout" class="mls-card" style="margin-top:10px;background:#eff6ff;border-color:#93c5fd;font-size:13px;font-weight:700;direction:ltr;text-align:center;"></div>

      <div class="mls-card">
        <div id="mlsFormulaRow" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
          <span style="font-weight:800;font-size:12.5px;">f(x) =</span>
          <input id="mlsFormulaInp" class="mls-input" dir="ltr" value="${esc(st.formula)}" style="flex:1;min-width:190px;font-family:monospace;" />
          <button type="button" class="mls-btn mls-btn-blue" id="mlsZoomIn">➕</button>
          <button type="button" class="mls-btn mls-btn-blue" id="mlsZoomOut">➖</button>
          <button type="button" class="mls-btn mls-btn-slate" id="mlsResetView">بازنشانی</button>
        </div>

        <div id="mlsNormalSliders">
          <div class="mls-slider-row"><b dir="ltr" style="width:52px;">a = <span id="vA"></span></b><input type="range" id="sA" min="-5" max="5" step="0.1" /></div>
          <div class="mls-slider-row"><b dir="ltr" style="width:52px;">b = <span id="vB"></span></b><input type="range" id="sB" min="-5" max="5" step="0.1" /></div>
          <div class="mls-slider-row"><b dir="ltr" style="width:52px;">c = <span id="vC"></span></b><input type="range" id="sC" min="-5" max="5" step="0.1" /></div>
          <div class="mls-slider-row"><b dir="ltr" style="width:52px;">x₀ = <span id="vX0"></span></b><input type="range" id="sX0" min="-6" max="6" step="0.1" /></div>
        </div>

        <div id="mlsTrigSliders" style="display:none;">
          <div class="mls-slider-row"><b dir="ltr" style="width:82px;">θ = <span id="vTh">45°</span></b><input type="range" id="sTh" min="0" max="360" step="1" value="45" /></div>
        </div>

        <div id="mlsGraphHint" style="font-size:12px;color:#475569;margin-top:8px;"></div>
      </div>
    `;

    const canvas = body.querySelector('#mlsGraphCanvas');
    const ctx = canvas.getContext('2d');
    const readout = body.querySelector('#mlsGraphReadout');
    const formulaInp = body.querySelector('#mlsFormulaInp');
    const normalSliders = body.querySelector('#mlsNormalSliders');
    const trigSliders = body.querySelector('#mlsTrigSliders');
    const hintEl = body.querySelector('#mlsGraphHint');

    const sA = body.querySelector('#sA');
    const sB = body.querySelector('#sB');
    const sC = body.querySelector('#sC');
    const sX0 = body.querySelector('#sX0');
    const sTh = body.querySelector('#sTh');

    function syncControls() {
      formulaInp.value = st.formula;
      sA.value = st.a; body.querySelector('#vA').textContent = st.a.toFixed(1);
      sB.value = st.b; body.querySelector('#vB').textContent = st.b.toFixed(1);
      sC.value = st.c; body.querySelector('#vC').textContent = st.c.toFixed(1);
      sX0.value = st.x0; body.querySelector('#vX0').textContent = st.x0.toFixed(1);
      sTh.value = st.thetaDeg; body.querySelector('#vTh').textContent = `${st.thetaDeg}°`;
      normalSliders.style.display = st.isUnitCircle ? 'none' : 'block';
      trigSliders.style.display = st.isUnitCircle ? 'block' : 'none';
      body.querySelector('#mlsFormulaRow').style.display = st.isUnitCircle ? 'none' : 'flex';
      hintEl.textContent = PRESETS[activeKey]?.hint || '';
    }

    function draw() {
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(300, Math.floor(rect.width));
      const H = Math.max(260, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      if (st.isUnitCircle) {
        drawUnitCircle(W, H);
        return;
      }

      const cx = W / 2 + st.ox;
      const cy = H / 2 + st.oy;
      const sc = st.scale;

      // Grid lines
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      const minX = Math.floor((-cx) / sc) - 1;
      const maxX = Math.ceil((W - cx) / sc) + 1;
      const minY = Math.floor((cy - H) / sc) - 1;
      const maxY = Math.ceil(cy / sc) + 1;

      for (let gx = minX; gx <= maxX; gx++) {
        const px = cx + gx * sc;
        ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke();
      }
      for (let gy = minY; gy <= maxY; gy++) {
        const py = cy - gy * sc;
        ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
      }

      // Axes
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();

      // Axis ticks
      ctx.fillStyle = '#64748b';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      for (let gx = minX; gx <= maxX; gx++) {
        if (gx === 0) continue;
        ctx.fillText(String(gx), cx + gx * sc, Math.min(H - 6, Math.max(14, cy + 14)));
      }

      // Rational asymptotes (for preset === 'rational')
      if (activeKey === 'rational') {
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.6;
        const vx = cx + st.c * sc;
        const hy = cy - st.a * sc;
        ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(W, hy); ctx.stroke();
        ctx.restore();
      }

      // Plot function y = f(x)
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      let started = false;
      let prevPy = null;
      for (let px = 0; px <= W; px += 2) {
        const x = (px - cx) / sc;
        const y = safeEvalMathExpr(st.formula, x, st.a, st.b, st.c, st.d);
        if (!Number.isFinite(y) || Math.abs(y) > 200) {
          started = false;
          prevPy = null;
          continue;
        }
        const py = cy - y * sc;
        if (prevPy !== null && Math.abs(py - prevPy) > H * 0.9) {
          started = false;
        }
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevPy = py;
      }
      ctx.stroke();

      // Tangent line & live derivative at x0
      const y0 = safeEvalMathExpr(st.formula, st.x0, st.a, st.b, st.c, st.d);
      const h = 1e-4;
      const dy = (safeEvalMathExpr(st.formula, st.x0 + h, st.a, st.b, st.c, st.d) - safeEvalMathExpr(st.formula, st.x0 - h, st.a, st.b, st.c, st.d)) / (2 * h);

      if (st.showTangent && Number.isFinite(y0) && Number.isFinite(dy)) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.2;
        const xL = (0 - cx) / sc;
        const xR = (W - cx) / sc;
        const yL = y0 + dy * (xL - st.x0);
        const yR = y0 + dy * (xR - st.x0);
        ctx.beginPath();
        ctx.moveTo(0, cy - yL * sc);
        ctx.lineTo(W, cy - yR * sc);
        ctx.stroke();

        // Point dot
        const p0x = cx + st.x0 * sc;
        const p0y = cy - y0 * sc;
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.arc(p0x, p0y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();

        readout.textContent = `x₀ = ${st.x0.toFixed(2)}  |  f(x₀) = ${y0.toFixed(2)}  |  شیب مماس f'(x₀) = ${dy.toFixed(2)}`;
      } else if (activeKey === 'rational') {
        readout.textContent = `مجانب قائم: x = ${st.c.toFixed(1)}   |   مجانب افقی: y = ${st.a.toFixed(1)}`;
      } else {
        readout.textContent = `f(${st.x0.toFixed(1)}) = ${Number.isFinite(y0) ? y0.toFixed(2) : 'تعریف‌نشده'}`;
      }
    }

    function drawUnitCircle(W, H) {
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.min(W, H) * 0.36;
      const rad = (st.thetaDeg * Math.PI) / 180;
      const cosV = Math.cos(rad);
      const sinV = Math.sin(rad);
      const px = cx + R * cosV;
      const py = cy - R * sinV;

      // Axes
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx - R - 40, cy); ctx.lineTo(cx + R + 40, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - R - 30); ctx.lineTo(cx, cy + R + 30); ctx.stroke();

      // Unit Circle
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

      // Angle arc
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.24, 0, -rad, true); ctx.stroke();

      // Cos projection (blue) & Sin projection (green)
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, cy); ctx.stroke();

      ctx.strokeStyle = '#059669'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(px, cy); ctx.lineTo(px, py); ctx.stroke();

      // Radius vector
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();

      // Point on circle
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();

      const tanStr = Math.abs(cosV) < 1e-4 ? '∞ (تعریف‌نشده)' : (sinV / cosV).toFixed(3);
      readout.textContent = `θ = ${st.thetaDeg}°  |  sin(θ) = ${sinV.toFixed(3)}  |  cos(θ) = ${cosV.toFixed(3)}  |  tan(θ) = ${tanStr}`;
    }

    // Pan by dragging
    let dragging = false;
    let lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging || st.isUnitCircle) return;
      st.ox += e.clientX - lastX;
      st.oy += e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      draw();
    });
    window.addEventListener('pointerup', () => { dragging = false; });

    body.querySelectorAll('#mlsGraphPresets button').forEach((b) => {
      b.addEventListener('click', () => {
        activeKey = b.dataset.pk;
        sigState.graphPreset = activeKey;
        const p = PRESETS[activeKey];
        st = { ...st, ...p.defaults, formula: p.formula, showTangent: p.showTangent, isUnitCircle: p.isUnitCircle, ox: 0, oy: 0 };
        body.querySelectorAll('#mlsGraphPresets button').forEach((x) => x.classList.toggle('active', x.dataset.pk === activeKey));
        syncControls();
        draw();
      });
    });

    [sA, sB, sC, sX0].forEach((sl) => {
      sl.addEventListener('input', () => {
        st.a = Number(sA.value); st.b = Number(sB.value); st.c = Number(sC.value); st.x0 = Number(sX0.value);
        syncControls();
        draw();
      });
    });
    sTh.addEventListener('input', () => { st.thetaDeg = Number(sTh.value); syncControls(); draw(); });
    formulaInp.addEventListener('input', () => { st.formula = formulaInp.value; draw(); });
    body.querySelector('#mlsZoomIn').addEventListener('click', () => { st.scale = Math.min(120, st.scale * 1.25); draw(); });
    body.querySelector('#mlsZoomOut').addEventListener('click', () => { st.scale = Math.max(16, st.scale / 1.25); draw(); });
    body.querySelector('#mlsResetView').addEventListener('click', () => { st.ox = 0; st.oy = 0; st.scale = 46; draw(); });

    syncControls();
    setTimeout(draw, 30);
  }

  // --------------------------------------------------------------------------
  // TAB 3: ADAPTIVE CAT ENGINE (IRT-STYLE)
  // --------------------------------------------------------------------------
  function renderAdaptiveCatTab(body) {
    const TOPICS = ['all', 'معادله و نامعادله', 'تابع', 'دنباله و الگو', 'مثلثات', 'لگاریتم و نمایی', 'حد و پیوستگی', 'مشتق', 'کاربرد مشتق', 'هندسه تحلیلی', 'احتمال و شمارش'];

    body.innerHTML = `
      <div class="mls-card" style="background:linear-gradient(135deg,#eff6ff,#faf5ff);border-color:#a5b4fc;">
        <div style="font-weight:900;font-size:15.5px;color:#312e81;">🧠 آزمون تطبیقی هوشمند (Adaptive CAT — مشابه آزمون‌های بین‌المللی)</div>
        <p style="font-size:12.5px;color:#475569;margin:6px 0 12px;">
          برخلاف آزمون‌های عادی، سختی هر سوال (سطح ۱ تا ۵) دقیقاً بر اساس پاسخ سوال قبلی تو تغییر می‌کند تا در <b>۶ تا ۸ سوال</b> تراز دقیق تو کشف شود و هیچ دو نفری مسیر یکسان نداشته باشند.
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select id="mlsCatTopic" class="mls-input" style="max-width:240px;">
            ${TOPICS.map((t) => `<option value="${esc(t)}" ${t === sigState.catTopic ? 'selected' : ''}>${t === 'all' ? 'جامع همه مباحث ریاضی' : esc(t)}</option>`).join('')}
          </select>
          <button type="button" class="mls-btn mls-btn-blue" id="mlsStartCatBtn">🚀 شروع آزمون تطبیقی</button>
        </div>
      </div>
      <div id="mlsCatStage"></div>
    `;

    body.querySelector('#mlsStartCatBtn').addEventListener('click', async () => {
      const topic = body.querySelector('#mlsCatTopic').value;
      sigState.catTopic = topic;
      const stage = body.querySelector('#mlsCatStage');
      stage.innerHTML = `<div class="mls-card">در حال کالیبره کردن سوال اول...</div>`;

      const start = await fetch('/api/sig/cat/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic }),
      }).then((r) => r.json()).catch(() => null);

      if (!start || !start.question) {
        stage.innerHTML = `<div class="mls-card">${esc(start?.detail || 'خطا در شروع آزمون تطبیقی.')}</div>`;
        return;
      }

      const sessionId = start.session_id;

      function renderStep(payload, lastFeedback = null) {
        const q = payload.question;
        const stars = '★'.repeat(q.difficulty || 3) + '☆'.repeat(Math.max(0, 5 - (q.difficulty || 3)));
        stage.innerHTML = `
          ${lastFeedback ? `
            <div class="mls-card" style="background:${lastFeedback.ok ? '#ecfdf5' : '#fef2f2'};border-color:${lastFeedback.ok ? '#6ee7b7' : '#fca5a5'};font-size:12.5px;">
              <b>${lastFeedback.ok ? '✅ پاسخ قبلی درست بود — سطح سوال بعدی بالاتر رفت!' : '❌ پاسخ قبلی اشتباه بود — سطح سوال متعادل شد و سوال در دفترچه غلط ثبت گردید.'}</b>
              ${lastFeedback.explanation ? `<div style="margin-top:4px;color:#334155;">${esc(lastFeedback.explanation)}</div>` : ''}
            </div>
          ` : ''}
          <div class="mls-card" style="background:#ffffff;border:2px solid #2563eb;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
              <span class="mls-pill mls-pill-blue">سوال ${payload.step} از حداکثر ${payload.max_steps} • ${esc(q.topic)}</span>
              <span class="mls-pill mls-pill-amber">سختی لحظه‌ای: ${stars} (${q.difficulty}/5)</span>
              <span class="mls-pill mls-pill-green">تراز لحظه‌ای: ${Number(payload.estimated_taraz).toLocaleString('fa-IR')}</span>
            </div>
            <div style="font-weight:800;font-size:14.5px;margin:12px 0;">${esc(q.text)}</div>
            <div id="mlsCatOpts"></div>
          </div>
        `;

        const opts = stage.querySelector('#mlsCatOpts');
        q.options.forEach((oTxt, oi) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mls-opt';
          b.textContent = `${oi + 1}) ${oTxt}`;
          b.addEventListener('click', async () => {
            opts.querySelectorAll('button').forEach((x) => { x.disabled = true; });
            const ans = await fetch('/api/sig/cat/answer', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ session_id: sessionId, chosen_index: oi }),
            }).then((r) => r.json()).catch(() => null);

            if (!ans) { stage.innerHTML = `<div class="mls-card">خطا در ثبت پاسخ.</div>`; return; }
            if (ans.finished) return renderCatFinish(ans);
            renderStep(ans, ans.last_result);
          });
          opts.appendChild(b);
        });
      }

      function renderCatFinish(ans) {
        const s = ans.summary;
        const bars = (s.history || []).map((h, i) => `
          <div style="display:flex;align-items:center;gap:8px;font-size:12px;margin-top:5px;">
            <span style="width:52px;">سوال ${i + 1}</span>
            <span class="mls-pill ${h.ok ? 'mls-pill-green' : 'mls-pill-red'}">${h.ok ? 'درست' : 'غلط'} • سطح ${h.difficulty}</span>
            <span style="flex:1;color:#475569;">${esc(h.topic)}</span>
            <b>تراز ${Number(h.taraz_after).toLocaleString('fa-IR')}</b>
          </div>
        `).join('');

        stage.innerHTML = `
          <div class="mls-card" style="background:#ecfdf5;border-color:#6ee7b7;">
            <div style="font-weight:900;font-size:16px;color:#065f46;">🎯 تخمین تطبیقی به دقت بالا رسید!</div>
            <div class="mls-grid2" style="margin:12px 0;">
              <div class="mls-stat"><div class="mls-stat-val">${Number(s.estimated_taraz).toLocaleString('fa-IR')}</div><div class="mls-stat-lbl">تراز دقیق تطبیقی</div></div>
              <div class="mls-stat"><div class="mls-stat-val">${s.correct_count} از ${s.total_questions}</div><div class="mls-stat-lbl">دقت پاسخ‌گویی (${s.accuracy_pct}٪)</div></div>
              <div class="mls-stat"><div class="mls-stat-val">±${Math.round(s.precision_se * 400)}</div><div class="mls-stat-lbl">حاشیه خطای تخمین</div></div>
            </div>
            <div class="mls-card" style="background:#ffffff;">
              <div style="font-weight:800;font-size:13px;margin-bottom:6px;">📈 مسیر تطبیق سختی سوالات در این آزمون:</div>
              ${bars}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="mls-btn" id="mlsCatTreeBtn">🌳 مشاهده اثر روی درخت مهارت</button>
              <button type="button" class="mls-btn mls-btn-blue" id="mlsCatAgainBtn">🔄 آزمون تطبیقی جدید</button>
            </div>
          </div>
        `;
        stage.querySelector('#mlsCatTreeBtn').addEventListener('click', () => openSignatureHub('tree'));
        stage.querySelector('#mlsCatAgainBtn').addEventListener('click', () => renderAdaptiveCatTab(body));
      }

      renderStep(start);
    });
  }

  // --------------------------------------------------------------------------
  // TAB 4: DESCRIPTIVE FINAL EXAM SIMULATOR WITH 0.25-PT OFFICIAL RUBRIC
  // --------------------------------------------------------------------------
  async function renderFinalExamTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:28px;">در حال بارگذاری بانک سوالات امتحان نهایی...</div>`;
    let data = await fetch('/api/sig/finals/questions', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);
    let isOfflineMode = false;
    if (!data || !Array.isArray(data.questions)) {
      const pack = await idbGet('offline_pack');
      if (pack && Array.isArray(pack.finals)) {
        data = { questions: pack.finals, recent_attempts: [], avg_out_of_20: null };
        isOfflineMode = true;
      } else {
        body.innerHTML = `<div class="mls-card">عدم دسترسی به اینترنت — ابتدا بسته آفلاین را دانلود کنید.</div>`;
        return;
      }
    }

    const qs = data.questions || [];
    let gradeFilter = 'همه';

    body.innerHTML = `
      <div class="mls-card" style="background:linear-gradient(135deg,#fffbeb,#eff6ff);border-color:#fcd34d;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-weight:900;font-size:15px;color:#92400e;">📝 شبیه‌ساز امتحان نهایی تشریحی با چک‌لیست ریزبارم رسمی (۰.۲۵ نمره‌ای)</div>
            <div style="font-size:12px;color:#475569;">سوال را روی تخته تشریحی حل کن، سپس پاسخنامه رسمی را باز کن و بندهای ۰.۲۵ نمره‌ای را تیک بزن تا نقاط نمره‌سوزت مشخص شود!</div>
          </div>
          ${data.avg_out_of_20 !== null ? `<span class="mls-pill mls-pill-green" style="font-size:13px;padding:6px 12px;">میانگین نمره نهایی تو: ${data.avg_out_of_20} از ۲۰</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;" id="mlsFinFilters">
          <button type="button" class="mls-tab active" data-g="همه">همه پایه‌ها</button>
          <button type="button" class="mls-tab" data-g="دوازدهم">پایه دوازدهم (۴۳٪)</button>
          <button type="button" class="mls-tab" data-g="یازدهم">پایه یازدهم (۱۷٪)</button>
          ${sigState.isAdmin ? `<button type="button" class="mls-btn mls-btn-blue" id="mlsFinAdminAdd" style="margin-right:auto;font-size:12px;padding:6px 12px;">➕ افزودن سوال نهایی جدید</button>` : ''}
        </div>
      </div>

      <div id="mlsFinAdminBox" style="display:none;"></div>
      <div id="mlsFinList"></div>
      <div id="mlsFinWorkspace"></div>
    `;

    const listEl = body.querySelector('#mlsFinList');
    const wsEl = body.querySelector('#mlsFinWorkspace');

    function renderList() {
      const filtered = gradeFilter === 'همه' ? qs : qs.filter((q) => q.grade === gradeFilter);
      listEl.innerHTML = filtered.map((q) => `
        <div class="mls-card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:#ffffff;">
          <div>
            <div style="font-weight:800;font-size:13.5px;">${esc(q.title)} <span class="mls-pill mls-pill-blue">${esc(q.grade)}</span> <span class="mls-pill mls-pill-amber">${q.total_score} نمره</span></div>
            <div style="font-size:12px;color:#64748b;margin-top:3px;">${esc(q.question_text).slice(0, 110)}...</div>
          </div>
          <button type="button" class="mls-btn mls-fin-open" data-qid="${esc(q.id)}">✍️ شروع حل و تصحیح</button>
        </div>
      `).join('');

      listEl.querySelectorAll('.mls-fin-open').forEach((b) => {
        b.addEventListener('click', () => {
          const q = qs.find((x) => x.id === b.dataset.qid);
          if (q) openWorkspace(q);
        });
      });
    }

    function openWorkspace(q) {
      wsEl.innerHTML = `
        <div class="mls-card" style="background:#ffffff;border:2px solid #059669;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            <span class="mls-pill mls-pill-blue">${esc(q.grade)} • ${esc(q.topic)}</span>
            <span class="mls-pill mls-pill-amber">بارم کل سوال: ${q.total_score} نمره</span>
          </div>
          <div style="font-weight:800;font-size:14.5px;margin-bottom:12px;">${esc(q.question_text)}</div>

          <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">۱) تخته حل تشریحی (با قلم، لمس یا ماوس بنویس — یا پایین تایپ کن):</div>
          <canvas id="mlsFinPad" class="mls-pad"></canvas>
          <div style="display:flex;gap:6px;margin:6px 0 10px;flex-wrap:wrap;">
            <button type="button" class="mls-btn mls-btn-slate" id="mlsPadClear" style="font-size:12px;padding:6px 10px;">🗑 پاک کردن تخته</button>
            <label class="mls-btn mls-btn-outline" style="font-size:12px;padding:6px 10px;cursor:pointer;">
              📷 بارگذاری عکس برگه حل (جهت مقایسه)
              <input type="file" id="mlsPadPhoto" accept="image/*" style="display:none;" />
            </label>
          </div>
          <img id="mlsPadPhotoPrev" style="display:none;max-width:100%;max-height:220px;border-radius:10px;margin-bottom:10px;border:1px solid #cbd5e1;" />
          <textarea id="mlsFinTextSol" class="mls-input" rows="2" placeholder="یا مراحل حل تشریحی خود را اینجا بنویسید..."></textarea>

          <button type="button" class="mls-btn mls-btn-amber" id="mlsRevealRubric" style="width:100%;margin-top:12px;">🔍 نمایش پاسخنامه رسمی و چک‌لیست ریزبارم ۰.۲۵ نمره‌ای</button>

          <div id="mlsRubricArea" style="display:none;margin-top:14px;">
            <div class="mls-card" style="background:#f0fdf4;border-color:#86efac;">
              <div style="font-weight:800;font-size:13.5px;color:#166534;margin-bottom:6px;">✅ پاسخ تشریحی استاندارد مصحح نهایی:</div>
              <pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;margin:0;line-height:1.85;">${esc(q.model_solution)}</pre>
            </div>

            <div style="font-weight:800;font-size:13.5px;margin-top:10px;">۲) هر مرحله‌ای که دقیقاً در حل خودت نوشته‌ای تیک بزن:</div>
            <div id="mlsRubricChecks">
              ${(q.rubric || []).map((st) => `
                <label class="mls-rubric-item">
                  <input type="checkbox" value="${esc(st.id)}" data-score="${st.score}" />
                  <span style="flex:1;">${esc(st.label)}</span>
                  <span class="mls-pill mls-pill-amber">${st.score} نمره</span>
                </label>
              `).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding:12px;border-radius:12px;background:#eff6ff;border:1px solid #93c5fd;">
              <b>نمره فعلی شما در این سوال:</b>
              <b id="mlsLiveScore" style="font-size:16px;color:#1d4ed8;">0 از ${q.total_score} (معادل 0 از 20)</b>
            </div>

            <button type="button" class="mls-btn" id="mlsSaveFinalAttempt" style="width:100%;margin-top:10px;">💾 ثبت نمره و تحلیل نقاط نمره‌سوز</button>
            <div id="mlsFinalSaveMsg" style="font-size:13px;margin-top:8px;"></div>
          </div>
        </div>
      `;

      // Bind drawing pad
      const pad = wsEl.querySelector('#mlsFinPad');
      const pctx = pad.getContext('2d');
      const setupPad = () => {
        const r = pad.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        pad.width = Math.max(280, r.width) * dpr;
        pad.height = 220 * dpr;
        pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        pctx.strokeStyle = '#1e3a8a';
        pctx.lineWidth = 2.5;
        pctx.lineCap = 'round';
      };
      setTimeout(setupPad, 30);

      let drawing = false;
      pad.addEventListener('pointerdown', (e) => {
        drawing = true;
        pad.setPointerCapture(e.pointerId);
        const r = pad.getBoundingClientRect();
        pctx.beginPath();
        pctx.moveTo(e.clientX - r.left, e.clientY - r.top);
      });
      pad.addEventListener('pointermove', (e) => {
        if (!drawing) return;
        const r = pad.getBoundingClientRect();
        pctx.lineTo(e.clientX - r.left, e.clientY - r.top);
        pctx.stroke();
      });
      pad.addEventListener('pointerup', () => { drawing = false; });
      wsEl.querySelector('#mlsPadClear').addEventListener('click', () => pctx.clearRect(0, 0, pad.width, pad.height));

      wsEl.querySelector('#mlsPadPhoto').addEventListener('change', (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const img = wsEl.querySelector('#mlsPadPhotoPrev');
        img.src = URL.createObjectURL(f);
        img.style.display = 'block';
      });

      wsEl.querySelector('#mlsRevealRubric').addEventListener('click', () => {
        wsEl.querySelector('#mlsRubricArea').style.display = 'block';
      });

      const updateLive = () => {
        const checks = Array.from(wsEl.querySelectorAll('#mlsRubricChecks input[type="checkbox"]'));
        const earned = checks.reduce((a, c) => a + (c.checked ? Number(c.dataset.score || 0) : 0), 0);
        const out20 = ((earned / Math.max(0.25, q.total_score)) * 20).toFixed(2);
        wsEl.querySelector('#mlsLiveScore').textContent = `${earned.toFixed(2)} از ${q.total_score} (معادل ${out20} از ۲۰)`;
        return { earned, out20, checks };
      };
      wsEl.querySelectorAll('#mlsRubricChecks input').forEach((c) => c.addEventListener('change', updateLive));

      wsEl.querySelector('#mlsSaveFinalAttempt').addEventListener('click', async () => {
        const { earned, out20, checks } = updateLive();
        const checkedIds = checks.filter((c) => c.checked).map((c) => c.value);
        const missed = (q.rubric || []).filter((s) => !checkedIds.includes(String(s.id)));
        const msg = wsEl.querySelector('#mlsFinalSaveMsg');

        if (!navigator.onLine || isOfflineMode) {
          await pushOfflineQueueItem({
            type: 'final_attempt',
            question_id: q.id,
            topic: q.topic,
            earned_score: earned,
            total_score: q.total_score,
            grade_out_of_20: Number(out20),
            missed_steps: missed,
          });
          msg.style.color = '#065f46';
          msg.textContent = `✈️ نمره شما (${out20} از ۲۰) در صف آفلاین ذخیره شد و پس از اتصال اینترنت همگام‌سازی می‌شود.`;
          return;
        }

        const r = await fetch('/api/sig/finals/submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question_id: q.id, checked_step_ids: checkedIds }),
        }).then((x) => x.json()).catch(() => null);

        if (r) {
          msg.style.color = '#065f46';
          msg.innerHTML = `✅ نمره <b>${r.grade_out_of_20} از ۲۰</b> ثبت شد! ${r.missed_steps?.length ? `⚠️ ${r.missed_steps.length} بند ریزبارم جا افتاد — دفعه بعد حتماً آن مراحل را بنویس.` : '🏆 عالی! تمام ریزبارم‌ها را کامل گرفتی.'}`;
        }
      });

      wsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    body.querySelectorAll('#mlsFinFilters .mls-tab').forEach((b) => {
      b.addEventListener('click', () => {
        gradeFilter = b.dataset.g;
        body.querySelectorAll('#mlsFinFilters .mls-tab').forEach((x) => x.classList.toggle('active', x.dataset.g === gradeFilter));
        renderList();
      });
    });

    // Admin Add New Final Exam Question Form
    body.querySelector('#mlsFinAdminAdd')?.addEventListener('click', () => {
      const ab = body.querySelector('#mlsFinAdminBox');
      ab.style.display = ab.style.display === 'none' ? 'block' : 'none';
      ab.innerHTML = `
        <div class="mls-card" style="background:#eff6ff;border-color:#93c5fd;">
          <div style="font-weight:800;font-size:14px;margin-bottom:8px;">➕ ثبت سوال امتحان نهایی تشریحی جدید</div>
          <div class="mls-grid2" style="margin-bottom:8px;">
            <select id="faGrade" class="mls-input"><option value="دوازدهم">دوازدهم</option><option value="یازدهم">یازدهم</option></select>
            <input id="faTopic" class="mls-input" placeholder="مبحث (مثلاً مشتق)" value="مشتق" />
          </div>
          <input id="faTitle" class="mls-input" placeholder="عنوان کوتاه سوال" style="margin-bottom:8px;" />
          <textarea id="faText" class="mls-input" rows="2" placeholder="صورت کامل سوال تشریحی" style="margin-bottom:8px;"></textarea>
          <textarea id="faSol" class="mls-input" rows="3" placeholder="پاسخ تشریحی استاندارد مصحح" style="margin-bottom:8px;"></textarea>
          <textarea id="faRubric" class="mls-input" rows="4" placeholder="هر خط یک بند ریزبارم با فرمت: شرح مرحله | نمره&#10;مثال:&#10;محاسبه عرض نقطه تماس | 0.5&#10;مشتق‌گیری صحیح | 0.75&#10;نوشتن معادله مماس | 0.75" style="margin-bottom:8px;"></textarea>
          <button type="button" class="mls-btn mls-btn-blue" id="faSaveBtn">ذخیره سوال در بانک نهایی</button>
          <div id="faMsg" style="font-size:12.5px;margin-top:6px;"></div>
        </div>
      `;
      ab.querySelector('#faSaveBtn').addEventListener('click', async () => {
        const rubricLines = ab.querySelector('#faRubric').value.split('\n').map((l) => l.trim()).filter(Boolean);
        const rubric = rubricLines.map((line) => {
          const [lbl, sc] = line.split('|');
          return { label: (lbl || '').trim(), score: Number((sc || '0.5').trim()) || 0.5 };
        });
        const r = await fetch('/api/admin/sig/finals/questions', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grade: ab.querySelector('#faGrade').value,
            topic: ab.querySelector('#faTopic').value.trim(),
            title: ab.querySelector('#faTitle').value.trim(),
            question_text: ab.querySelector('#faText').value.trim(),
            model_solution: ab.querySelector('#faSol').value.trim(),
            rubric,
          }),
        });
        const d = await r.json().catch(() => ({}));
        ab.querySelector('#faMsg').textContent = r.ok ? '✅ سوال جدید ثبت شد!' : (d.detail || 'خطا در ثبت.');
        if (r.ok) setTimeout(() => renderFinalExamTab(body), 900);
      });
    });

    renderList();
  }

  // --------------------------------------------------------------------------
  // TAB 5: LIVE STUDY HALL (WEB YPT + POMODORO + 42-DAY HEATMAP)
  // --------------------------------------------------------------------------
  function playGentleBell() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.85);
    } catch (_) {}
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  async function renderStudyHallTab(body) {
    body.innerHTML = `<div style="text-align:center;padding:28px;">در حال ورود به سالن مطالعه زنده مثلب...</div>`;
    const data = await fetch('/api/sig/study-hall/status', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);

    const onlineCount = data?.online_count || 0;
    const activeStudents = data?.active_students || [];
    const todayLb = data?.today_leaderboard || [];
    const myStats = data?.my_stats || { today_minutes: 0, total_42d_minutes: 0, heatmap: {} };

    // Build 42-day GitHub-style heatmap cells
    let hmCells = '';
    for (let i = 41; i >= 0; i--) {
      const dKey = new Date(Date.now() + 210 * 60 * 1000 - i * 86400 * 1000).toISOString().slice(0, 10);
      const mins = Number(myStats.heatmap?.[dKey] || 0);
      const bg = mins >= 120 ? '#047857' : mins >= 60 ? '#10b981' : mins >= 25 ? '#6ee7b7' : mins > 0 ? '#a7f3d0' : '#e2e8f0';
      hmCells += `<div class="mls-hm-cell" title="${dKey}: ${mins} دقیقه" style="background:${bg};"></div>`;
    }

    const activeHtml = activeStudents.length
      ? activeStudents.map((s) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;background:#fff;border:1px solid ${s.is_me ? '#10b981' : '#e2e8f0'};border-radius:9px;margin-top:6px;font-size:12.5px;">
            <span>🟢 <b>${esc(s.display_name)}</b> ${s.is_me ? '(شما)' : ''} • <span style="color:#475569;">${esc(s.topic)}</span></span>
            <span class="mls-pill mls-pill-green">${s.elapsed_minutes} دقیقه</span>
          </div>
        `).join('')
      : '<div style="font-size:12.5px;color:#64748b;">تایمر را بزن تا اولین نفر در سالن مطالعه سکوت امروز باشی!</div>';

    const lbHtml = todayLb.length
      ? todayLb.map((r, i) => `
          <div style="display:flex;justify-content:space-between;padding:7px 10px;background:#fff;border:1px solid #e2e8f0;border-radius:9px;margin-top:6px;font-size:12.5px;">
            <span><b>#${i + 1}</b> ${esc(r.display_name)}</span>
            <b>${Math.floor(r.total_minutes / 60)}ساعت و ${r.total_minutes % 60}دقیقه</b>
          </div>
        `).join('')
      : '<div style="font-size:12.5px;color:#64748b;">هنوز مطالعه‌ای برای امروز ثبت نشده است.</div>';

    body.innerHTML = `
      <div class="mls-grid2" style="margin-bottom:12px;">
        <div class="mls-stat"><div class="mls-stat-val">🟢 ${onlineCount} نفر</div><div class="mls-stat-lbl">هم‌اکنون در حال مطالعه در مثلب</div></div>
        <div class="mls-stat"><div class="mls-stat-val" style="color:#2563eb;">${myStats.today_minutes} دقیقه</div><div class="mls-stat-lbl">مطالعه ثبت‌شده امروز تو</div></div>
        <div class="mls-stat"><div class="mls-stat-val" style="color:#7c3aed;">${(myStats.total_42d_minutes / 60).toFixed(1)} ساعت</div><div class="mls-stat-lbl">جمع مطالعه ۶ هفته اخیر</div></div>
      </div>

      <div class="mls-card" style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#ffffff;text-align:center;">
        <div style="font-size:13px;opacity:.85;">📚 سالن مطالعه سکوت مثلب (نسخه وب بی‌تبلیغ YPT)</div>
        <div id="mlsStudyClock" style="font-size:48px;font-weight:900;letter-spacing:3px;margin:10px 0;direction:ltr;font-family:monospace;">
          ${sigState.studyMode === 'free' ? formatMMSS(sigState.studyElapsedSec) : formatMMSS(sigState.studySecondsLeft)}
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:12px;">
          <select id="mlsStudyMode" class="mls-input" style="max-width:190px;color:#0f172a;" ${sigState.studyActive ? 'disabled' : ''}>
            <option value="pomodoro25" ${sigState.studyMode === 'pomodoro25' ? 'selected' : ''}>پومودورو ۲۵ دقیقه‌ای</option>
            <option value="pomodoro50" ${sigState.studyMode === 'pomodoro50' ? 'selected' : ''}>پومودورو ۵۰ دقیقه‌ای</option>
            <option value="free" ${sigState.studyMode === 'free' ? 'selected' : ''}>کرنومتر آزاد</option>
          </select>
          <input id="mlsStudyTopic" class="mls-input" style="max-width:220px;color:#0f172a;" value="${esc(sigState.studyTopic)}" placeholder="مبحث مطالعه (مثلاً مشتق)" ${sigState.studyActive ? 'disabled' : ''} />
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          ${!sigState.studyActive
            ? `<button type="button" class="mls-btn" id="mlsStudyStart" style="padding:11px 24px;font-size:14px;">▶ شروع مطالعه و ثبت حضور زنده</button>`
            : `<button type="button" class="mls-btn mls-btn-red" id="mlsStudyStop" style="padding:11px 24px;font-size:14px;">⏹ پایان و ثبت ساعت مطالعه</button>`
          }
        </div>
        <div id="mlsStudyMsg" style="font-size:12px;margin-top:8px;opacity:.9;"></div>
      </div>

      <div class="mls-grid2">
        <div class="mls-card">
          <div style="font-weight:800;font-size:13.5px;">👥 افراد آنلاین در سالن مطالعه</div>
          ${activeHtml}
        </div>
        <div class="mls-card">
          <div style="font-weight:800;font-size:13.5px;">🏆 بیشترین ساعت مطالعه امروز</div>
          ${lbHtml}
        </div>
      </div>

      <div class="mls-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <b style="font-size:13.5px;">🟩 تقویم حرارتی نظم مطالعه تو (۴۲ روز اخیر)</b>
          <span style="font-size:11.5px;color:#64748b;">کم ← زیاد</span>
        </div>
        <div class="mls-heatmap">${hmCells}</div>
      </div>
    `;

    async function stopStudySession(autoFinished = false) {
      if (sigState.studyTickTimer) { clearInterval(sigState.studyTickTimer); sigState.studyTickTimer = null; }
      if (sigState.studyPingTimer) { clearInterval(sigState.studyPingTimer); sigState.studyPingTimer = null; }
      const mins = Math.max(1, Math.round(sigState.studyElapsedSec / 60));
      sigState.studyActive = false;
      sigState.studyElapsedSec = 0;
      if (autoFinished) playGentleBell();

      if (!navigator.onLine) {
        await pushOfflineQueueItem({
          type: 'study_session',
          topic: sigState.studyTopic,
          duration_minutes: mins,
          day_key: getIranDateKey(),
        });
      } else {
        await fetch('/api/sig/study-hall/stop', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: sigState.studyTopic, duration_minutes: mins }),
        }).catch(() => {});
      }
      renderStudyHallTab(body);
    }

    body.querySelector('#mlsStudyStart')?.addEventListener('click', async () => {
      sigState.studyMode = body.querySelector('#mlsStudyMode').value;
      sigState.studyTopic = body.querySelector('#mlsStudyTopic').value.trim() || 'ریاضی کنکور';
      sigState.studyStartedAtSec = Math.floor(Date.now() / 1000);
      sigState.studyElapsedSec = 0;
      sigState.studySecondsLeft = sigState.studyMode === 'pomodoro50' ? 50 * 60 : 25 * 60;
      sigState.studyActive = true;

      const sendPing = () => {
        if (!navigator.onLine) return;
        fetch('/api/sig/study-hall/ping', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: sigState.studyTopic,
            mode: sigState.studyMode,
            started_at: sigState.studyStartedAtSec,
          }),
        }).catch(() => {});
      };

      sendPing();
      sigState.studyPingTimer = setInterval(sendPing, 25000);
      sigState.studyTickTimer = setInterval(() => {
        sigState.studyElapsedSec += 1;
        const clk = document.getElementById('mlsStudyClock');
        if (sigState.studyMode === 'free') {
          if (clk) clk.textContent = formatMMSS(sigState.studyElapsedSec);
        } else {
          sigState.studySecondsLeft -= 1;
          if (clk) clk.textContent = formatMMSS(sigState.studySecondsLeft);
          if (sigState.studySecondsLeft <= 0) {
            stopStudySession(true);
          }
        }
      }, 1000);

      renderStudyHallTab(body);
    });

    body.querySelector('#mlsStudyStop')?.addEventListener('click', () => stopStudySession(false));
  }

  // --------------------------------------------------------------------------
  // TAB 6: 100% OFFLINE PRACTICE & EXAM PWA MODE (IndexedDB + Auto-Sync)
  // --------------------------------------------------------------------------
  async function renderOfflineTab(body) {
    const pack = await idbGet('offline_pack');
    const queue = (await idbGet('sync_queue')) || [];

    body.innerHTML = `
      <div class="mls-card" style="background:linear-gradient(135deg,#0f172a,#064e3b);color:#ffffff;">
        <div style="font-weight:900;font-size:15.5px;">✈️ حالت آزمون و تمرین ۱۰۰٪ آفلاین مثلب (مخصوص مترو و قطعی اینترنت)</div>
        <p style="font-size:12.5px;opacity:.9;margin:6px 0 12px;">
          با یک کلیک، آزمون‌ها، دفترچه غلط، بانک تست تطبیقی و سوالات امتحان نهایی در حافظه <b>IndexedDB</b> گوشی/لپ‌تاپت ذخیره می‌شوند. حتی بدون اینترنت حل کن و به محض وصل شدن نت، کارنامه و دفترچه غلطت خودکار همگام‌سازی می‌شود!
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="mls-btn" id="mlsOffDownload" style="background:#10b981;" ${!navigator.onLine ? 'disabled' : ''}>⬇️ دانلود / بروزرسانی بسته آفلاین</button>
          <button type="button" class="mls-btn mls-btn-blue" id="mlsOffSync" ${!navigator.onLine || !queue.length ? 'disabled' : ''}>🔄 همگام‌سازی الان (${queue.length} مورد در صف)</button>
        </div>
        <div id="mlsOffStatus" style="font-size:12.5px;margin-top:8px;">
          ${pack ? `✅ بسته آفلاین آماده است (آپدیت: ${new Date(pack.downloaded_at).toLocaleString('fa-IR')}) — شامل ${(pack.exams || []).length} آزمون، ${(pack.mistakes || []).length} غلط دفترچه و ${(pack.cat_bank || []).length} تست کنکوری.` : '⚠️ هنوز بسته آفلاین روی این دستگاه دانلود نشده است.'}
        </div>
      </div>

      ${pack ? `
        <div class="mls-grid2" style="margin-bottom:12px;">
          <div class="mls-card" style="background:#ffffff;">
            <div style="font-weight:800;font-size:14px;">📝 آزمون تستی ۱۰۰٪ آفلاین</div>
            <p style="font-size:12px;color:#64748b;margin:4px 0 10px;">حل زمان‌دار با درصد، تراز و پاسخنامه کامل بدون نیاز به اینترنت.</p>
            <button type="button" class="mls-btn mls-btn-blue" id="mlsRunOffQuiz" style="width:100%;">شروع آزمون آفلاین (${(pack.exams?.[0]?.questions?.length || pack.cat_bank?.length || 0)} سوال)</button>
          </div>
          <div class="mls-card" style="background:#ffffff;">
            <div style="font-weight:800;font-size:14px;">📓 مرور دفترچه غلط آفلاین</div>
            <p style="font-size:12px;color:#64748b;margin:4px 0 10px;">سوالات غلطت را در مترو مرور کن؛ نتیجه تسلط بعداً خودکار سینک می‌شود.</p>
            <button type="button" class="mls-btn" id="mlsRunOffMistakes" style="width:100%;" ${!(pack.mistakes || []).length ? 'disabled' : ''}>شروع مرور (${(pack.mistakes || []).length} سوال)</button>
          </div>
        </div>
      ` : ''}

      <div id="mlsOffStage"></div>
    `;

    const statusEl = body.querySelector('#mlsOffStatus');
    const stage = body.querySelector('#mlsOffStage');

    body.querySelector('#mlsOffDownload')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      statusEl.textContent = '⏳ در حال دانلود بسته کامل تمرین آفلاین در حافظه دستگاه...';
      try {
        const res = await fetch('/api/sig/offline/pack', { credentials: 'same-origin' });
        const d = await res.json();
        if (!res.ok) throw new Error(d.detail || 'خطا');
        await idbSet('offline_pack', d);
        renderOfflineTab(body);
      } catch (err) {
        statusEl.textContent = `❌ خطا در دانلود بسته: ${err.message}`;
        e.target.disabled = false;
      }
    });

    body.querySelector('#mlsOffSync')?.addEventListener('click', async () => {
      statusEl.textContent = '⏳ در حال همگام‌سازی نتایج آفلاین با سرور...';
      const r = await trySyncOfflineQueue();
      if (r.synced) {
        statusEl.textContent = `✅ ${r.synced_count} مورد با موفقیت روی سرور ذخیره شد!`;
        setTimeout(() => renderOfflineTab(body), 1000);
      } else {
        statusEl.textContent = `⚠️ همگام‌سازی انجام نشد (${r.reason}). مطمئن شوید وارد حساب کاربری هستید.`;
      }
    });

    // Offline Quiz Runner
    body.querySelector('#mlsRunOffQuiz')?.addEventListener('click', () => {
      const targetExam = pack.exams && pack.exams.length && pack.exams[0].questions?.length ? pack.exams[0] : null;
      const qs = targetExam ? targetExam.questions : (pack.cat_bank || []).slice(0, 8);
      const examTitle = targetExam ? targetExam.title : 'آزمون جامع آفلاین مثلب';
      let idx = 0;
      const answers = {};
      const startedAt = Date.now();

      function renderOffQ() {
        const q = qs[idx];
        if (!q) return finishOffQuiz();
        stage.innerHTML = `
          <div class="mls-card" style="background:#ffffff;border:2px solid #2563eb;">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
              <span class="mls-pill mls-pill-blue">✈️ آفلاین • سوال ${idx + 1} از ${qs.length}</span>
              <span class="mls-pill mls-pill-amber">${esc(q.topic || 'ریاضی')}</span>
            </div>
            <div style="font-weight:800;font-size:14px;margin-bottom:10px;">${esc(q.text)}</div>
            <div id="mlsOffOpts"></div>
            <button type="button" class="mls-btn mls-btn-slate" id="mlsOffSkip" style="margin-top:10px;">نزده (سوال بعدی)</button>
          </div>
        `;
        const wrap = stage.querySelector('#mlsOffOpts');
        (q.options || []).forEach((oTxt, oi) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mls-opt';
          b.textContent = `${oi + 1}) ${oTxt}`;
          b.addEventListener('click', () => {
            answers[q.id] = oi;
            idx++;
            renderOffQ();
          });
          wrap.appendChild(b);
        });
        stage.querySelector('#mlsOffSkip').addEventListener('click', () => { idx++; renderOffQ(); });
      }

      async function finishOffQuiz() {
        let correct = 0, wrong = 0, blank = 0;
        const topicBreakdown = {};
        for (const q of qs) {
          const t = q.topic || 'عمومی';
          if (!topicBreakdown[t]) topicBreakdown[t] = { correct: 0, wrong: 0, blank: 0, total: 0 };
          topicBreakdown[t].total++;
          const ch = answers[q.id];
          if (ch === undefined || ch === null) { blank++; topicBreakdown[t].blank++; }
          else if (Number(ch) === Number(q.correct_index)) { correct++; topicBreakdown[t].correct++; }
          else { wrong++; topicBreakdown[t].wrong++; }
        }
        const pct = Math.round(((3 * correct - wrong) / Math.max(1, 3 * qs.length)) * 10000) / 100;
        const taraz = Math.round(Math.max(1000, Math.min(10000, 5000 + pct * 50)));
        const elapsed = Math.round((Date.now() - startedAt) / 1000);

        if (targetExam) {
          await pushOfflineQueueItem({
            type: 'offline_exam',
            idempotency_key: `off_${targetExam.id}_${Date.now()}`,
            exam_id: targetExam.id,
            answers,
            correct,
            wrong,
            blank,
            percentage: pct,
            estimated_taraz: taraz,
            topic_breakdown: topicBreakdown,
            elapsed_seconds: elapsed,
            created_at: new Date().toISOString(),
          });
          if (navigator.onLine) await trySyncOfflineQueue();
        }

        stage.innerHTML = `
          <div class="mls-card" style="background:#ecfdf5;border-color:#6ee7b7;">
            <div style="font-weight:900;font-size:15.5px;color:#065f46;">✅ کارنامه آفلاین: ${esc(examTitle)}</div>
            <div class="mls-grid2" style="margin:10px 0;">
              <div class="mls-stat"><div class="mls-stat-val">${taraz.toLocaleString('fa-IR')}</div><div class="mls-stat-lbl">تراز تخمینی</div></div>
              <div class="mls-stat"><div class="mls-stat-val">${pct}٪</div><div class="mls-stat-lbl">درصد با نمره منفی</div></div>
              <div class="mls-stat"><div class="mls-stat-val">${correct}✅ / ${wrong}❌ / ${blank}⚪</div><div class="mls-stat-lbl">صحیح / غلط / نزده</div></div>
            </div>
            <div style="font-size:12.5px;color:#047857;">${navigator.onLine ? '🟢 نتیجه با سرور همگام‌سازی شد.' : '✈️ نتیجه در صف آفلاین ذخیره شد و به محض وصل شدن اینترنت ارسال می‌شود.'}</div>
          </div>
        `;
      }

      renderOffQ();
    });

    // Offline Mistake Review Runner
    body.querySelector('#mlsRunOffMistakes')?.addEventListener('click', () => {
      const ms = pack.mistakes || [];
      let idx = 0;

      function nextM() {
        const m = ms[idx];
        if (!m) {
          stage.innerHTML = `<div class="mls-card" style="background:#ecfdf5;border-color:#6ee7b7;"><b>🎉 مرور آفلاین دفترچه غلط تمام شد! تغییرات در صف همگام‌سازی ذخیره شدند.</b></div>`;
          if (navigator.onLine) trySyncOfflineQueue();
          return;
        }
        stage.innerHTML = `
          <div class="mls-card" style="background:#ffffff;border:2px solid #059669;">
            <span class="mls-pill mls-pill-green">✈️ مرور آفلاین ${idx + 1} از ${ms.length} • ${esc(m.topic)}</span>
            <div style="font-weight:800;font-size:14px;margin:10px 0;">${esc(m.question_text)}</div>
            <div id="mlsOffMOpts"></div>
            <div id="mlsOffMFb" style="margin-top:8px;font-size:12.5px;"></div>
          </div>
        `;
        const ow = stage.querySelector('#mlsOffMOpts');
        const fb = stage.querySelector('#mlsOffMFb');
        (m.options || []).forEach((oTxt, oi) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mls-opt';
          b.textContent = `${oi + 1}) ${oTxt}`;
          b.addEventListener('click', async () => {
            ow.querySelectorAll('button').forEach((x) => { x.disabled = true; });
            const right = oi === Number(m.correct_index);
            b.classList.add(right ? 'right' : 'wrong');
            if (!right && ow.children[m.correct_index]) ow.children[m.correct_index].classList.add('right');
            await pushOfflineQueueItem({ type: 'mistake_review', id: m.id, is_correct: right });
            fb.innerHTML = `
              <b style="color:${right ? '#065f46' : '#991b1b'};">${right ? '✅ درست بود!' : '❌ اشتباه بود — دوباره مرور می‌شود.'}</b>
              ${m.explanation ? `<div style="margin-top:4px;">${esc(m.explanation)}</div>` : ''}
              <button type="button" class="mls-btn" id="mlsOffMNext" style="margin-top:8px;">سوال بعدی ←</button>
            `;
            fb.querySelector('#mlsOffMNext').addEventListener('click', () => { idx++; nextM(); });
          });
          ow.appendChild(b);
        });
      }
      nextM();
    });
  }

  // --------------------------------------------------------------------------
  // 3. Mount Button into Existing Floating Dock (or Create Dock if Standalone)
  // --------------------------------------------------------------------------
  function mountTrigger() {
    if (document.getElementById('mlsDockSigBtn')) return;
    const existingDock = document.getElementById('mlgDock');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'mlsDockSigBtn';
    btn.className = 'mls-fab';
    btn.textContent = '⚡ درخت مهارت، نمودار، نهایی و سالن مطالعه';
    btn.addEventListener('click', () => openSignatureHub('tree'));

    if (existingDock) {
      existingDock.insertAdjacentElement('afterbegin', btn);
    } else {
      const dock = document.createElement('div');
      dock.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99991;direction:rtl;';
      dock.appendChild(btn);
      document.body.appendChild(dock);
    }
  }

  async function detectAdmin() {
    try {
      const r = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (r.ok) {
        const d = await r.json();
        if (d?.authenticated) sigState.isAdmin = true;
      }
    } catch (_) {}
  }

  function init() {
    injectCss();
    buildModal();
    mountTrigger();
    detectAdmin();
    trySyncOfflineQueue();
    const obs = new MutationObserver(() => mountTrigger());
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
