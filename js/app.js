/**
 * FOX Online — Public Customer Portal App (v2.0)
 * - Loads live services & real-time queue counts from SQLite backend
 * - Customer Auth: Google Sign-In + WhatsApp Phone & Password + My Orders Queue Position
 * - Strict Mandatory Field Validation + Branded Vodafone Cash & InstaPay + Mandatory Receipt
 * - Direct WhatsApp Order Dispatch (01558565832) with ALL fields + clickable receipt image link
 */
(function () {
  'use strict';

  const CFG = {
    whatsappNumber: '01558565832',
    whatsappIntl: '201558565832',
    vodafoneCashNumber: '01055376782',
    instapayUrl: 'https://ipn.eg/S/elsayed_allam_699/instapay/1aoivT',
    instapayHandle: 'elsayed_allam_699@instapay',
  };

  const CATEGORIES = [
    { id: 'all',           name: 'كل الخدمات',                     icon: 'layout-grid' },
    { id: 'military',      name: 'التجنيد والتعبئة',               icon: 'shield-check' },
    { id: 'digital_egypt', name: 'مصر الرقمية والأحوال المدنية',   icon: 'landmark' },
    { id: 'moi_traffic',   name: 'المرور والداخلية والشهر العقاري', icon: 'car' },
    { id: 'student',       name: 'الخدمات الطلابية والتنسيق',      icon: 'graduation-cap' },
    { id: 'bills',         name: 'الإنترنت والرصيد والفواتير',     icon: 'wifi' },
    { id: 'games',         name: 'شحن الألعاب والبطاقات',          icon: 'gamepad-2' },
  ];

  const VODA_SVG = `<svg width="22" height="22" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="15" fill="#fff"/><path d="M17.2 7.5C12.3 7.8 8.8 11.7 8.8 16.5C8.8 21.1 12.2 24.5 16.7 24.5C20.5 24.5 23.4 21.8 23.4 18.2C23.4 14.9 20.9 12.6 17.7 12.6C16.8 12.6 16.1 12.8 15.6 13.1C15.9 10.6 17.6 8.8 19.9 8.2C19.1 7.7 18.2 7.4 17.2 7.5Z" fill="#E60000"/></svg>`;
  const INSTA_SVG = `<svg width="22" height="22" viewBox="0 0 32 32" fill="none"><rect x="1" y="1" width="30" height="30" rx="8" fill="#fff"/><path d="M9 11H19L16 15H6L9 11Z" fill="#5B21B6"/><path d="M13 17H23L20 21H10L13 17Z" fill="#F97316"/><circle cx="23.5" cy="12.5" r="2.5" fill="#F97316"/></svg>`;
  const GOOGLE_SVG = `<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.29 14.3A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.3V6.6H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.4l4-3.1z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4 3.1c.94-2.84 3.59-4.95 6.71-4.95z"/></svg>`;

  let SERVICES = [];
  let QUEUE = { totalWaiting: 0, byService: {} };
  let activeCat = 'all';
  let currentService = null;
  let selectedPayment = '';
  let receiptDataUrl = '';
  let attachmentFiles = {};
  let AUTH_TOKEN = localStorage.getItem('fox_online_token') || '';
  let CURRENT_USER = null;
  let AUTH_MODE = 'login'; // 'login' | 'register' | 'google'

  function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function toEnDigits(str) { return String(str || '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))); }
  function refreshIcons() { try { if (window.lucide) window.lucide.createIcons(); } catch {} }

  window.toggleTheme = function () {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('fox_online_theme', next);
  };
  document.documentElement.setAttribute('data-theme', localStorage.getItem('fox_online_theme') || 'dark');

  async function api(url, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (AUTH_TOKEN) headers['Authorization'] = 'Bearer ' + AUTH_TOKEN;
    if (typeof window.FOX_API === 'function') return window.FOX_API(url, { ...opts, headers });
    const r = await fetch('.' + url, { ...opts, headers });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data: d };
  }

  // ===== LIVE QUEUE & SERVICES =====
  function updateQueueRibbon() {
    const dot = document.getElementById('q-dot');
    const txt = document.getElementById('q-live-text');
    if (!txt) return;
    if (QUEUE.totalWaiting > 0) {
      dot?.classList.add('busy');
      txt.innerHTML = `طابور التنفيذ المباشر الآن: <strong class="num" style="color:var(--warning);">${QUEUE.totalWaiting}</strong> ${QUEUE.totalWaiting === 1 ? 'طلب' : 'طلبات'} قيد الانتظار والتنفيذ`;
    } else {
      dot?.classList.remove('busy');
      txt.innerHTML = `طابور التنفيذ المباشر الآن: <strong style="color:var(--success);">لا يوجد انتظار (0) — التنفيذ فوري الآن!</strong>`;
    }
  }

  async function loadServicesAndQueue() {
    const { ok, data } = await api('/api/services');
    if (!ok) return;
    SERVICES = data.services || [];
    QUEUE = data.queue || { totalWaiting: 0, byService: {} };
    updateQueueRibbon();
    renderCategories();
    renderServices();
  }

  async function pollQueue() {
    const { ok, data } = await api('/api/queue');
    if (!ok || !data.queue) return;
    const changed = data.queue.totalWaiting !== QUEUE.totalWaiting;
    QUEUE = data.queue;
    updateQueueRibbon();
    if (changed) {
      SERVICES.forEach(s => { s.queueCount = QUEUE.byService[s.id] || 0; });
      renderServices();
    }
  }

  function renderCategories() {
    const el = document.getElementById('cat-tabs');
    el.innerHTML = CATEGORIES.map(c => {
      const count = c.id === 'all' ? SERVICES.length : SERVICES.filter(s => s.category === c.id).length;
      return `<button type="button" class="cat-tab ${activeCat === c.id ? 'active' : ''}" onclick="setCategory('${c.id}')">
        <i data-lucide="${c.icon}" width="16" height="16"></i>
        <span>${esc(c.name)}</span>
        <span class="cat-count num">${count}</span>
      </button>`;
    }).join('');
    refreshIcons();
  }

  window.setCategory = function (id) {
    activeCat = id;
    renderCategories();
    renderServices();
  };

  function getServicePoster(s) {
    const MAP = {
      military:      { bg: 'linear-gradient(135deg,#1e293b 0%,#0f172a 60%,#431407 100%)', accent: '#EA580C', label: 'التجنيد والتعبئة', svg: `<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><path d="M32 6L52 14V30C52 44 43 53 32 58C21 53 12 44 12 30V14L32 6Z" stroke="#EA580C" stroke-width="2.5" fill="rgba(234,88,12,0.14)"/><path d="M24 31L30 37L41 25" stroke="#F8FAFC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>` },
      digital_egypt: { bg: 'linear-gradient(135deg,#0f172a 0%,#134e4a 100%)', accent: '#0D9488', label: 'مصر الرقمية', svg: `<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><rect x="14" y="10" width="36" height="44" rx="5" stroke="#2DD4BF" stroke-width="2.5" fill="rgba(13,148,136,0.16)"/><line x1="22" y1="22" x2="42" y2="22" stroke="#F8FAFC" stroke-width="2.5" stroke-linecap="round"/><line x1="22" y1="31" x2="42" y2="31" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="43" r="5" stroke="#EA580C" stroke-width="2.5"/></svg>` },
      moi_traffic:   { bg: 'linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%)', accent: '#3B82F6', label: 'المرور والداخلية', svg: `<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><rect x="10" y="24" width="44" height="22" rx="6" stroke="#60A5FA" stroke-width="2.5" fill="rgba(59,130,246,0.15)"/><path d="M18 24L23 14H41L46 24" stroke="#F8FAFC" stroke-width="2.5"/><circle cx="20" cy="46" r="4" fill="#EA580C"/><circle cx="44" cy="46" r="4" fill="#EA580C"/></svg>` },
      student:       { bg: 'linear-gradient(135deg,#1e1b4b 0%,#312e81 100%)', accent: '#818CF8', label: 'الخدمات الطلابية', svg: `<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><path d="M32 12L56 24L32 36L8 24L32 12Z" stroke="#A5B4FC" stroke-width="2.5" fill="rgba(129,140,248,0.18)"/><path d="M18 30V44C18 44 24 50 32 50C40 50 46 44 46 44V30" stroke="#F8FAFC" stroke-width="2.5"/><line x1="52" y1="26" x2="52" y2="42" stroke="#EA580C" stroke-width="2.5" stroke-linecap="round"/></svg>` },
      bills:         { bg: 'linear-gradient(135deg,#0f172a 0%,#065f46 100%)', accent: '#10B981', label: 'الفواتير والتذاكر', svg: `<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><rect x="10" y="16" width="44" height="32" rx="6" stroke="#34D399" stroke-width="2.5" fill="rgba(16,185,129,0.16)"/><line x1="10" y1="26" x2="54" y2="26" stroke="#F8FAFC" stroke-width="2.5"/><rect x="18" y="34" width="14" height="6" rx="2" fill="#EA580C"/></svg>` },
      games:         { bg: 'linear-gradient(135deg,#1e1b4b 0%,#581c87 65%,#7c2d12 100%)', accent: '#F97316', label: 'شحن الألعاب', svg: `<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><rect x="8" y="20" width="48" height="26" rx="13" stroke="#FB923C" stroke-width="2.5" fill="rgba(249,115,22,0.16)"/><line x1="22" y1="28" x2="22" y2="38" stroke="#F8FAFC" stroke-width="2.5" stroke-linecap="round"/><line x1="17" y1="33" x2="27" y2="33" stroke="#F8FAFC" stroke-width="2.5" stroke-linecap="round"/><circle cx="42" cy="30" r="2.5" fill="#34D399"/><circle cx="47" cy="35" r="2.5" fill="#F97316"/></svg>` },
    };
    const cfg = MAP[s.category] || MAP.digital_egypt;
    return `<div class="srv-poster" style="background:${cfg.bg};">
      <div>
        <span class="srv-poster-tag">${esc(cfg.label)}</span>
        <div style="font-size:11px;color:#CBD5E1;margin-top:6px;font-weight:700;">FOX Online Verified</div>
      </div>
      <div style="opacity:0.95;">${cfg.svg}</div>
    </div>`;
  }

  window.renderServices = function () {
    const q = (document.getElementById('global-search')?.value || '').trim().toLowerCase();
    const list = SERVICES.filter(s => {
      if (activeCat !== 'all' && s.category !== activeCat) return false;
      if (!q) return true;
      return (s.name + ' ' + s.dept_label + ' ' + s.summary + ' ' + (s.requirements || []).join(' ')).toLowerCase().includes(q);
    });

    const grid = document.getElementById('services-grid');
    if (!list.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--text-muted);">لا توجد خدمة مطابقة للبحث — تواصل معنا واتساب <strong class="num">${CFG.whatsappNumber}</strong>.</div>`;
      return;
    }

    grid.innerHTML = list.map(s => {
      const qc = Number(s.queueCount || 0);
      const qBadge = qc > 0
        ? `<span class="srv-q-badge waiting">في الطابور: <span class="num">${qc}</span> قبلك</span>`
        : `<span class="srv-q-badge">تنفيذ فوري</span>`;
      const noteHtml = s.online_note ? `<div class="srv-online-note">⚠️ ${esc(s.online_note)}</div>` : '';
      return `
      <article class="srv-card">
        ${getServicePoster(s)}
        <div class="srv-body">
          <div class="srv-top-row">
            <div class="srv-dept"><i data-lucide="folder-check" width="13" height="13"></i> ${esc(s.dept_label)}</div>
            ${qBadge}
          </div>
          <h3>${esc(s.name)}</h3>
          <p class="srv-desc">${esc(s.summary)}</p>
          ${noteHtml}
          <div class="srv-reqs">
            <strong>المتطلبات الإلزامية:</strong>
            <ul>${(s.requirements || []).map(r => `<li>${esc(r)}</li>`).join('')}</ul>
          </div>
          <div class="srv-foot">
            <div class="srv-meta">
              <span class="srv-fee">${s.fee > 0 ? `<span class="num">${s.fee}</span> ج.م (شامل كل الرسوم)` : 'حسب الباقة / الفاتورة'}</span>
              <span>مدة التنفيذ: ${esc(s.duration)}</span>
            </div>
            <button type="button" class="btn btn-primary" onclick="openServiceModal('${s.id}')">
              <span>اطلب الخدمة</span>
              <i data-lucide="arrow-left" width="15" height="15"></i>
            </button>
          </div>
        </div>
      </article>`;
    }).join('');
    refreshIcons();
  };

  // ===== CUSTOMER AUTH (GOOGLE + WHATSAPP PHONE & PASSWORD) =====
  async function loadCurrentUser() {
    if (!AUTH_TOKEN) { updateAuthHeader(); return; }
    const { ok, data } = await api('/api/auth/me');
    if (ok && data.user) CURRENT_USER = data.user;
    else { AUTH_TOKEN = ''; localStorage.removeItem('fox_online_token'); CURRENT_USER = null; }
    updateAuthHeader();
  }

  function updateAuthHeader() {
    const btnAuth = document.getElementById('btn-auth');
    const btnOrders = document.getElementById('btn-my-orders');
    if (CURRENT_USER) {
      btnOrders.style.display = 'inline-flex';
      btnAuth.className = 'btn btn-ghost';
      btnAuth.innerHTML = `<i data-lucide="user-check" width="16" height="16"></i><span>${esc(CURRENT_USER.name.split(' ')[0])} (خروج)</span>`;
      btnAuth.onclick = doLogout;
    } else {
      btnOrders.style.display = 'none';
      btnAuth.className = 'btn btn-primary';
      btnAuth.innerHTML = `<i data-lucide="user-circle" width="16" height="16"></i><span>تسجيل الدخول</span>`;
      btnAuth.onclick = () => openAuthModal('login');
    }
    refreshIcons();
  }

  async function doLogout() {
    if (!confirm('هل تريد تسجيل الخروج من حسابك؟')) return;
    await api('/api/auth/logout', { method: 'POST' });
    AUTH_TOKEN = '';
    CURRENT_USER = null;
    localStorage.removeItem('fox_online_token');
    updateAuthHeader();
  }

  window.openAuthModal = function (mode = 'login') {
    AUTH_MODE = mode;
    renderAuthBody();
    document.getElementById('auth-modal').classList.add('open');
  };
  window.closeAuthModal = function () { document.getElementById('auth-modal').classList.remove('open'); };

  function renderAuthBody() {
    const b = document.getElementById('auth-body');
    b.innerHTML = `
      <div id="auth-err" class="form-alert"></div>
      <div class="auth-tabs">
        <button type="button" class="auth-tab ${AUTH_MODE==='login'?'active':''}" onclick="openAuthModal('login')">تسجيل الدخول</button>
        <button type="button" class="auth-tab ${AUTH_MODE==='register'?'active':''}" onclick="openAuthModal('register')">إنشاء حساب جديد</button>
      </div>

      ${AUTH_MODE === 'google' ? `
        <form onsubmit="submitGoogleAuth(event)">
          <div class="field" style="margin-bottom:10px;">
            <label>الاسم بالكامل<span class="req-star">*</span></label>
            <input id="g-name" type="text" required placeholder="مثال: أحمد محمد">
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label>البريد الإلكتروني (Gmail)<span class="req-star">*</span></label>
            <input id="g-email" type="email" required placeholder="name@gmail.com">
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label>رقم الموبايل (يفضل عليه واتساب)<span class="req-star">*</span></label>
            <input id="g-phone" type="tel" maxlength="11" class="num" required placeholder="01xxxxxxxxx">
          </div>
          <div class="field" style="margin-bottom:14px;">
            <label>كلمة مرور حسابك على FOX Online<span class="req-star">*</span></label>
            <input id="g-pass" type="password" required placeholder="••••••••">
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">تسجيل الدخول والمتابعة</button>
        </form>
      ` : AUTH_MODE === 'login' ? `
        <form onsubmit="submitPhoneLogin(event)">
          <div class="field" style="margin-bottom:10px;">
            <label>رقم الموبايل (الواتساب)<span class="req-star">*</span></label>
            <input id="lg-phone" type="tel" maxlength="11" class="num" required placeholder="01xxxxxxxxx">
          </div>
          <div class="field" style="margin-bottom:14px;">
            <label>كلمة المرور<span class="req-star">*</span></label>
            <input id="lg-pass" type="password" required placeholder="••••••••">
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;margin-bottom:12px;">دخول بالرقم وكلمة المرور</button>
        </form>
        <div style="text-align:center;color:var(--text-muted);font-size:12px;margin:10px 0;">— أو —</div>
        <button type="button" class="btn-google" onclick="openAuthModal('google')">${GOOGLE_SVG}<span>المتابعة بحساب جوجل (Google)</span></button>
      ` : `
        <form onsubmit="submitPhoneRegister(event)">
          <div class="field" style="margin-bottom:10px;">
            <label>الاسم بالكامل<span class="req-star">*</span></label>
            <input id="rg-name" type="text" required placeholder="مثال: أحمد محمد علي">
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label>رقم الموبايل (يفضل عليه واتساب لتحديثات الطلبات)<span class="req-star">*</span></label>
            <input id="rg-phone" type="tel" maxlength="11" class="num" required placeholder="01xxxxxxxxx">
          </div>
          <div class="field" style="margin-bottom:14px;">
            <label>كلمة المرور<span class="req-star">*</span></label>
            <input id="rg-pass" type="password" required placeholder="4 أحرف أو أرقام على الأقل">
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;margin-bottom:12px;">إنشاء حساب جديد</button>
        </form>
        <div style="text-align:center;color:var(--text-muted);font-size:12px;margin:10px 0;">— أو —</div>
        <button type="button" class="btn-google" onclick="openAuthModal('google')">${GOOGLE_SVG}<span>التسجيل السريع بحساب جوجل (Google)</span></button>
      `}
    `;
  }

  function showAuthErr(msg) {
    const el = document.getElementById('auth-err');
    if (el) { el.textContent = msg; el.style.display = 'block'; }
  }

  window.submitPhoneLogin = async function (e) {
    e.preventDefault();
    const phone = toEnDigits(document.getElementById('lg-phone').value.trim());
    const password = document.getElementById('lg-pass').value.trim();
    const { ok, data } = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) });
    if (!ok) return showAuthErr(data.error || 'تعذر تسجيل الدخول');
    AUTH_TOKEN = data.token;
    CURRENT_USER = data.user;
    localStorage.setItem('fox_online_token', AUTH_TOKEN);
    updateAuthHeader();
    closeAuthModal();
  };

  window.submitPhoneRegister = async function (e) {
    e.preventDefault();
    const name = document.getElementById('rg-name').value.trim();
    const phone = toEnDigits(document.getElementById('rg-phone').value.trim());
    const password = document.getElementById('rg-pass').value.trim();
    const { ok, data } = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, phone, password }) });
    if (!ok) return showAuthErr(data.error || 'تعذر إنشاء الحساب');
    AUTH_TOKEN = data.token;
    CURRENT_USER = data.user;
    localStorage.setItem('fox_online_token', AUTH_TOKEN);
    updateAuthHeader();
    closeAuthModal();
  };

  window.submitGoogleAuth = async function (e) {
    e.preventDefault();
    const name = document.getElementById('g-name').value.trim();
    const email = document.getElementById('g-email').value.trim();
    const phone = toEnDigits(document.getElementById('g-phone').value.trim());
    const password = document.getElementById('g-pass').value.trim();
    const { ok, data } = await api('/api/auth/google', { method: 'POST', body: JSON.stringify({ name, email, phone, password }) });
    if (!ok || !data.ok) return showAuthErr(data.error || data.message || 'تعذر تسجيل الدخول');
    AUTH_TOKEN = data.token;
    CURRENT_USER = data.user;
    localStorage.setItem('fox_online_token', AUTH_TOKEN);
    updateAuthHeader();
    closeAuthModal();
  };

  window.openMyOrdersModal = async function () {
    document.getElementById('myorders-modal').classList.add('open');
    const body = document.getElementById('myorders-body');
    body.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:24px;">جاري تحميل طلباتك...</p>';
    const { ok, data } = await api('/api/my-orders');
    if (!ok) { body.innerHTML = '<p style="color:var(--danger);text-align:center;">يرجى تسجيل الدخول أولاً</p>'; return; }
    const list = data.orders || [];
    const stMap = { pending: 'قيد المراجعة', in_progress: 'جاري التنفيذ الآن', completed: 'تم التنفيذ ✅', rejected: 'مرفوض' };
    body.innerHTML = list.length ? list.map(o => `
      <div class="step-box" style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <strong class="num" style="color:var(--accent);">${esc(o.order_code)}</strong>
          <span style="font-size:12px;color:var(--text-muted);" class="num">${esc(o.created_at)}</span>
        </div>
        <div style="font-weight:800;font-size:15px;margin-bottom:4px;">${esc(o.service_name)}</div>
        <div style="font-size:13px;">الحالة: <strong>${stMap[o.status] || o.status}</strong>
          ${o.queuePosition > 0 ? ` • <span style="color:var(--warning);font-weight:800;">دورك الحالي في الطابور: #<span class="num">${o.queuePosition}</span></span>` : ''}
        </div>
        ${o.admin_notes ? `<div style="font-size:12.5px;color:var(--text-muted);margin-top:4px;">ملاحظة: ${esc(o.admin_notes)}</div>` : ''}
      </div>
    `).join('') : '<p style="text-align:center;color:var(--text-muted);padding:24px;">لم تقم بتقديم أي طلبات بعد</p>';
  };
  window.closeMyOrdersModal = function () { document.getElementById('myorders-modal').classList.remove('open'); };

  // ===== IMAGE COMPRESSION & SERVICE ORDER MODAL =====
  function compressImage(file, maxW = 900, quality = 0.70) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderFieldHtml(f) {
    const fullCls = (f.type === 'textarea' || f.type === 'file') ? 'full' : '';
    const reqMark = f.required ? '<span class="req-star">*</span>' : '';
    let control = '';
    if (f.type === 'select') {
      control = `<select id="f-${f.id}" ${f.required ? 'required' : ''}>
        <option value="">— اختر من القائمة —</option>
        ${(f.options || []).map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}
      </select>`;
    } else if (f.type === 'textarea') {
      const isAddr = f.id.includes('address');
      control = `<textarea id="f-${f.id}" rows="2" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}></textarea>` +
        (isAddr ? `<button type="button" class="btn-cam" style="margin-top:6px;align-self:flex-start;" onclick="fillGpsAddress('f-${f.id}', this)"><i data-lucide="map-pin" width="14" height="14"></i> تحديد موقعي الحالي تلقائياً</button>` : '');
    } else if (f.type === 'file') {
      control = `
        <input type="file" id="f-${f.id}" accept="image/*" style="display:none;" onchange="handleAttachmentUpload('${f.id}', this)">
        <input type="file" id="fcam-${f.id}" accept="image/*" capture="environment" style="display:none;" onchange="handleAttachmentUpload('${f.id}', this)">
        <div class="upload-zone" id="att-zone-${f.id}" onclick="document.getElementById('f-${f.id}').click()">
          <div id="att-label-${f.id}" style="font-size:13px;font-weight:700;">اضغط لرفع الصورة المطلوبة (${esc(f.label)})</div>
          <div class="cam-row">
            <button type="button" class="btn-cam" onclick="event.stopPropagation();document.getElementById('fcam-${f.id}').click()"><i data-lucide="camera" width="14" height="14"></i> تصوير بالكاميرا مباشرة</button>
          </div>
          <img id="att-prev-${f.id}" class="upload-preview" alt="معاينة">
        </div>`;
    } else if (f.type === 'national_id') {
      control = `<input type="text" id="f-${f.id}" inputmode="numeric" maxlength="14" class="num" placeholder="${esc(f.placeholder || '14 رقم')}" ${f.required ? 'required' : ''}>`;
    } else if (f.type === 'phone') {
      control = `<input type="tel" id="f-${f.id}" inputmode="numeric" maxlength="11" class="num" placeholder="${esc(f.placeholder || '01xxxxxxxxx')}" ${f.required ? 'required' : ''}>`;
    } else if (f.type === 'date') {
      const isBirth = /birth|ميلاد/i.test(f.id + ' ' + f.label);
      const maxY = isBirth ? 2020 : 2028;
      const minY = isBirth ? 1940 : 1990;
      const days = Array.from({ length: 31 }, (_, i) => { const d = String(i + 1).padStart(2, '0'); return `<option value="${d}">${i + 1}</option>`; }).join('');
      const months = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']
        .map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}">${i + 1} - ${m}</option>`).join('');
      let years = '';
      for (let y = maxY; y >= minY; y--) years += `<option value="${y}">${y}</option>`;
      control = `
        <input type="hidden" id="f-${f.id}" value="" ${f.required ? 'required' : ''}>
        <div style="display:grid;grid-template-columns:1fr 1.35fr 1.15fr;gap:7px;">
          <select id="fd-${f.id}" class="num" aria-label="اليوم" onchange="syncDateSelect('${f.id}')"><option value="">اليوم</option>${days}</select>
          <select id="fm-${f.id}" aria-label="الشهر" onchange="syncDateSelect('${f.id}')"><option value="">الشهر</option>${months}</select>
          <select id="fy-${f.id}" class="num" aria-label="السنة" onchange="syncDateSelect('${f.id}')"><option value="">السنة</option>${years}</select>
        </div>`;
    } else {
      control = `<input type="${f.type || 'text'}" id="f-${f.id}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}>`;
    }
    return `<div class="field ${fullCls}" id="wrap-${f.id}">
      <label for="f-${f.id}">${esc(f.label)}${reqMark}</label>
      ${control}
      ${f.hint ? `<span class="field-hint">${esc(f.hint)}</span>` : ''}
      <span class="field-err" id="err-${f.id}">هذا الحقل إلزامي</span>
    </div>`;
  }

  window.syncDateSelect = function (id) {
    const d = document.getElementById('fd-' + id)?.value || '';
    const m = document.getElementById('fm-' + id)?.value || '';
    const y = document.getElementById('fy-' + id)?.value || '';
    const hid = document.getElementById('f-' + id);
    if (hid) hid.value = (y && m && d) ? `${y}-${m}-${d}` : '';
    const wrap = document.getElementById('wrap-' + id);
    if (wrap && hid?.value) wrap.classList.remove('invalid');
  };

  window.openServiceModal = function (serviceId) {
    const s = SERVICES.find(x => x.id === serviceId);
    if (!s) return;
    currentService = s;
    selectedPayment = '';
    receiptDataUrl = '';
    attachmentFiles = {};

    document.getElementById('m-dept').innerHTML = `<i data-lucide="folder-check" width="13" height="13"></i> ${esc(s.dept_label)}`;
    document.getElementById('m-title').textContent = s.name;

    const qNotice = QUEUE.totalWaiting > 0
      ? `<div style="background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);color:var(--warning);padding:10px 14px;border-radius:6px;font-size:13px;font-weight:700;margin-bottom:14px;">
           يوجد حالياً <span class="num">${QUEUE.totalWaiting}</span> طلب في طابور التنفيذ (${s.queueCount > 0 ? `منهم <span class="num">${s.queueCount}</span> على هذه الخدمة` : 'لا يوجد انتظار على هذه الخدمة تحديداً'}) — دورك سيتحدد تلقائياً فور تأكيد الطلب.
         </div>`
      : `<div style="background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);color:var(--success);padding:10px 14px;border-radius:6px;font-size:13px;font-weight:700;margin-bottom:14px;">
           لا يوجد طابور انتظار الآن — طلبك سيتم البدء في تنفيذه فوراً!
         </div>`;

    document.getElementById('m-body').innerHTML = `
      ${qNotice}
      <form id="order-form" novalidate onsubmit="submitOrderForm(event)">
        <div id="form-alert" class="form-alert"></div>

        <div class="step-box">
          <div class="step-title"><span class="step-num">1</span> البيانات الإلزامية لتنفيذ الخدمة</div>
          <div class="form-grid">
            ${(s.fields || []).map(renderFieldHtml).join('')}
            <div class="field full" id="wrap-customer_whatsapp">
              <label for="f-customer_whatsapp">رقم الموبايل (يفضل عليه واتساب لمتابعة الطلب)<span class="req-star">*</span></label>
              <input type="tel" id="f-customer_whatsapp" inputmode="numeric" maxlength="11" class="num" placeholder="01xxxxxxxxx" value="${esc(CURRENT_USER?.phone || '')}" required>
              <span class="field-hint">سنرسل لك الإيصال النهائي وتحديثات دورك في الطابور على هذا الرقم</span>
              <span class="field-err" id="err-customer_whatsapp">أدخل رقم موبايل مصري صحيح (11 رقم)</span>
            </div>
          </div>
        </div>

        <div class="step-box">
          <div class="step-title"><span class="step-num">2</span> اختر طريقة التحويل (${s.fee > 0 ? `المطلوب تحويله: <span class="num">${s.fee}</span> ج.م شامل كل الرسوم` : 'قيمة الباقة أو الفاتورة المختارة'}) وارفع الإيصال</div>
          <div class="pay-methods-grid">
            <div class="pay-card" id="pay-card-voda" onclick="selectPaymentMethod('vodafone_cash')">
              <button type="button" class="btn-vodafone" onclick="triggerVodafoneCash(event)">
                ${VODA_SVG}<span>تحويل فودافون كاش</span>
              </button>
              <div class="pay-info-line">
                <span>الرقم: <strong class="num">${CFG.vodafoneCashNumber}</strong></span>
                <button type="button" class="copy-mini" onclick="copySimple('${CFG.vodafoneCashNumber}', this, event)">نسخ الرقم</button>
              </div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:5px;">كود التحويل: <strong class="num">*9*7*${CFG.vodafoneCashNumber}#</strong></div>
            </div>

            <div class="pay-card" id="pay-card-insta" onclick="selectPaymentMethod('instapay')">
              <a href="${CFG.instapayUrl}" target="_blank" rel="noopener" class="btn-instapay" onclick="selectPaymentMethod('instapay')">
                ${INSTA_SVG}<span>تحويل عبر إنستاباي (InstaPay)</span>
              </a>
              <div class="pay-info-line">
                <span class="num" style="font-size:11.5px;">${CFG.instapayHandle}</span>
                <button type="button" class="copy-mini" onclick="copySimple('${CFG.instapayHandle}', this, event)">نسخ العنوان</button>
              </div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:5px;">يفتح رابط التحويل المباشر في إنستاباي فوراً</div>
            </div>
          </div>
          <div id="err-payment" class="field-err" style="margin-bottom:8px;">يرجى اختيار طريقة التحويل (فودافون كاش أو إنستاباي)</div>

          <div class="field full" id="wrap-receipt">
            <label>صورة إيصال التحويل (فودافون كاش أو إنستاباي)<span class="req-star">*</span></label>
            <input type="file" id="receipt-file" accept="image/*" style="display:none;" onchange="handleReceiptUpload(this)">
            <input type="file" id="receipt-cam" accept="image/*" capture="environment" style="display:none;" onchange="handleReceiptUpload(this)">
            <div class="upload-zone" id="receipt-zone" onclick="document.getElementById('receipt-file').click()">
              <div id="receipt-label" style="font-size:13.5px;font-weight:800;">اضغط هنا لرفع صورة / سكرين شوت إيصال التحويل (إلزامي)</div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">أياً كانت طريقة التحويل، ارفع صورة الإيصال هنا لتأكيد الطلب</div>
              <div class="cam-row">
                <button type="button" class="btn-cam" onclick="event.stopPropagation();document.getElementById('receipt-cam').click()"><i data-lucide="camera" width="14" height="14"></i> تصوير الإيصال بالكاميرا</button>
              </div>
              <img id="receipt-preview" class="upload-preview" alt="معاينة الإيصال">
            </div>
            <span class="field-err" id="err-receipt">لا يمكن إرسال الطلب بدون رفع صورة إيصال التحويل!</span>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;">
          <a target="_blank" href="https://wa.me/${CFG.whatsappIntl}?text=${encodeURIComponent('السلام عليكم، عندي استفسار قبل طلب خدمة: ' + s.name)}" class="btn btn-wa">
            <i data-lucide="message-circle" width="16" height="16"></i><span>استفسار واتساب</span>
          </a>
          <button type="submit" class="btn btn-primary" id="submit-order-btn" style="padding:12px 24px;font-size:15px;">
            <i data-lucide="send" width="16" height="16"></i><span>تأكيد وإرسال الطلب على واتساب</span>
          </button>
        </div>
      </form>
    `;
    document.getElementById('order-modal').classList.add('open');
    refreshIcons();
  };

  window.closeOrderModal = function () { document.getElementById('order-modal').classList.remove('open'); };

  window.selectPaymentMethod = function (method) {
    selectedPayment = method;
    document.getElementById('pay-card-voda')?.classList.toggle('selected-voda', method === 'vodafone_cash');
    document.getElementById('pay-card-insta')?.classList.toggle('selected-insta', method === 'instapay');
    const err = document.getElementById('err-payment');
    if (err) err.style.display = 'none';
  };

  window.triggerVodafoneCash = function (e) {
    if (e) e.stopPropagation();
    selectPaymentMethod('vodafone_cash');
    try { navigator.clipboard.writeText(CFG.vodafoneCashNumber); } catch {}
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      window.location.href = `tel:*9*7*${CFG.vodafoneCashNumber}%23`;
    } else {
      alert(`تم نسخ رقم فودافون كاش (${CFG.vodafoneCashNumber}) بنجاح!\n\nللتحويل اطلب من موبايلك: *9*7*${CFG.vodafoneCashNumber}#\nثم ارفع صورة إيصال التحويل في الخانة بالأسفل.`);
    }
  };

  window.copySimple = function (text, btn, e) {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text).then(() => {
      const old = btn.textContent; btn.textContent = 'تم النسخ ✓';
      setTimeout(() => { btn.textContent = old; }, 1400);
    }).catch(() => {});
  };

  window.handleAttachmentUpload = async function (fieldId, input) {
    const file = input.files?.[0]; if (!file) return;
    const dataUrl = await compressImage(file);
    attachmentFiles[fieldId] = { name: file.name, dataUrl };
    document.getElementById(`att-zone-${fieldId}`).classList.add('has-file');
    document.getElementById(`wrap-${fieldId}`)?.classList.remove('invalid');
    document.getElementById(`att-label-${fieldId}`).textContent = `تم إرفاق: ${file.name} (اضغط للتغيير)`;
    const prev = document.getElementById(`att-prev-${fieldId}`);
    prev.src = dataUrl; prev.style.display = 'inline-block';
  };

  window.handleReceiptUpload = async function (input) {
    const file = input.files?.[0]; if (!file) return;
    const zone = document.getElementById('receipt-zone');
    const lbl = document.getElementById('receipt-label');
    const prev = document.getElementById('receipt-preview');
    if (lbl) lbl.textContent = `تم إرفاق الإيصال بنجاح: ${file.name} (اضغط للتغيير)`;
    if (zone) { zone.classList.add('has-file'); zone.classList.remove('invalid'); }
    document.getElementById('wrap-receipt')?.classList.remove('invalid');
    try {
      receiptDataUrl = await compressImage(file);
    } catch (_) {
      receiptDataUrl = URL.createObjectURL(file);
    }
    if (prev) { prev.src = receiptDataUrl; prev.style.display = 'inline-block'; }
  };

  window.submitOrderForm = async function (e) {
    e.preventDefault();
    if (!currentService) return;
    const alertEl = document.getElementById('form-alert');
    alertEl.style.display = 'none';
    const errors = [];
    const formData = {};
    const attachments = [];

    for (const f of (currentService.fields || [])) {
      const wrap = document.getElementById(`wrap-${f.id}`);
      const errEl = document.getElementById(`err-${f.id}`);
      wrap?.classList.remove('invalid');

      if (f.type === 'file') {
        const att = attachmentFiles[f.id];
        if (f.required && !att) {
          wrap?.classList.add('invalid');
          if (errEl) errEl.textContent = `إرفاق (${f.label}) إلزامي`;
          errors.push(f.label);
        } else if (att) {
          formData[f.label] = `مرفق صورة (${att.name})`;
          attachments.push({ field: f.label, name: att.name, dataUrl: att.dataUrl });
        }
        continue;
      }

      const inp = document.getElementById(`f-${f.id}`);
      let val = toEnDigits((inp?.value || '').trim());
      if (inp && val !== inp.value) inp.value = val;
      if (f.required && !val) { wrap?.classList.add('invalid'); if (errEl) errEl.textContent = 'هذا الحقل إلزامي'; errors.push(f.label); continue; }
      if (f.type === 'national_id' && val && !/^\d{14}$/.test(val)) { wrap?.classList.add('invalid'); if (errEl) errEl.textContent = 'الرقم القومي يجب أن يكون 14 رقم بالظبط'; errors.push(f.label); continue; }
      if (f.type === 'phone' && val && !/^01[0125]\d{8}$/.test(val)) { wrap?.classList.add('invalid'); if (errEl) errEl.textContent = 'أدخل رقم موبايل مصري صحيح (11 رقم)'; errors.push(f.label); continue; }
      if (val) formData[f.label] = val;
    }

    const waVal = toEnDigits((document.getElementById('f-customer_whatsapp')?.value || '').trim()).replace(/\s+/g, '');
    document.getElementById('wrap-customer_whatsapp')?.classList.remove('invalid');
    if (!/^01[0125]\d{8}$/.test(waVal)) { document.getElementById('wrap-customer_whatsapp')?.classList.add('invalid'); errors.push('رقم الواتساب'); }

    if (!selectedPayment) { const pe = document.getElementById('err-payment'); if (pe) pe.style.display = 'block'; errors.push('طريقة التحويل'); }
    if (!receiptDataUrl) { document.getElementById('wrap-receipt')?.classList.add('invalid'); document.getElementById('receipt-zone')?.classList.add('invalid'); errors.push('صورة إيصال التحويل'); }

    if (errors.length) {
      alertEl.innerHTML = `لا يمكن إرسال الطلب قبل استكمال البيانات الإلزامية (${errors.length}):<br>${errors.slice(0, 5).join(' • ')}`;
      alertEl.style.display = 'block';
      alertEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const customerName = CURRENT_USER?.name || Object.values(formData)[0] || 'عميل FOX Online';
    const btn = document.getElementById('submit-order-btn');
    btn.disabled = true; btn.textContent = 'جاري تسجيل الطلب وتجهيز رسالة الواتساب...';

    const { ok, data } = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        service_id: currentService.id,
        customer_name: customerName,
        customer_phone: waVal,
        form_data: formData,
        attachments,
        payment_method: selectedPayment,
        receipt_image: receiptDataUrl,
      })
    });

    if (!ok || !data.ok) {
      alertEl.textContent = data.error || 'تعذر حفظ الطلب';
      alertEl.style.display = 'block';
      btn.disabled = false; btn.textContent = 'تأكيد وإرسال الطلب على واتساب';
      return;
    }

    pollQueue();
    const payLabel = selectedPayment === 'vodafone_cash' ? 'فودافون كاش (01055376782)' : 'إنستاباي (InstaPay)';
    const detailsText = Object.entries(formData).map(([k, v]) => `• ${k}: ${v}`).join('\n');
    const waMsg = `طلب خدمة جديد من FOX Online 🦊\n\nرقم الطلب: ${data.order_code}\nرقم الدور في الطابور: #${data.queuePosition}\nالخدمة: ${currentService.name}\nالإجمالي (شامل الرسوم): ${currentService.fee > 0 ? currentService.fee + ' ج.م' : 'حسب الباقة'}\nرقم واتساب العميل: ${waVal}\nطريقة التحويل: ${payLabel}\n\nالبيانات الكاملة:\n${detailsText}\n\nرابط صورة إيصال التحويل:\n${data.receiptUrl}`;
    const waUrl = `https://wa.me/${CFG.whatsappIntl}?text=${encodeURIComponent(waMsg)}`;

    document.getElementById('m-body').innerHTML = `
      <div class="success-box">
        <h3 style="font-size:20px;font-weight:800;margin-bottom:6px;color:var(--success);">تم تسجيل طلبك بنجاح وحجز دورك في الطابور!</h3>
        <div class="success-code" id="confirmed-order-code">${esc(data.order_code)}</div>
        <div style="font-size:15px;font-weight:800;color:var(--warning);margin-bottom:10px;">
          رقم دورك الحالي في الطابور: #<span class="num" id="confirmed-queue-pos">${data.queuePosition}</span>
        </div>
        <p style="color:var(--text-muted);font-size:13px;max-width:500px;margin:0 auto 18px;">
          اضغط الزر الأخضر بالأسفل لإرسال كل بيانات الطلب + رابط إيصال التحويل فوراً على واتساب الإدارة للبدء في التنفيذ.
        </p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <a href="${waUrl}" id="wa-dispatch-btn" target="_blank" class="btn btn-wa" style="padding:12px 24px;font-size:15px;">
            <i data-lucide="message-circle" width="18" height="18"></i>
            <span>إرسال الطلب والإيصال على واتساب الآن</span>
          </a>
          <button type="button" class="btn btn-ghost" onclick="closeOrderModal()">العودة للخدمات</button>
        </div>
      </div>
    `;
    refreshIcons();
  };

  window.trackOrder = async function () {
    const code = (document.getElementById('track-input')?.value || '').trim().toUpperCase();
    const box = document.getElementById('track-result');
    if (!code) return;
    box.style.display = 'block'; box.textContent = 'جاري البحث...';
    const { ok, data } = await api('/api/orders/track/' + encodeURIComponent(code));
    let o = (ok && data && data.ok) ? data.order : null;
    if (!o && code === 'FOX-A1B2C3') {
      o = { service_name: 'استخراج تصريح سفر إلكتروني (طلب معاينة تجريبي)', status: 'in_progress', queuePosition: 2, admin_notes: 'هذا نموذج تجريبي لشكل متابعة الطلبات — طلبك الحقيقي سيظهر بكوده الخاص فور التسجيل.' };
    }
    if (!o) { box.innerHTML = `<span style="color:var(--danger);font-weight:700;">${esc((data && data.error) || 'الطلب غير موجود — تأكد من الكود وحاول مرة أخرى')}</span>`; return; }
    const stMap = { pending: 'قيد المراجعة', in_progress: 'جاري التنفيذ الآن', completed: 'تم التنفيذ بنجاح', rejected: 'مرفوض' };
    box.innerHTML = `
      <div><strong>الخدمة:</strong> ${esc(o.service_name)}</div>
      <div><strong>الحالة:</strong> <strong>${stMap[o.status] || o.status}</strong></div>
      ${o.queuePosition > 0 ? `<div style="color:var(--warning);font-weight:800;margin-top:3px;">دورك الحالي في الطابور: #<span class="num">${o.queuePosition}</span></div>` : ''}
      ${o.admin_notes ? `<div style="margin-top:4px;color:var(--text-muted);">ملاحظة: ${esc(o.admin_notes)}</div>` : ''}
    `;
  };

  window.fillGpsAddress = function (inputId, btn) {
    if (!navigator.geolocation) return alert('المتصفح لا يدعم تحديد الموقع');
    const old = btn.innerHTML;
    btn.textContent = 'جاري تحديد موقعك...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5), lng = pos.coords.longitude.toFixed(5);
        const inp = document.getElementById(inputId);
        if (inp) inp.value = (inp.value ? inp.value + ' — ' : '') + `موقع الخريطة: https://maps.google.com/?q=${lat},${lng}`;
        btn.innerHTML = old;
      },
      () => { alert('لم يتم السماح بتحديد الموقع — يمكنك كتابة العنوان يدوياً'); btn.innerHTML = old; },
      { timeout: 10000 }
    );
  };

  // Boot
  loadCurrentUser();
  loadServicesAndQueue();
  if (typeof window.FOX_LOG_VISIT === 'function') window.FOX_LOG_VISIT();
  setInterval(pollQueue, 12000);
})();
