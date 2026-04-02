/* ═══════════════════════════════════════════════════
   QUANTITYHUB — app.js
   Connects to Spring Boot backend at BASE_URL
═══════════════════════════════════════════════════ */

const BASE_URL = 'http://localhost:8080';

/* ── Unit maps ── */
const UNITS = {
  LENGTH:      ['FEET','INCH','YARD','CENTIMETER'],
  WEIGHT:      ['MILLIGRAM','GRAM','KILOGRAM','POUND','TONNE'],
  VOLUME:      ['LITRE','MILLILITRE','GALLON'],
  TEMPERATURE: ['CELSIUS','FAHRENHEIT'],
};

/* ── State ── */
let currentUser = null;    // { name, email, token }
let currentPage = 'dashboard';
let currentArithOp = 'add';
let currentHistFilter = 'CONVERT';

/* ═══════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  // Restore session
  const saved = localStorage.getItem('qh_user');
  if (saved) {
    try { currentUser = JSON.parse(saved); } catch(e) {}
  }

  // Check for OAuth redirect token in URL
  const urlParams = new URLSearchParams(window.location.search);
  const oauthToken = urlParams.get('token');
  if (oauthToken) {
    handleOAuthToken(oauthToken);
    window.history.replaceState({}, '', window.location.pathname);
  }

  updateUserUI();
  initUnits();
  initEventListeners();
  navigateTo('dashboard');

  // Theme init
  const savedTheme = localStorage.getItem('qh_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);
});

/* ═══════════════════════════════════════════════════
   UNIT SELECT POPULATION
═══════════════════════════════════════════════════ */
function initUnits() {
  updateUnits('conv-from-unit', 'conv-type');
  updateUnits('conv-to-unit',   'conv-type');
  updateUnits('cmp-unit1',  'cmp-type1');
  updateUnits('cmp-unit2',  'cmp-type2');
  updateUnits('arith-unit1','arith-type1');
  updateUnits('arith-unit2','arith-type2');
}

function updateUnits(selectId, typeSelectId) {
  const type   = document.getElementById(typeSelectId)?.value || 'LENGTH';
  const select = document.getElementById(selectId);
  if (!select) return;
  const current = select.value;
  select.innerHTML = UNITS[type].map(u =>
    `<option value="${u}" ${u===current?'selected':''}>${capitalize(u)}</option>`
  ).join('');
}

/* ═══════════════════════════════════════════════════
   EVENT LISTENERS
═══════════════════════════════════════════════════ */
function initEventListeners() {
  // Sidebar nav
  document.querySelectorAll('.nav-item[data-page]').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      const page = el.dataset.page;
      if (page === 'history' && !currentUser) {
        showAuthModal();
        toast('Sign in to view history', 'info');
        return;
      }
      navigateTo(page);
      // Close mobile sidebar
      closeMobileSidebar();
    });
  });

  // Sidebar toggle (desktop collapse)
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('collapsed');
  });

  // Mobile menu
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    openMobileSidebar();
  });

  // Theme toggle
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('qh_theme', next);
    updateThemeIcon(next);
    toast(`Switched to ${next} mode`, 'info');
  });

  // Auth buttons — only topbar sign in
  document.getElementById('auth-close-btn').addEventListener('click', hideAuthModal);
  document.getElementById('auth-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('auth-overlay')) hideAuthModal();
  });

  document.getElementById('auth-topbar-btn').addEventListener('click', showAuthModal);
  document.getElementById('logout-btn').addEventListener('click', logout);

  // Auth tabs
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`${tab.dataset.tab}-form`).classList.add('active');
    });
  });

  // Login / register submit
  document.getElementById('login-btn').addEventListener('click', doLogin);
  document.getElementById('register-btn').addEventListener('click', doRegister);

  // Enter key in auth forms
  ['login-email','login-password'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', e => {
      if (e.key === 'Enter') doLogin();
    });
  });
  ['reg-name','reg-email','reg-password'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', e => {
      if (e.key === 'Enter') doRegister();
    });
  });

  // Google login/register
  document.getElementById('google-login-btn').addEventListener('click', doGoogleAuth);
  document.getElementById('google-register-btn').addEventListener('click', doGoogleAuth);

  // Arithmetic op tabs
  document.querySelectorAll('.op-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.op-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentArithOp = tab.dataset.op;
      const symbols = { add:'+', subtract:'−', divide:'÷' };
      document.querySelector('#op-symbol span').textContent = symbols[currentArithOp] || '+';
      hideResult('arith-result');
    });
  });

  // History filters
  document.querySelectorAll('.hist-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.hist-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentHistFilter = btn.dataset.op;
      loadHistory();
    });
  });

  // Stat cards → navigate
  document.querySelectorAll('.stat-card').forEach(card => {
    card.addEventListener('click', () => {
      const op = card.dataset.op;
      if (!currentUser) { showAuthModal(); toast('Sign in to view history', 'info'); return; }
      navigateTo('history');
      // Set filter
      const targetBtn = document.querySelector(`.hist-filter[data-op="${op}"]`);
      if (targetBtn) {
        document.querySelectorAll('.hist-filter').forEach(b => b.classList.remove('active'));
        targetBtn.classList.add('active');
        currentHistFilter = op;
        loadHistory();
      }
    });
  });

  // Mobile sidebar backdrop
  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  backdrop.id = 'sidebar-backdrop';
  backdrop.addEventListener('click', closeMobileSidebar);
  document.body.appendChild(backdrop);
}

/* ═══════════════════════════════════════════════════
   NAVIGATION
═══════════════════════════════════════════════════ */
function navigateTo(page) {
  currentPage = page;

  // Update sidebar nav active
  document.querySelectorAll('.nav-item[data-page]').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });

  // Update pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');

  // Update topbar title
  const titles = { dashboard:'Dashboard', convert:'Convert', compare:'Compare', arithmetic:'Arithmetic', history:'History' };
  document.getElementById('page-title').textContent = titles[page] || page;

  // Lazy load history
  if (page === 'history' && currentUser) {
    loadHistory();
  }

  // Load dashboard counts if user logged in
  if (page === 'dashboard' && currentUser) {
    loadDashboardCounts();
  }
}

/* ═══════════════════════════════════════════════════
   AUTH
═══════════════════════════════════════════════════ */
function showAuthModal() {
  const overlay = document.getElementById('auth-overlay');
  overlay.classList.remove('hidden');
  overlay.classList.add('fade-in');
  // reset forms
  document.getElementById('login-email').value = '';
  document.getElementById('login-password').value = '';
  document.getElementById('reg-name').value = '';
  document.getElementById('reg-email').value = '';
  document.getElementById('reg-password').value = '';
}

function hideAuthModal() {
  const overlay = document.getElementById('auth-overlay');
  overlay.classList.add('fade-out');
  setTimeout(() => {
    overlay.classList.add('hidden');
    overlay.classList.remove('fade-in','fade-out');
  }, 200);
}

async function doLogin() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) { toast('Please fill in all fields', 'warning'); return; }

  const btn = document.getElementById('login-btn');
  setLoading(btn, true);

  try {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text || 'Login failed');

    // Try to pull the name stored during register
    const savedUser = JSON.parse(localStorage.getItem('qh_pending_name') || 'null');
    const name = (savedUser && savedUser.email === email.toLowerCase()) ? savedUser.name : null;

    await loginWithToken(text, email, name);
    localStorage.removeItem('qh_pending_name');
    hideAuthModal();
    toast('Welcome back! 👋', 'success');
  } catch(err) {
    toast(err.message || 'Login failed', 'error');
  } finally {
    setLoading(btn, false);
  }
}

async function doRegister() {
  const name     = document.getElementById('reg-name').value.trim();
  const email    = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  if (!name || !email || !password) { toast('Please fill in all fields', 'warning'); return; }
  if (password.length < 6) { toast('Password must be at least 6 characters', 'warning'); return; }

  const btn = document.getElementById('register-btn');
  setLoading(btn, true);

  try {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text || 'Registration failed');

    // Cache name so login can use it
    localStorage.setItem('qh_pending_name', JSON.stringify({ email: email.toLowerCase(), name }));

    toast('Account created! Please sign in.', 'success');
    document.querySelector('.auth-tab[data-tab="login"]').click();
    document.getElementById('login-email').value = email;
  } catch(err) {
    toast(err.message || 'Registration failed', 'error');
  } finally {
    setLoading(btn, false);
  }
}

function doGoogleAuth() {
  toast('Redirecting to Google...', 'info');
  window.location.href = `${BASE_URL}/oauth2/authorization/google`;
}

async function handleOAuthToken(token) {
  try {
    // Decode email from JWT payload (base64)
    const payload = JSON.parse(atob(token.split('.')[1]));
    const email = payload.sub || '';
    await loginWithToken(token, email);
    toast('Signed in with Google! 🎉', 'success');
  } catch(e) {
    toast('OAuth sign-in error', 'error');
  }
}

async function loginWithToken(token, email, nameOverride = null) {
  // 1. Use explicit override (from register cache)
  // 2. Try to decode from JWT payload
  // 3. Fallback to email prefix
  let name = nameOverride;
  if (!name) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      if (payload.name) name = payload.name;
      else if (payload.given_name) name = payload.given_name + (payload.family_name ? ' ' + payload.family_name : '');
    } catch(e) {}
  }
  if (!name) name = email.split('@')[0];

  currentUser = { name, email, token };
  localStorage.setItem('qh_user', JSON.stringify(currentUser));
  updateUserUI();
  if (currentPage === 'dashboard') loadDashboardCounts();
}

function logout() {
  currentUser = null;
  localStorage.removeItem('qh_user');
  updateUserUI();
  navigateTo('dashboard');
  toast('Signed out successfully', 'info');
}

function updateUserUI() {
  const isLoggedIn = !!currentUser;
  const name    = isLoggedIn ? currentUser.name  : 'Guest';
  const email   = isLoggedIn ? currentUser.email : 'Not signed in';
  const initial = name[0].toUpperCase();

  // ── Sidebar footer (single source of truth for user info) ──
  document.getElementById('sidebar-avatar').textContent   = initial;
  document.getElementById('sidebar-username').textContent = name;
  document.getElementById('sidebar-email').textContent    = email;
  document.getElementById('logout-btn').classList.toggle('hidden', !isLoggedIn);

  // ── Topbar Sign In button ──
  const authBtn = document.getElementById('auth-topbar-btn');
  authBtn.classList.toggle('hidden', isLoggedIn);

  // ── Dashboard hero greeting only ──
  const greetEl = document.getElementById('dash-greeting');
  const nameEl  = document.getElementById('welcome-name');
  if (greetEl) greetEl.textContent = getGreeting();
  if (nameEl)  nameEl.textContent  = isLoggedIn ? name : 'Welcome';

  // Guest info pill — hide when logged in
  const guestBadge = document.getElementById('guest-badge');
  const statsHint  = document.getElementById('stats-login-hint');
  if (guestBadge) guestBadge.classList.toggle('hidden', isLoggedIn);
  if (statsHint)  statsHint.classList.toggle('hidden', isLoggedIn);

  // ── Stats — clear if guest ──
  if (!isLoggedIn) {
    ['convert','compare','add','subtract','divide'].forEach(op => {
      const el = document.getElementById(`count-${op}`);
      if (el) el.textContent = '—';
    });
  }
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning 🌤';
  if (h < 17) return 'Good afternoon ☀️';
  return 'Good evening 🌙';
}

/* ═══════════════════════════════════════════════════
   API HELPER
═══════════════════════════════════════════════════ */
async function apiCall(endpoint, method = 'GET', body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (currentUser?.token) headers['Authorization'] = `Bearer ${currentUser.token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}${endpoint}`, opts);
  const text = await res.text();
  if (!res.ok) throw new Error(text || `HTTP ${res.status}`);
  try { return JSON.parse(text); } catch { return text; }
}

/* ═══════════════════════════════════════════════════
   DASHBOARD COUNTS
═══════════════════════════════════════════════════ */
async function loadDashboardCounts() {
  if (!currentUser) return;
  const ops = ['CONVERT','COMPARE','ADD','SUBTRACT','DIVIDE'];
  for (const op of ops) {
    try {
      const count = await apiCall(`/api/v1/quantities/count/${op}`);
      const el = document.getElementById(`count-${op.toLowerCase()}`);
      if (el) {
        el.textContent = count;
        el.style.animation = 'none';
        el.offsetHeight; // reflow
        el.style.animation = 'resultPop 0.4s cubic-bezier(0.34,1.56,0.64,1)';
      }
    } catch { /* silently skip */ }
  }
}

/* ═══════════════════════════════════════════════════
   CONVERT
═══════════════════════════════════════════════════ */
async function doConvert() {
  const value      = parseFloat(document.getElementById('conv-value').value);
  const type       = document.getElementById('conv-type').value;
  const fromUnit   = document.getElementById('conv-from-unit').value;
  const targetUnit = document.getElementById('conv-to-unit').value;

  if (isNaN(value)) { toast('Please enter a valid number', 'warning'); return; }

  const btn = document.querySelector('#page-convert .btn-action');
  setLoading(btn, true);

  try {
    const result = await apiCall(
      `/api/v1/quantities/convert?targetUnit=${targetUnit}`,
      'POST',
      { value, unit: fromUnit, measurementType: type }
    );
    showResult('conv-result',
      `${value} ${capitalize(fromUnit)} = <span class="result-value">${round(result.value)} ${capitalize(result.unit)}</span>`,
      'success'
    );
    toast('Conversion successful!', 'success');
  } catch(err) {
    showResult('conv-result', `<span class="result-value">${err.message}</span>`, 'error');
    toast(err.message, 'error');
  } finally {
    setLoading(btn, false);
  }
}

/* ═══════════════════════════════════════════════════
   COMPARE
═══════════════════════════════════════════════════ */
async function doCompare() {
  const q1 = {
    value: parseFloat(document.getElementById('cmp-val1').value),
    unit:  document.getElementById('cmp-unit1').value,
    measurementType: document.getElementById('cmp-type1').value,
  };
  const q2 = {
    value: parseFloat(document.getElementById('cmp-val2').value),
    unit:  document.getElementById('cmp-unit2').value,
    measurementType: document.getElementById('cmp-type2').value,
  };

  if (isNaN(q1.value) || isNaN(q2.value)) { toast('Please enter valid numbers', 'warning'); return; }

  const btn = document.querySelector('#page-compare .btn-action');
  setLoading(btn, true);

  try {
    const result = await apiCall('/api/v1/quantities/compare', 'POST', [q1, q2]);
    const equal = result === true || result === 'true';
    showResult('cmp-result',
      `<span class="result-label">Comparison Result</span>
       <span class="result-value">${equal ? '✓ Equal' : '✗ Not Equal'}</span>
       <span style="color:var(--text-muted);font-size:13px;margin-top:4px;display:block">
         ${q1.value} ${capitalize(q1.unit)} ${equal?'=':'≠'} ${q2.value} ${capitalize(q2.unit)}
       </span>`,
      equal ? 'success' : 'error'
    );
    toast(equal ? 'They are equal!' : 'Not equal', equal ? 'success' : 'info');
  } catch(err) {
    showResult('cmp-result', `<span class="result-value">${err.message}</span>`, 'error');
    toast(err.message, 'error');
  } finally {
    setLoading(btn, false);
  }
}

/* ═══════════════════════════════════════════════════
   ARITHMETIC
═══════════════════════════════════════════════════ */
async function doArithmetic() {
  const q1 = {
    value: parseFloat(document.getElementById('arith-val1').value),
    unit:  document.getElementById('arith-unit1').value,
    measurementType: document.getElementById('arith-type1').value,
  };
  const q2 = {
    value: parseFloat(document.getElementById('arith-val2').value),
    unit:  document.getElementById('arith-unit2').value,
    measurementType: document.getElementById('arith-type2').value,
  };

  if (isNaN(q1.value) || isNaN(q2.value)) { toast('Please enter valid numbers', 'warning'); return; }

  const endpoint = `/api/v1/quantities/${currentArithOp}`;
  const btn = document.querySelector('#page-arithmetic .btn-action');
  setLoading(btn, true);

  try {
    const result = await apiCall(endpoint, 'POST', [q1, q2]);

    // divide returns a plain number, others return QuantityDTO
    const isNumber = typeof result === 'number' || (typeof result === 'string' && !isNaN(parseFloat(result)));
    let display;
    if (currentArithOp === 'divide' || isNumber) {
      const num = typeof result === 'object' ? result : parseFloat(result);
      display = `<span class="result-label">Result</span><span class="result-value">${round(num)}</span>`;
    } else {
      display = `<span class="result-label">Result</span><span class="result-value">${round(result.value)} ${capitalize(result.unit)}</span>`;
    }
    showResult('arith-result', display, 'success');
    toast('Calculation complete!', 'success');
  } catch(err) {
    showResult('arith-result', `<span class="result-value">${err.message}</span>`, 'error');
    toast(err.message, 'error');
  } finally {
    setLoading(btn, false);
  }
}

/* ═══════════════════════════════════════════════════
   HISTORY
═══════════════════════════════════════════════════ */
async function loadHistory() {
  if (!currentUser) return;
  const list = document.getElementById('history-list');
  list.innerHTML = `<div class="history-empty"><i class="fa fa-spinner fa-spin"></i><p>Loading history...</p></div>`;

  try {
    const items = await apiCall(`/api/v1/quantities/history/${currentHistFilter}`);
    if (!items || items.length === 0) {
      list.innerHTML = `<div class="history-empty"><i class="fa fa-inbox"></i><p>No ${currentHistFilter.toLowerCase()} history yet.</p></div>`;
      return;
    }
    list.innerHTML = items.map(item => `
      <div class="history-item">
        <span class="hist-op-badge badge-${item.operation}">${item.operation}</span>
        <div class="hist-content">
          <div class="hist-operands">${item.operand1} → ${item.operand2 || ''}</div>
          <div class="hist-result">= ${item.result}</div>
        </div>
        <span class="hist-time">${formatTime(item.createdAt)}</span>
      </div>
    `).reverse().join('');
  } catch(err) {
    list.innerHTML = `<div class="history-empty"><i class="fa fa-triangle-exclamation"></i><p>${err.message}</p></div>`;
    toast('Failed to load history', 'error');
  }
}

/* ═══════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════ */
function toast(message, type = 'info', duration = 3500) {
  const icons = { success:'fa-circle-check', error:'fa-circle-xmark', info:'fa-circle-info', warning:'fa-triangle-exclamation' };
  const container = document.getElementById('toast-container');

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fa ${icons[type] || icons.info}"></i><span>${message}</span>`;
  container.appendChild(el);

  setTimeout(() => {
    el.classList.add('removing');
    setTimeout(() => el.remove(), 280);
  }, duration);
}

/* ═══════════════════════════════════════════════════
   UI HELPERS
═══════════════════════════════════════════════════ */
function showResult(id, html, type = '') {
  const el = document.getElementById(id);
  el.innerHTML = html;
  el.className = `result-box ${type}`;
}

function hideResult(id) {
  const el = document.getElementById(id);
  el.className = 'result-box hidden';
  el.innerHTML = '';
}

function setLoading(btn, loading) {
  if (!btn) return;
  if (loading) {
    btn.dataset.origHtml = btn.innerHTML;
    btn.innerHTML = `<span class="spinner"></span> Processing...`;
    btn.classList.add('loading');
    btn.disabled = true;
  } else {
    btn.innerHTML = btn.dataset.origHtml || btn.innerHTML;
    btn.classList.remove('loading');
    btn.disabled = false;
  }
}

function togglePass(inputId) {
  const input = document.getElementById(inputId);
  input.type = input.type === 'password' ? 'text' : 'password';
}

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('mobile-open');
  document.getElementById('sidebar-backdrop').classList.add('active');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('sidebar-backdrop').classList.remove('active');
}

function updateThemeIcon(theme) {
  const icon = document.getElementById('theme-icon');
  icon.className = theme === 'dark' ? 'fa fa-moon' : 'fa fa-sun';
}

/* ═══════════════════════════════════════════════════
   UTILS
═══════════════════════════════════════════════════ */
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function round(val, decimals = 6) {
  return parseFloat(parseFloat(val).toFixed(decimals)).toString();
}

function formatTime(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    const now = new Date();
    const diff = (now - d) / 1000;
    if (diff < 60)    return 'just now';
    if (diff < 3600)  return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
    return d.toLocaleDateString();
  } catch { return isoStr; }
}
