const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export const AUTH_TOKEN_KEY = 'cafepos_admin_token';

export function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
  else localStorage.removeItem(AUTH_TOKEN_KEY);
}

export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (res.status === 401) {
    clearAuthToken();
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
  if (!res.ok) {
    const msg = (data && typeof data === 'object' && data.message) || res.statusText || 'Request failed';
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  del: (path) => request(path, { method: 'DELETE' }),
};

export const DATE_FORMAT_OPTIONS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (31/12/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/31/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-31)' },
  { value: 'DD MMM YYYY', label: 'DD MMM YYYY (31 Dec 2026)' },
];

const DEFAULT_PREFS = {
  currency: 'PKR',
  currencySymbol: 'Rs.',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
};

let formatPrefs = { ...DEFAULT_PREFS };

export function setFormatPrefs(settings = {}) {
  if (!settings || typeof settings !== 'object') return;
  formatPrefs = {
    currency: settings.currency || DEFAULT_PREFS.currency,
    currencySymbol: settings.currencySymbol || DEFAULT_PREFS.currencySymbol,
    dateFormat: settings.dateFormat || DEFAULT_PREFS.dateFormat,
    timeFormat: settings.timeFormat || DEFAULT_PREFS.timeFormat,
  };
}

export function getFormatPrefs() {
  return { ...formatPrefs };
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function validDate(d) {
  if (!d) return null;
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatCurrency(n, symbolOverride) {
  const sym = symbolOverride !== undefined ? symbolOverride : formatPrefs.currencySymbol;
  const s = String(sym || 'Rs.');
  const space = /[A-Za-z.]$/.test(s) ? ' ' : '';
  const num = Number(n || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `${s}${space}${safe.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
}

export function money(n, symbolOverride) {
  return formatCurrency(n, symbolOverride);
}

export function formatDateBy(d, dateFormat = formatPrefs.dateFormat) {
  const date = validDate(d);
  if (!date) return '-';
  const dd = pad2(date.getDate());
  const mm = pad2(date.getMonth() + 1);
  const yyyy = String(date.getFullYear());
  switch (dateFormat) {
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'DD MMM YYYY':
      return `${dd} ${MONTH_SHORT[date.getMonth()]} ${yyyy}`;
    case 'DD/MM/YYYY':
    default:
      return `${dd}/${mm}/${yyyy}`;
  }
}

export function formatTimeBy(d, timeFormat = formatPrefs.timeFormat) {
  const date = validDate(d);
  if (!date) return '-';
  const h = date.getHours();
  const m = pad2(date.getMinutes());
  if (timeFormat === '24h') return `${pad2(h)}:${m}`;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${pad2(h12)}:${m} ${suffix}`;
}

export function formatDateTimeBy(d, dateFormat = formatPrefs.dateFormat, timeFormat = formatPrefs.timeFormat) {
  if (!validDate(d)) return '-';
  return `${formatDateBy(d, dateFormat)} ${formatTimeBy(d, timeFormat)}`;
}

export function paymentLabel(method) {
  const map = {
    cash: 'Cash',
    card: 'Card',
    bank_transfer: 'Bank Transfer',
    online: 'Online Payment',
    other: 'Other',
  };
  return map[method] || method || 'Cash';
}

export function fmtDate(d) {
  return formatDateBy(d);
}

export function fmtDateTime(d) {
  return formatDateTimeBy(d);
}

export function toInputDate(d) {
  const x = validDate(d) || new Date();
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
}
