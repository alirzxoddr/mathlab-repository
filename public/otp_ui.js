/**
 * MATHLAB v8.5.2 — Bulletproof Zero-Cost Forgot Password UI Widget (RTL Persian)
 */
(function () {
  if (window.__mlOtpUiVersion === '8.5.2') return;
  window.__mlOtpUiVersion = '8.5.2';
  window.__mlOtpUiLoaded = true;

  const STYLE_CSS = `
    .ml-otp-backdrop {
      position: fixed; inset: 0; z-index: 999999;
      background: rgba(15, 23, 42, 0.58); backdrop-filter: blur(4px);
      display: none; align-items: center; justify-content: center; padding: 16px;
      direction: rtl; font-family: inherit;
    }
    .ml-otp-backdrop.open { display: flex; }
    .ml-otp-card {
      width: 100%; max-width: 420px; background: #ffffff; color: #0f172a;
      border-radius: 18px; padding: 22px; box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25);
      border: 1px solid #e2e8f0; position: relative;
    }
    .ml-otp-close {
      position: absolute; top: 14px; left: 14px; width: 32px; height: 32px;
      border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc;
      color: #475569; cursor: pointer; font-size: 18px; line-height: 1;
    }
    .ml-otp-title { margin: 0 0 6px; font-size: 18px; font-weight: 800; color: #1e293b; }
    .ml-otp-sub { margin: 0 0 16px; font-size: 13px; color: #64748b; line-height: 1.7; }
    .ml-otp-label { display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin: 10px 0 6px; }
    .ml-otp-input {
      width: 100%; box-sizing: border-box; padding: 11px 13px; border-radius: 11px;
      border: 1.5px solid #cbd5e1; font-size: 14px; outline: none; background: #f8fafc;
    }
    .ml-otp-input:focus { border-color: #2563eb; background: #ffffff; }
    .ml-otp-btn {
      width: 100%; margin-top: 14px; padding: 12px 14px; border-radius: 12px;
      border: none; background: #2563eb; color: #ffffff; font-weight: 700;
      font-size: 14px; cursor: pointer;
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
      padding: 6px;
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

  function buildModal() {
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

  function createTriggerButton(container) {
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

  function autoAttachTrigger() {
    const buttons = Array.from(document.querySelectorAll('button, input[type="submit"]'));
    for (const submitBtn of buttons) {
      if (submitBtn.closest('#mlOtpModalBackdrop')) continue;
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

      submitBtn.insertAdjacentElement('afterend', createTriggerButton(container));
    }
  }

  function init() {
    injectStyles();
    buildModal();
    autoAttachTrigger();
    const obs = new MutationObserver(() => autoAttachTrigger());
    obs.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden'],
    });
    document.addEventListener('click', () => setTimeout(autoAttachTrigger, 60), true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
