/**
 * ============================================================================
 * MATHLAB v8.6 — All-in-One Frontend Module:
 *   1) Zero-Cost Forgot Password UI (Bale / Telegram / Email)
 *   2) Multi-Purchase & Burned/Expired Code Renewal UI (Quantity 1..5 + All Gateways)
 * ============================================================================
 * Upload next to index.html (replacing otp_ui.js).
 * Zero manual edits to app.js or payments.js required!
 */
(function () {
  if (window.__mlOtpUiVersion === '10.0.0') return;
  window.__mlOtpUiVersion = '10.0.0';
  window.__mlOtpUiLoaded = true;

  const STYLE_CSS = `
    .ml-otp-backdrop {
      position: fixed; inset: 0; z-index: 999999;
      background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(4px);
      display: none; align-items: center; justify-content: center; padding: 16px;
      direction: rtl; font-family: inherit; overflow-y: auto;
    }
    .ml-otp-backdrop.open { display: flex; }
    .ml-otp-card {
      width: 100%; max-width: 460px; max-height: 92vh; overflow-y: auto;
      background: #ffffff; color: #0f172a; border-radius: 18px; padding: 22px;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28); border: 1px solid #e2e8f0;
      position: relative; box-sizing: border-box;
    }
    .ml-otp-close {
      position: absolute; top: 14px; left: 14px; width: 32px; height: 32px;
      border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc;
      color: #475569; cursor: pointer; font-size: 18px; line-height: 1;
    }
    .ml-otp-title { margin: 0 0 6px; font-size: 18px; font-weight: 800; color: #1e293b; }
    .ml-otp-sub { margin: 0 0 14px; font-size: 13px; color: #64748b; line-height: 1.7; }
    .ml-otp-label { display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin: 10px 0 6px; }
    .ml-otp-input {
      width: 100%; box-sizing: border-box; padding: 11px 13px; border-radius: 11px;
      border: 1.5px solid #cbd5e1; font-size: 14px; outline: none; background: #f8fafc;
      font-family: inherit;
    }
    .ml-otp-input:focus { border-color: #2563eb; background: #ffffff; }
    .ml-otp-btn {
      width: 100%; margin-top: 14px; padding: 12px 14px; border-radius: 12px;
      border: none; background: #2563eb; color: #ffffff; font-weight: 700;
      font-size: 14px; cursor: pointer; font-family: inherit;
    }
    .ml-otp-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .ml-otp-tg-btn {
      display: none; width: 100%; box-sizing: border-box; text-align: center;
      margin-top: 10px; padding: 11px 14px; border-radius: 12px; text-decoration: none;
      background: #0284c7; color: #ffffff; font-weight: 700; font-size: 13.5px;
    }
    .ml-otp-tg-btn.visible { display: block; }
    .ml-otp-link {
      display: block; width: 100%; margin-top: 10px; background: transparent; border: none;
      color: #2563eb; font-size: 13px; font-weight: 600; cursor: pointer; text-align: center;
      padding: 6px; font-family: inherit;
    }
    .ml-otp-msg {
      margin-top: 12px; padding: 10px 12px; border-radius: 10px; font-size: 12.5px;
      line-height: 1.65; display: none;
    }
    .ml-otp-msg.ok { display: block; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
    .ml-otp-msg.err { display: block; background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    .ml-otp-inline-trigger {
      display: block; width: 100%; margin-top: 10px; padding: 10px 12px; border-radius: 12px;
      border: 1.5px dashed #93c5fd; background: #eff6ff; color: #1d4ed8;
      font-size: 13.5px; font-weight: 700; cursor: pointer; text-align: center;
      font-family: inherit;
    }
    .ml-otp-inline-trigger:hover { background: #dbeafe; }

    /* Multi-Purchase & Burned-Code Renewal UI */
    .ml-mp-card-btn {
      display: block; width: 100%; margin-top: 8px; padding: 9px 12px; border-radius: 11px;
      font-size: 13px; font-weight: 700; cursor: pointer; text-align: center;
      font-family: inherit; box-sizing: border-box; transition: filter .15s;
    }
    .ml-mp-card-btn:hover { filter: brightness(0.96); }
    .ml-mp-btn-renew {
      border: 1.5px solid #f59e0b; background: #fffbeb; color: #b45309;
    }
    .ml-mp-btn-extra {
      border: 1.5px solid #10b981; background: #ecfdf5; color: #047857;
    }
    .ml-mp-btn-multi {
      border: 1px dashed #cbd5e1; background: #f8fafc; color: #334155; font-size: 12px; padding: 7px 10px;
    }
    .ml-mp-qty-row {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px;
      margin: 12px 0;
    }
    .ml-mp-qty-controls { display: flex; align-items: center; gap: 8px; }
    .ml-mp-qty-btn {
      width: 34px; height: 34px; border-radius: 9px; border: 1px solid #cbd5e1;
      background: #ffffff; color: #0f172a; font-size: 18px; font-weight: 800; cursor: pointer;
    }
    .ml-mp-qty-val { min-width: 28px; text-align: center; font-size: 16px; font-weight: 800; }
    .ml-mp-price-box {
      background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px;
      margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;
    }
    .ml-mp-gw-list { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }
    .ml-mp-gw-opt {
      display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 11px;
      border: 1.5px solid #cbd5e1; background: #f8fafc; cursor: pointer; font-size: 13px; font-weight: 700;
    }
    .ml-mp-gw-opt.active { border-color: #2563eb; background: #eff6ff; color: #1d4ed8; }
    .ml-mp-card-info {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px;
      font-size: 12.5px; line-height: 1.8; margin: 10px 0;
    }
    .ml-mp-code-chip {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 8px 10px;
      margin-top: 6px; font-family: monospace; font-size: 13px; direction: ltr;
    }
    .ml-mp-copy-mini {
      padding: 4px 10px; border-radius: 7px; border: none; background: #2563eb;
      color: #fff; font-size: 11.5px; cursor: pointer; font-family: Tahoma, sans-serif;
    }
    .ml-mp-panel-box {
      margin: 14px 0; padding: 14px 16px; border-radius: 14px;
      background: linear-gradient(135deg, #eff6ff 0%, #ecfdf5 100%);
      border: 1.5px solid #93c5fd; direction: rtl;
    }
    .ml-mp-panel-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    }
    .ml-mp-badge {
      display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700;
    }
    .ml-mp-badge-ok { background: #dcfce7; color: #166534; }
    .ml-mp-badge-bad { background: #fee2e2; color: #991b1b; }
    .ml-mp-badge-warn { background: #fef3c7; color: #92400e; }
  `;

  function injectStyles() {
    if (document.getElementById('mlOtpStyles')) return;
    try {
      const style = document.createElement('style');
      style.id = 'mlOtpStyles';
      style.textContent = STYLE_CSS;
      document.head.appendChild(style);
    } catch (_) {}
  }

  function fmtToman(n) {
    return Number(n || 0).toLocaleString('fa-IR') + ' تومان';
  }

  function copyText(text, btn) {
    try {
      navigator.clipboard.writeText(text);
      if (btn) {
        const old = btn.textContent;
        btn.textContent = 'کپی شد ✓';
        setTimeout(() => { btn.textContent = old; }, 1400);
      }
    } catch (_) {}
  }

  // ==========================================================================
  // PART A: FORGOT PASSWORD MODAL & AUTO-ATTACH (Preserved from v8.5.2)
  // ==========================================================================

  function buildForgotModal() {
    if (document.getElementById('mlOtpModalBackdrop')) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'ml-otp-backdrop';
    backdrop.id = 'mlOtpModalBackdrop';
    backdrop.innerHTML = `
      <div class="ml-otp-card" role="dialog" aria-modal="true" aria-labelledby="mlOtpTitle">
        <button type="button" class="ml-otp-close" id="mlOtpCloseBtn" aria-label="بستن">×</button>
        <h3 class="ml-otp-title" id="mlOtpTitle">بازیابی رمز عبور</h3>
        <p class="ml-otp-sub">شماره موبایلی که با آن در مثلب ثبت‌نام کرده‌اید را وارد کنید تا کد ۶ رقمی به‌صورت خودکار صادر شود.</p>

        <div id="mlOtpStep1">
          <label class="ml-otp-label" for="mlOtpPhone1">شماره موبایل</label>
          <input id="mlOtpPhone1" class="ml-otp-input" type="tel" dir="ltr" placeholder="09123456789" autocomplete="tel" />
          <button type="button" class="ml-otp-btn" id="mlOtpSendBtn">ارسال کد بازیابی</button>
          <button type="button" class="ml-otp-link" id="mlOtpHaveCodeBtn">کد ۶ رقمی را از قبل دریافت کرده‌ام</button>
        </div>

        <div id="mlOtpStep2" style="display:none;">
          <a id="mlOtpTelegramBtn" class="ml-otp-tg-btn" href="#" target="_blank" rel="noopener noreferrer">
            ✈️ دریافت آنی کد از ربات تلگرام مثلب
          </a>

          <label class="ml-otp-label" for="mlOtpPhone2">شماره موبایل</label>
          <input id="mlOtpPhone2" class="ml-otp-input" type="tel" dir="ltr" placeholder="09123456789" />

          <label class="ml-otp-label" for="mlOtpCodeInput">کد تایید ۶ رقمی</label>
          <input id="mlOtpCodeInput" class="ml-otp-input" type="text" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="one-time-code" placeholder="مثلاً 482910" />

          <label class="ml-otp-label" for="mlOtpNewPass">رمز عبور جدید (حداقل ۶ کاراکتر)</label>
          <input id="mlOtpNewPass" class="ml-otp-input" type="password" autocomplete="new-password" placeholder="رمز جدید خود را وارد کنید" />

          <button type="button" class="ml-otp-btn" id="mlOtpConfirmBtn">ثبت رمز عبور جدید</button>
          <button type="button" class="ml-otp-link" id="mlOtpBackStep1Btn">← اصلاح شماره یا درخواست مجدد</button>
        </div>

        <div id="mlOtpMsg" class="ml-otp-msg"></div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const step1 = backdrop.querySelector('#mlOtpStep1');
    const step2 = backdrop.querySelector('#mlOtpStep2');
    const phone1 = backdrop.querySelector('#mlOtpPhone1');
    const phone2 = backdrop.querySelector('#mlOtpPhone2');
    const codeInput = backdrop.querySelector('#mlOtpCodeInput');
    const newPass = backdrop.querySelector('#mlOtpNewPass');
    const tgBtn = backdrop.querySelector('#mlOtpTelegramBtn');
    const msgBox = backdrop.querySelector('#mlOtpMsg');
    const sendBtn = backdrop.querySelector('#mlOtpSendBtn');
    const confirmBtn = backdrop.querySelector('#mlOtpConfirmBtn');

    function setMsg(text, isErr) {
      if (!text) {
        msgBox.className = 'ml-otp-msg';
        msgBox.textContent = '';
        return;
      }
      msgBox.className = 'ml-otp-msg ' + (isErr ? 'err' : 'ok');
      msgBox.textContent = text;
    }

    function openModal(prefillPhone) {
      if (prefillPhone) phone1.value = prefillPhone;
      step1.style.display = 'block';
      step2.style.display = 'none';
      tgBtn.classList.remove('visible');
      setMsg('');
      backdrop.classList.add('open');
      setTimeout(() => phone1.focus(), 50);
    }

    function closeModal() {
      backdrop.classList.remove('open');
    }

    window.openMathlabForgotPassword = openModal;

    backdrop.querySelector('#mlOtpCloseBtn').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });

    backdrop.querySelector('#mlOtpHaveCodeBtn').addEventListener('click', () => {
      if (phone1.value.trim()) phone2.value = phone1.value.trim();
      step1.style.display = 'none';
      step2.style.display = 'block';
      setMsg('');
      codeInput.focus();
    });

    backdrop.querySelector('#mlOtpBackStep1Btn').addEventListener('click', () => {
      step2.style.display = 'none';
      step1.style.display = 'block';
      setMsg('');
    });

    sendBtn.addEventListener('click', async () => {
      const phone = phone1.value.trim();
      if (!phone) return setMsg('لطفاً شماره موبایل خود را وارد کنید.', true);

      sendBtn.disabled = true;
      setMsg('در حال ارسال کد بازیابی...', false);
      try {
        const res = await fetch('/api/account/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMsg(data.error || data.detail || 'خطا در ارسال درخواست.', true);
          return;
        }
        phone2.value = phone;
        step1.style.display = 'none';
        step2.style.display = 'block';

        if (data.telegram_link) {
          tgBtn.href = data.telegram_link;
          tgBtn.classList.add('visible');
        } else {
          tgBtn.classList.remove('visible');
        }
        setMsg(data.message || 'کد بازیابی ارسال شد.', false);
      } catch {
        setMsg('ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید.', true);
      } finally {
        sendBtn.disabled = false;
      }
    });

    confirmBtn.addEventListener('click', async () => {
      const phone = phone2.value.trim();
      const otp_code = codeInput.value.trim();
      const new_password = newPass.value;

      confirmBtn.disabled = true;
      setMsg('در حال بررسی کد و ثبت رمز جدید...', false);
      try {
        const res = await fetch('/api/account/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, otp_code, new_password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMsg(data.error || data.detail || 'خطا در تغییر رمز عبور.', true);
          return;
        }
        setMsg(data.message || 'رمز عبور با موفقیت تغییر کرد.', false);
        setTimeout(() => closeModal(), 2000);
      } catch {
        setMsg('خطا در ارتباط با سرور.', true);
      } finally {
        confirmBtn.disabled = false;
      }
    });
  }

  function findAncestorWithPassword(el) {
    let cur = el.parentElement;
    let depth = 0;
    while (cur && cur !== document.body && depth < 6) {
      if (cur.querySelector('input[type="password"]')) return cur;
      cur = cur.parentElement;
      depth += 1;
    }
    return null;
  }

  function createForgotTrigger(container) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ml-otp-inline-trigger';
    btn.textContent = '🔑 رمز عبور را فراموش کرده‌ام';
    btn.style.display = 'block';
    btn.style.width = '100%';
    btn.style.marginTop = '10px';
    btn.style.padding = '10px 12px';
    btn.style.borderRadius = '12px';
    btn.style.border = '1.5px dashed #93c5fd';
    btn.style.background = '#eff6ff';
    btn.style.color = '#1d4ed8';
    btn.style.fontSize = '13.5px';
    btn.style.fontWeight = '700';
    btn.style.cursor = 'pointer';
    btn.addEventListener('click', () => {
      const scope = container || document;
      const phoneInput = scope.querySelector(
        'input[type="tel"], input[name*="phone"], input[id*="phone"], input[type="text"]'
      );
      const val = phoneInput ? phoneInput.value.trim() : '';
      window.openMathlabForgotPassword(/^09\d{9}$/.test(val) ? val : '');
    });
    return btn;
  }

  function attachForgotTrigger() {
    const buttons = Array.from(document.querySelectorAll('button, input[type="submit"]'));
    for (const submitBtn of buttons) {
      if (submitBtn.closest('#mlOtpModalBackdrop') || submitBtn.closest('#mlMpModalBackdrop')) continue;
      if (submitBtn.classList.contains('ml-otp-inline-trigger')) continue;

      const label = (submitBtn.textContent || submitBtn.value || '').replace(/\s+/g, ' ').trim();
      const isStudentLoginBtn =
        label.includes('ورود به پنل کاربری') ||
        (label.includes('ورود به حساب') && submitBtn.type === 'submit') ||
        (label === 'ورود' && submitBtn.type === 'submit');

      if (!isStudentLoginBtn) continue;

      const container = findAncestorWithPassword(submitBtn);
      if (!container) continue;

      const nextEl = submitBtn.nextElementSibling;
      if (nextEl && nextEl.classList.contains('ml-otp-inline-trigger')) continue;
      if (container.querySelector('.ml-otp-inline-trigger')) continue;

      submitBtn.insertAdjacentElement('afterend', createForgotTrigger(container));
    }
  }

  // ==========================================================================
  // PART B: MULTI-PURCHASE & BURNED-CODE RENEWAL SYSTEM (v8.6)
  // ==========================================================================

  const mpState = {
    courses: [],
    paymentConfig: { gateways: [], card_to_card: {} },
    authenticated: false,
    user: null,
    enrollments: [],
    walletBalance: 0,
    lastFetchAt: 0,
    fetching: false,
    pollTimer: null,
  };

  function getEnrollmentHealth(e) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (e.revoked) return { burned: true, label: 'مسدود شده', cls: 'ml-mp-badge-bad' };
    if (Number(e.expires_at || 0) > 0 && Number(e.expires_at) < nowSec) {
      return { burned: true, label: 'منقضی شده', cls: 'ml-mp-badge-bad' };
    }
    if (Number(e.max_devices || 2) > 0 && Number(e.active_devices || 0) >= Number(e.max_devices || 2)) {
      return { burned: true, label: 'ظرفیت دستگاه تکمیل', cls: 'ml-mp-badge-warn' };
    }
    return { burned: false, label: 'فعال', cls: 'ml-mp-badge-ok' };
  }

  async function refreshCatalogAndMe(force = false) {
    const now = Date.now();
    if (mpState.fetching) return;
    if (!force && mpState.lastFetchAt && now - mpState.lastFetchAt < 12000) return;

    mpState.fetching = true;
    try {
      const [cRes, mRes, wRes] = await Promise.all([
        fetch('/api/courses', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null),
        fetch('/api/account/me', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null),
        fetch('/api/growth/referral/me', { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : null).catch(() => null),
      ]);
      if (wRes && wRes.wallet) {
        mpState.walletBalance = Number(wRes.wallet.balance_toman || 0);
      }
      if (cRes && Array.isArray(cRes.courses)) {
        mpState.courses = cRes.courses;
        mpState.paymentConfig = cRes.payment_config || mpState.paymentConfig;
      }
      if (mRes) {
        mpState.authenticated = Boolean(mRes.authenticated);
        mpState.user = mRes.user || null;
        mpState.enrollments = Array.isArray(mRes.enrollments) ? mRes.enrollments : [];
      }
      mpState.lastFetchAt = Date.now();
      enhanceStorefrontCards();
      enhanceStudentDashboard();
    } finally {
      mpState.fetching = false;
    }
  }

  function stopPolling() {
    if (mpState.pollTimer) {
      clearInterval(mpState.pollTimer);
      mpState.pollTimer = null;
    }
  }

  function buildMultiPurchaseModal() {
    if (document.getElementById('mlMpModalBackdrop')) return;
    const backdrop = document.createElement('div');
    backdrop.className = 'ml-otp-backdrop';
    backdrop.id = 'mlMpModalBackdrop';
    backdrop.innerHTML = `
      <div class="ml-otp-card" role="dialog" aria-modal="true" aria-labelledby="mlMpTitle">
        <button type="button" class="ml-otp-close" id="mlMpCloseBtn" aria-label="بستن">×</button>
        <h3 class="ml-otp-title" id="mlMpTitle">خرید کد اشتراک جدید / خرید چندتایی</h3>
        <p class="ml-otp-sub" id="mlMpSub">هر اشتراک یک کد اختصاصی مستقل با ظرفیت دستگاه جداگانه صادر می‌کند (مناسب برای تمدید کد سوخته یا خرید هم‌زمان چند اشتراک).</p>

        <div id="mlMpCoursePickerWrap" style="display:none;margin-bottom:10px;">
          <label class="ml-otp-label" for="mlMpCourseSelect">انتخاب دوره</label>
          <select id="mlMpCourseSelect" class="ml-otp-input"></select>
        </div>

        <div id="mlMpFormSection">
          <div class="ml-mp-qty-row">
            <div>
              <div style="font-weight:800;font-size:13.5px;">تعداد کد اشتراک</div>
              <div style="font-size:11.5px;color:#64748b;" id="mlMpMetaLine">هر کد مجزا و مستقل است</div>
            </div>
            <div class="ml-mp-qty-controls">
              <button type="button" class="ml-mp-qty-btn" id="mlMpQtyMinus">−</button>
              <span class="ml-mp-qty-val" id="mlMpQtyVal">1</span>
              <button type="button" class="ml-mp-qty-btn" id="mlMpQtyPlus">+</button>
            </div>
          </div>

          <div class="ml-mp-price-box">
            <span style="font-size:13px;font-weight:700;color:#1e40af;">مبلغ قابل پرداخت:</span>
            <span style="font-size:17px;font-weight:900;color:#1d4ed8;" id="mlMpTotalPrice">۰ تومان</span>
          </div>
          <label id="mlMpWalletRow" style="display:none;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;margin-bottom:10px;font-size:12.5px;font-weight:700;color:#065f46;cursor:pointer;">
            <input type="checkbox" id="mlMpUseWallet" />
            <span id="mlMpWalletText">استفاده از موجودی کیف پول</span>
          </label>

          <label class="ml-otp-label">انتخاب روش پرداخت</label>
          <div class="ml-mp-gw-list" id="mlMpGwList"></div>

          <div id="mlMpC2cFields" style="display:none;">
            <div class="ml-mp-card-info" id="mlMpCardInfoBox"></div>
            <label class="ml-otp-label" for="mlMpReceiptNote">شماره پیگیری یا ۴ رقم آخر کارت واریزی</label>
            <input id="mlMpReceiptNote" class="ml-otp-input" type="text" placeholder="مثلاً کد پیگیری 123456 یا چهار رقم آخر کارت" />
            <label class="ml-otp-label" for="mlMpReceiptFile">تصویر فیش واریزی (اختیاری، حداکثر ۵ مگابایت)</label>
            <input id="mlMpReceiptFile" class="ml-otp-input" type="file" accept="image/*" />
          </div>

          <button type="button" class="ml-otp-btn" id="mlMpPayBtn">ادامه و پرداخت</button>
        </div>

        <div id="mlMpSmartBox" style="display:none;">
          <div class="ml-mp-card-info" id="mlMpSmartDetails"></div>
          <div id="mlMpSmartStatus" style="font-size:13px;font-weight:700;color:#0369a1;margin:10px 0;">⏳ در انتظار دریافت پیامک واریز بانک (بررسی خودکار هر ۵ ثانیه)...</div>
          <label class="ml-otp-label" for="mlMpSmartFallbackNote">اگر پیامک بانک با تاخیر آمد، کد پیگیری را دستی ثبت کنید:</label>
          <input id="mlMpSmartFallbackNote" class="ml-otp-input" type="text" placeholder="کد پیگیری واریز" />
          <button type="button" class="ml-otp-btn" id="mlMpSmartFallbackBtn" style="background:#0f766e;">ثبت دستی کد پیگیری</button>
        </div>

        <div id="mlMpResultBox" style="display:none;">
          <div style="font-weight:800;font-size:15px;color:#065f46;margin-bottom:8px;">✅ خرید با موفقیت ثبت شد!</div>
          <div id="mlMpResultCodes"></div>
          <button type="button" class="ml-otp-btn" id="mlMpDoneBtn" style="background:#059669;">بستن و بروزرسانی پنل</button>
        </div>

        <div id="mlMpMsg" class="ml-otp-msg"></div>
      </div>
    `;
    document.body.appendChild(backdrop);

    let currentCourse = null;
    let currentQty = 1;
    let selectedGw = '';
    let activeSmartOrderCode = '';

    const titleEl = backdrop.querySelector('#mlMpTitle');
    const subEl = backdrop.querySelector('#mlMpSub');
    const pickerWrap = backdrop.querySelector('#mlMpCoursePickerWrap');
    const courseSelect = backdrop.querySelector('#mlMpCourseSelect');
    const formSection = backdrop.querySelector('#mlMpFormSection');
    const smartBox = backdrop.querySelector('#mlMpSmartBox');
    const smartDetails = backdrop.querySelector('#mlMpSmartDetails');
    const smartStatus = backdrop.querySelector('#mlMpSmartStatus');
    const smartFallbackNote = backdrop.querySelector('#mlMpSmartFallbackNote');
    const smartFallbackBtn = backdrop.querySelector('#mlMpSmartFallbackBtn');
    const resultBox = backdrop.querySelector('#mlMpResultBox');
    const resultCodes = backdrop.querySelector('#mlMpResultCodes');
    const qtyValEl = backdrop.querySelector('#mlMpQtyVal');
    const metaLine = backdrop.querySelector('#mlMpMetaLine');
    const totalPriceEl = backdrop.querySelector('#mlMpTotalPrice');
    const gwListEl = backdrop.querySelector('#mlMpGwList');
    const c2cFields = backdrop.querySelector('#mlMpC2cFields');
    const cardInfoBox = backdrop.querySelector('#mlMpCardInfoBox');
    const receiptNoteInput = backdrop.querySelector('#mlMpReceiptNote');
    const receiptFileInput = backdrop.querySelector('#mlMpReceiptFile');
    const payBtn = backdrop.querySelector('#mlMpPayBtn');
    const walletRow = backdrop.querySelector('#mlMpWalletRow');
    const useWalletChk = backdrop.querySelector('#mlMpUseWallet');
    const walletText = backdrop.querySelector('#mlMpWalletText');
    const msgBox = backdrop.querySelector('#mlMpMsg');

    function setMsg(text, isErr) {
      if (!text) {
        msgBox.className = 'ml-otp-msg';
        msgBox.textContent = '';
        return;
      }
      msgBox.className = 'ml-otp-msg ' + (isErr ? 'err' : 'ok');
      msgBox.textContent = text;
    }

    function renderPricingAndGateways() {
      if (!currentCourse) return;
      const isPaid = Boolean(currentCourse.is_paid && currentCourse.effective_price_toman > 0);
      qtyValEl.textContent = String(currentQty);
      metaLine.textContent = `اعتبار هر کد: ${currentCourse.valid_days || 180} روز • حداکثر ${currentCourse.max_devices || 2} دستگاه`;
      const rawTotal = isPaid ? currentCourse.effective_price_toman * currentQty : 0;
      const canUseWallet = isPaid && mpState.walletBalance > 0;
      if (walletRow) {
        walletRow.style.display = canUseWallet ? 'flex' : 'none';
        if (walletText) walletText.textContent = `استفاده از کیف پول (موجودی: ${fmtToman(mpState.walletBalance)})`;
      }
      const afterWallet = canUseWallet && useWalletChk?.checked ? Math.max(0, rawTotal - mpState.walletBalance) : rawTotal;
      totalPriceEl.textContent = isPaid ? (afterWallet === 0 ? '۰ تومان (پرداخت کامل با کیف پول)' : fmtToman(afterWallet)) : 'رایگان';

      const gws = mpState.paymentConfig?.gateways || [];
      gwListEl.innerHTML = '';
      if (!isPaid) {
        selectedGw = 'free';
        c2cFields.style.display = 'none';
        payBtn.textContent = 'دریافت کد اشتراک رایگان جدید';
        return;
      }

      if (!gws.length) {
        gwListEl.innerHTML = '<div style="font-size:12.5px;color:#b91c1c;">هیچ درگاه پرداختی توسط مدیر سایت فعال نشده است.</div>';
        payBtn.disabled = true;
        return;
      }

      payBtn.disabled = false;
      if (!selectedGw || !gws.some((g) => g.id === selectedGw)) {
        selectedGw = gws[0].id;
      }

      for (const gw of gws) {
        const div = document.createElement('div');
        div.className = 'ml-mp-gw-opt' + (gw.id === selectedGw ? ' active' : '');
        div.textContent = (gw.id === selectedGw ? '● ' : '○ ') + (gw.title || gw.label || gw.name || gw.id);
        div.addEventListener('click', () => {
          selectedGw = gw.id;
          renderPricingAndGateways();
        });
        gwListEl.appendChild(div);
      }

      const card = mpState.paymentConfig?.card_to_card || {};
      if (selectedGw === 'card_to_card') {
        c2cFields.style.display = 'block';
        cardInfoBox.innerHTML = [
          card.card_number ? `<div>💳 شماره کارت: <b dir="ltr">${card.card_number}</b></div>` : '',
          card.card_holder ? `<div>👤 به نام: <b>${card.card_holder}</b></div>` : '',
          card.card_bank ? `<div>🏦 بانک: <b>${card.card_bank}</b></div>` : '',
          card.instructions ? `<div style="margin-top:4px;color:#475569;">${card.instructions}</div>` : '',
        ].join('');
        payBtn.textContent = `ثبت فیش برای ${currentQty} اشتراک (${fmtToman(currentCourse.effective_price_toman * currentQty)})`;
      } else {
        c2cFields.style.display = 'none';
        payBtn.textContent = selectedGw === 'smart_c2c'
          ? `دریافت مبلغ یکتا برای ${currentQty} اشتراک`
          : `پرداخت آنلاین ${fmtToman(currentCourse.effective_price_toman * currentQty)}`;
      }
    }

    function showIssuedCodes(codes, note) {
      stopPolling();
      formSection.style.display = 'none';
      smartBox.style.display = 'none';
      resultBox.style.display = 'block';
      resultCodes.innerHTML = '';
      if (note) {
        const p = document.createElement('p');
        p.style.cssText = 'font-size:13px;color:#334155;margin:0 0 10px;line-height:1.7;';
        p.textContent = note;
        resultCodes.appendChild(p);
      }
      for (const code of codes) {
        const chip = document.createElement('div');
        chip.className = 'ml-mp-code-chip';
        const span = document.createElement('span');
        span.textContent = code;
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'ml-mp-copy-mini';
        copyBtn.textContent = 'کپی کد';
        copyBtn.addEventListener('click', () => copyText(code, copyBtn));
        chip.appendChild(span);
        chip.appendChild(copyBtn);
        resultCodes.appendChild(chip);
      }
    }

    function startSmartC2cPolling(orderCode) {
      stopPolling();
      activeSmartOrderCode = orderCode;
      mpState.pollTimer = setInterval(async () => {
        try {
          const r = await fetch(`/api/payments/orders/${encodeURIComponent(orderCode)}/status`, {
            credentials: 'same-origin',
          });
          const d = await r.json().catch(() => ({}));
          if (d.status === 'paid' && d.issued_code_plain) {
            const list = String(d.issued_code_plain).split(/\s*,\s*/).filter(Boolean);
            showIssuedCodes(list, `پرداخت سفارش ${orderCode} تایید شد و ${list.length} کد اشتراک مستقل در پنل شما فعال گردید.`);
            refreshCatalogAndMe(true);
          } else if (d.status === 'expired') {
            stopPolling();
            smartStatus.textContent = '⏱ مهلت واریز این سفارش تمام شد؛ لطفاً دوباره سفارش جدید بسازید.';
          } else if (Number(d.remaining_seconds || 0) > 0) {
            const m = Math.floor(d.remaining_seconds / 60);
            const s = d.remaining_seconds % 60;
            smartStatus.textContent = `⏳ در انتظار پیامک واریز بانک (زمان باقی‌مانده: ${m}:${String(s).padStart(2, '0')})...`;
          }
        } catch (_) {}
      }, 5000);
    }

    async function openMultiPurchaseModal(courseId, initialQty = 1, reasonText = '') {
      stopPolling();
      setMsg('');
      await refreshCatalogAndMe(true);

      if (!mpState.authenticated) {
        backdrop.classList.add('open');
        formSection.style.display = 'none';
        smartBox.style.display = 'none';
        resultBox.style.display = 'none';
        pickerWrap.style.display = 'none';
        titleEl.textContent = 'ورود به حساب کاربری لازم است';
        subEl.textContent = 'برای خرید مجدد دوره، تمدید کد سوخته یا خرید چندتایی ابتدا وارد حساب کاربری خود شوید.';
        setMsg('ابتدا از دکمه «ورود / ثبت‌نام» بالای صفحه وارد شوید و سپس دوباره کلیک کنید.', true);
        return;
      }

      const paidCourses = mpState.courses.filter((c) => c.is_paid && c.effective_price_toman > 0);
      currentCourse = mpState.courses.find((c) => c.id === courseId) || paidCourses[0] || mpState.courses[0] || null;
      if (!currentCourse) {
        backdrop.classList.add('open');
        formSection.style.display = 'none';
        setMsg('هیچ دوره فعالی برای خرید پیدا نشد.', true);
        return;
      }

      if (!courseId && paidCourses.length > 0) {
        pickerWrap.style.display = 'block';
        courseSelect.innerHTML = '';
        for (const c of paidCourses) {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.title} — ${fmtToman(c.effective_price_toman)}`;
          if (c.id === currentCourse.id) opt.selected = true;
          courseSelect.appendChild(opt);
        }
      } else {
        pickerWrap.style.display = 'none';
      }

      currentQty = Math.max(1, Math.min(5, Number(initialQty || 1)));
      titleEl.textContent = `خرید کد جدید: ${currentCourse.title}`;
      subEl.textContent = reasonText || 'هر اشتراک یک کد اختصاصی مستقل صادر می‌کند و به کدهای قبلی شما آسیبی نمی‌زند.';
      formSection.style.display = 'block';
      smartBox.style.display = 'none';
      resultBox.style.display = 'none';
      receiptNoteInput.value = '';
      receiptFileInput.value = '';
      renderPricingAndGateways();
      backdrop.classList.add('open');
    }

    window.openMathlabMultiPurchase = openMultiPurchaseModal;

    function closeModal() {
      stopPolling();
      backdrop.classList.remove('open');
    }

    backdrop.querySelector('#mlMpCloseBtn').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
    backdrop.querySelector('#mlMpDoneBtn').addEventListener('click', () => {
      closeModal();
      window.location.reload();
    });

    courseSelect.addEventListener('change', () => {
      const found = mpState.courses.find((c) => c.id === courseSelect.value);
      if (found) {
        currentCourse = found;
        titleEl.textContent = `خرید کد جدید: ${currentCourse.title}`;
        renderPricingAndGateways();
      }
    });

    backdrop.querySelector('#mlMpQtyMinus').addEventListener('click', () => {
      if (currentQty > 1) { currentQty -= 1; renderPricingAndGateways(); }
    });
    backdrop.querySelector('#mlMpQtyPlus').addEventListener('click', () => {
      if (currentQty < 5) { currentQty += 1; renderPricingAndGateways(); }
    });
    if (useWalletChk) useWalletChk.addEventListener('change', () => renderPricingAndGateways());

    payBtn.addEventListener('click', async () => {
      if (!currentCourse) return;
      setMsg('');
      payBtn.disabled = true;

      try {
        // Free course renewal (e.g. if free code burned/expired)
        if (!currentCourse.is_paid || currentCourse.effective_price_toman <= 0) {
          const r = await fetch(`/api/courses/${encodeURIComponent(currentCourse.id)}/enroll-free`, {
            method: 'POST',
            credentials: 'same-origin',
          });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) { setMsg(d.detail || d.error || 'خطا در صدور کد.', true); return; }
          showIssuedCodes([d.access_code], 'کد جدید دوره رایگان شما صادر شد:');
          refreshCatalogAndMe(true);
          return;
        }

        let receiptUrl = '';
        if (selectedGw === 'card_to_card' && receiptFileInput.files && receiptFileInput.files[0]) {
          setMsg('در حال آپلود تصویر فیش واریزی...', false);
          const fd = new FormData();
          fd.append('file', receiptFileInput.files[0]);
          const upRes = await fetch('/api/account/upload-receipt', {
            method: 'POST',
            credentials: 'same-origin',
            body: fd,
          });
          const upData = await upRes.json().catch(() => ({}));
          if (!upRes.ok) {
            setMsg(upData.detail || 'خطا در آپلود فیش؛ کد پیگیری را متنی وارد کنید.', true);
            return;
          }
          receiptUrl = upData.receipt_url || '';
        }

        setMsg('در حال ثبت سفارش...', false);
        const res = await fetch('/api/payments/checkout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            course_id: currentCourse.id,
            gateway: selectedGw,
            quantity: currentQty,
            force_new: true,
            use_wallet: Boolean(useWalletChk && useWalletChk.checked),
            receipt_note: receiptNoteInput.value.trim(),
            receipt_url: receiptUrl,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMsg(data.detail || data.error || 'خطا در ثبت سفارش.', true);
          return;
        }

        if (data.mode === 'redirect' && data.payment_url) {
          setMsg('در حال انتقال به درگاه پرداخت...', false);
          window.location.href = data.payment_url;
          return;
        }

        if (data.mode === 'card_to_card') {
          showIssuedCodes([], `${data.message || 'فیش ثبت شد.'} (کد سفارش: ${data.order_code})`);
          return;
        }

        if (data.mode === 'smart_c2c') {
          setMsg('');
          formSection.style.display = 'none';
          smartBox.style.display = 'block';
          const c = data.card || {};
          smartDetails.innerHTML = [
            `<div>🆔 کد سفارش: <b dir="ltr">${data.order_code}</b> (${data.quantity || currentQty} اشتراک)</div>`,
            `<div>💰 <b>مبلغ دقیق واریزی (حتماً عین همین عدد):</b> <b style="color:#b91c1c;font-size:15px;">${fmtToman(data.payable_amount_toman)}</b></div>`,
            c.card_number ? `<div>💳 شماره کارت: <b dir="ltr">${c.card_number}</b></div>` : '',
            c.card_holder ? `<div>👤 به نام: <b>${c.card_holder}</b></div>` : '',
          ].join('');
          startSmartC2cPolling(data.order_code);
          return;
        }

        if (data.mode === 'free' && (data.issued_codes || data.access_code)) {
          const list = Array.isArray(data.issued_codes) ? data.issued_codes : String(data.access_code).split(/\s*,\s*/).filter(Boolean);
          showIssuedCodes(list, data.wallet_paid ? 'پرداخت کامل از کیف پول انجام شد و کدهای اشتراک شما صادر گردید:' : 'کد اشتراک شما فعال شد:');
          refreshCatalogAndMe(true);
        }
      } catch {
        setMsg('ارتباط با سرور برقرار نشد.', true);
      } finally {
        payBtn.disabled = false;
      }
    });

    smartFallbackBtn.addEventListener('click', async () => {
      if (!activeSmartOrderCode) return;
      const note = smartFallbackNote.value.trim();
      if (note.length < 4) return setMsg('کد پیگیری معتبر وارد کنید.', true);
      smartFallbackBtn.disabled = true;
      try {
        const r = await fetch(`/api/payments/orders/${encodeURIComponent(activeSmartOrderCode)}/manual-receipt`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt_note: note }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return setMsg(d.detail || 'خطا در ثبت کد پیگیری.', true);
        showIssuedCodes([], d.message || 'کد پیگیری ثبت شد و پس از تایید مدرس کدها فعال می‌شوند.');
      } finally {
        smartFallbackBtn.disabled = false;
      }
    });
  }

  // Match a DOM card element to one of mpState.courses
  function findCourseForCard(cardEl) {
    if (!mpState.courses.length) return null;
    const explicitId =
      cardEl.dataset?.courseId ||
      cardEl.querySelector('[data-course-id]')?.getAttribute('data-course-id') ||
      cardEl.querySelector('[data-id]')?.getAttribute('data-id');
    if (explicitId) {
      const byId = mpState.courses.find((c) => c.id === explicitId);
      if (byId) return byId;
    }

    const headings = Array.from(cardEl.querySelectorAll('h1, h2, h3, h4, .course-title, strong, b'));
    for (const h of headings) {
      const txt = (h.textContent || '').trim();
      if (!txt) continue;
      const matched = mpState.courses.find((c) => c.title.trim() === txt);
      if (matched) return matched;
    }
    return null;
  }

  // Inject "خرید کد جدید / تمدید" and "خرید چندتایی" buttons on Storefront Course Cards
  function enhanceStorefrontCards() {
    if (!mpState.courses.length) return;
    const actionBtns = Array.from(document.querySelectorAll('button'));
    for (const btn of actionBtns) {
      if (btn.closest('#mlOtpModalBackdrop') || btn.closest('#mlMpModalBackdrop') || btn.closest('.ml-mp-panel-box')) continue;
      if (btn.classList.contains('ml-mp-card-btn') || btn.classList.contains('ml-otp-inline-trigger')) continue;

      const label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      const isEnrolledCardBtn =
        label.includes('ورود به دوره') ||
        label.includes('پنل من') ||
        label.includes('خریداری شده') ||
        label.includes('ثبت‌نام شده');
      const isNormalBuyBtn =
        label.includes('خرید دوره') ||
        label.includes('مشاهده سرفصل و خرید');

      if (!isEnrolledCardBtn && !isNormalBuyBtn) continue;

      const card = btn.closest('article, .course-card, .card, li, div');
      if (!card) continue;
      const container = findCourseForCard(card) ? card : (card.parentElement && findCourseForCard(card.parentElement) ? card.parentElement : null);
      if (!container) continue;
      if (container.querySelector('.ml-mp-card-btn')) continue;

      const course = findCourseForCard(container);
      if (!course || !course.is_paid || course.effective_price_toman <= 0) continue;

      const myEnrolls = mpState.enrollments.filter((e) => e.course_id === course.id);
      const hasBurned = myEnrolls.some((e) => getEnrollmentHealth(e).burned);

      const extraBtn = document.createElement('button');
      extraBtn.type = 'button';

      if (hasBurned) {
        extraBtn.className = 'ml-mp-card-btn ml-mp-btn-renew';
        extraBtn.textContent = '🔄 کد قبلی سوخته/تکمیل شده — خرید کد جدید';
        extraBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          window.openMathlabMultiPurchase(
            course.id,
            1,
            'کد قبلی شما منقضی، مسدود یا ظرفیت دستگاهش تکمیل شده است؛ با این خرید یک کد جدید و مستقل دریافت می‌کنید.'
          );
        });
      } else if (isEnrolledCardBtn || myEnrolls.length > 0) {
        extraBtn.className = 'ml-mp-card-btn ml-mp-btn-extra';
        extraBtn.textContent = `➕ خرید کد اشتراک اضافه (${myEnrolls.length} کد دارید)`;
        extraBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          window.openMathlabMultiPurchase(
            course.id,
            1,
            'می‌توانید برای این دوره کد اشتراک اضافی یا چند کد هم‌زمان (۱ تا ۵ عدد) خریداری کنید.'
          );
        });
      } else {
        extraBtn.className = 'ml-mp-card-btn ml-mp-btn-multi';
        extraBtn.textContent = '🛒 خرید چندتایی (۲ تا ۵ کد هم‌زمان)';
        extraBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          window.openMathlabMultiPurchase(
            course.id,
            2,
            'می‌توانید چند کد اشتراک مستقل برای این دوره را یک‌جا خریداری کنید.'
          );
        });
      }

      btn.insertAdjacentElement('afterend', extraBtn);
    }
  }

  // Inject "مدیریت همه کدها + خرید کد اضافه / تمدید کد سوخته" inside Student Dashboard
  function enhanceStudentDashboard() {
    if (!mpState.authenticated) return;
    if (document.getElementById('mlMpDashboardPanel')) return;

    // Detect when Student Dashboard view is visible
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4'));
    const dashHeading = headings.find((h) => {
      if (h.offsetParent === null) return false;
      const t = (h.textContent || '').trim();
      return t.includes('دوره‌های من') || t.includes('پنل کاربری من') || t.includes('کدهای اشتراک');
    });
    if (!dashHeading || !dashHeading.parentElement) return;

    const panel = document.createElement('div');
    panel.id = 'mlMpDashboardPanel';
    panel.className = 'ml-mp-panel-box';

    const head = document.createElement('div');
    head.className = 'ml-mp-panel-head';

    const left = document.createElement('div');
    left.innerHTML = `<div style="font-weight:800;font-size:14px;color:#1e3a8a;">🎟️ خرید کد اضافه یا تمدید کد سوخته (${mpState.enrollments.length} اشتراک ثبت‌شده)</div>
      <div style="font-size:12px;color:#475569;margin-top:2px;">اگر کد دوره‌تان سوخته، مسدود شده یا نیاز به کد اضافه دارید، از اینجا کد جدید مستقل بخرید.</div>`;

    const buyAnyBtn = document.createElement('button');
    buyAnyBtn.type = 'button';
    buyAnyBtn.className = 'ml-mp-card-btn ml-mp-btn-extra';
    buyAnyBtn.style.cssText = 'width:auto;margin:0;padding:8px 14px;';
    buyAnyBtn.textContent = '➕ خرید کد اشتراک جدید';
    buyAnyBtn.addEventListener('click', () => window.openMathlabMultiPurchase('', 1, ''));

    head.appendChild(left);
    head.appendChild(buyAnyBtn);
    panel.appendChild(head);

    // Show full list of enrollments (guarantees multiple codes per same course are ALL visible!)
    if (mpState.enrollments.length > 0) {
      const listWrap = document.createElement('div');
      listWrap.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px;';

      for (const e of mpState.enrollments) {
        const health = getEnrollmentHealth(e);
        const row = document.createElement('div');
        row.style.cssText = 'background:#ffffff;border:1px solid #cbd5e1;border-radius:11px;padding:10px 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;';

        const info = document.createElement('div');
        info.innerHTML = `<div style="font-weight:800;font-size:13px;color:#0f172a;">${e.course_title || 'دوره'} <span class="ml-mp-badge ${health.cls}">${health.label}</span></div>
          <div style="font-size:11.5px;color:#64748b;margin-top:2px;">دستگاه‌های فعال: ${e.active_devices || 0} از ${e.max_devices || 2}</div>`;

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;';

        if (e.access_code_plain) {
          const codeTag = document.createElement('code');
          codeTag.style.cssText = 'background:#f1f5f9;padding:4px 8px;border-radius:7px;font-size:12px;direction:ltr;';
          codeTag.textContent = e.access_code_plain;

          const cpBtn = document.createElement('button');
          cpBtn.type = 'button';
          cpBtn.className = 'ml-mp-copy-mini';
          cpBtn.textContent = 'کپی';
          cpBtn.addEventListener('click', () => copyText(e.access_code_plain, cpBtn));

          actions.appendChild(codeTag);
          actions.appendChild(cpBtn);
        }

        if (e.is_paid || health.burned) {
          const rebuyBtn = document.createElement('button');
          rebuyBtn.type = 'button';
          rebuyBtn.className = 'ml-mp-copy-mini';
          rebuyBtn.style.background = health.burned ? '#d97706' : '#059669';
          rebuyBtn.textContent = health.burned ? '🔄 خرید کد جایگزین' : '➕ کد اضافه';
          rebuyBtn.addEventListener('click', () => {
            window.openMathlabMultiPurchase(
              e.course_id,
              1,
              health.burned
                ? 'کد قبلی شما دیگر قابل استفاده نیست؛ با ثبت این خرید یک کد کاملاً جدید و مستقل دریافت می‌کنید.'
                : 'خرید کد اشتراک اضافی و مستقل برای همین دوره.'
            );
          });
          actions.appendChild(rebuyBtn);
        }

        row.appendChild(info);
        row.appendChild(actions);
        listWrap.appendChild(row);
      }

      panel.appendChild(listWrap);
    }

    dashHeading.insertAdjacentElement('afterend', panel);
  }

  let debounceTimer = null;
  function scheduleScan() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      attachForgotTrigger();
      enhanceStorefrontCards();
      enhanceStudentDashboard();
    }, 80);
  }

  function init() {
    injectStyles();
    buildForgotModal();
    buildMultiPurchaseModal();
    attachForgotTrigger();
    refreshCatalogAndMe(true);

    const obs = new MutationObserver(() => scheduleScan());
    obs.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden'],
    });

    window.addEventListener('hashchange', () => {
      refreshCatalogAndMe(true);
      scheduleScan();
    });
    document.addEventListener('click', () => setTimeout(scheduleScan, 100), true);

    // Auto-load MATHLAB v9.0 Growth Suite + v10.0 Signature Suite (no extra tags needed in index.html!)
    if (!window.__mlGrowthSuiteLoaded && !document.getElementById('mlGrowthSuiteScript')) {
      const s = document.createElement('script');
      s.id = 'mlGrowthSuiteScript';
      s.src = '/growth_suite_ui.js?v=10';
      s.defer = true;
      document.body.appendChild(s);
    }
    if (!window.__mlSignatureSuiteLoaded && !document.getElementById('mlSignatureSuiteScript')) {
      const s2 = document.createElement('script');
      s2.id = 'mlSignatureSuiteScript';
      s2.src = '/signature_suite_ui.js?v=10';
      s2.defer = true;
      document.body.appendChild(s2);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
