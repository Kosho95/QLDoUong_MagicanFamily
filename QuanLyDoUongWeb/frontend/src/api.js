export class ApiError extends Error {
  constructor(message, code, status, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const NO_REFRESH_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/change-password',
];

let refreshInFlight = null;

async function tryRefreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function request(path, options = {}, _retried = false) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  // Tự động gọi /api/auth/refresh đúng 1 lần khi Access Token hết hạn (401)
  if (res.status === 401 && !_retried && !NO_REFRESH_PATHS.includes(path)) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return request(path, options, true);
    }
  }

  let payload = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await res.json();
  }

  if (!res.ok) {
    const errObj = payload?.error || {};
    throw new ApiError(
      errObj.message || `Yêu cầu thất bại (${res.status})`,
      errObj.code || `HTTP_${res.status}`,
      res.status,
      errObj.details
    );
  }

  return payload;
}

function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      search.set(key, String(val).trim());
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const api = {
  health: () => request('/api/health'),

  // Auth & Password
  authMe: () => request('/api/auth/me'),
  authLogin: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  authRegister: (body) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  authRefresh: () => request('/api/auth/refresh', { method: 'POST' }),
  authLogout: () => request('/api/auth/logout', { method: 'POST' }),
  changePassword: (body) =>
    request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
  forgotPassword: (body) =>
    request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify(body) }),
  resetPassword: (body) =>
    request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),

  // Accounts (Admin / QuanLy)
  accounts: (params) => request(`/api/accounts${qs(params)}`),
  unassignedStaff: (params) => request(`/api/accounts/unassigned-staff${qs(params)}`),
  createAccount: (body) =>
    request('/api/accounts', { method: 'POST', body: JSON.stringify(body) }),
  toggleAccountStatus: (id, trangThai) =>
    request(`/api/accounts/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ trangThai }),
    }),

  // Branches (Admin CRUD)
  branches: () => request('/api/branches'),
  createBranch: (body) =>
    request('/api/branches', { method: 'POST', body: JSON.stringify(body) }),
  updateBranch: (id, body) =>
    request(`/api/branches/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  toggleBranchStatus: (id, trangThai) =>
    request(`/api/branches/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ trangThai }),
    }),

  // Catalog
  employees: (params) => request(`/api/employees${qs(params)}`),
  categories: () => request('/api/categories'),
  drinks: (params) => request(`/api/drinks${qs(params)}`),
  createDrink: (body) =>
    request('/api/drinks', { method: 'POST', body: JSON.stringify(body) }),
  drinkRecipe: (id) => request(`/api/drinks/${id}/recipe`),
  drinkHistory: (id) => request(`/api/drinks/${id}/history`),
  updateDrink: (id, body) =>
    request(`/api/drinks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  options: () => request('/api/options'),
  createOption: (body) =>
    request('/api/options', { method: 'POST', body: JSON.stringify(body) }),
  ingredients: () => request('/api/ingredients'),
  suppliers: () => request('/api/suppliers'),

  // Orders
  orders: (params) => request(`/api/orders${qs(params)}`),
  orderDetail: (id) => request(`/api/orders/${id}`),
  lastDeliveryAddress: () => request('/api/orders/last-delivery-address'),
  createOrder: (body) =>
    request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateOrderStatus: (id, trangThaiHD) =>
    request(`/api/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ trangThaiHD }),
    }),

  // Inventory
  inventory: (params) => request(`/api/inventory${qs(params)}`),

  // Stock imports
  stockImports: (params) => request(`/api/stock-imports${qs(params)}`),
  stockImportDetail: (id) => request(`/api/stock-imports/${id}`),
  createStockImport: (body) =>
    request('/api/stock-imports', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Customers
  customers: (params) => request(`/api/customers${qs(params)}`),
  createCustomer: (body) =>
    request('/api/customers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Reports
  reportDateRange: (params) => request(`/api/reports/date-range${qs(params)}`),
  reportSummary: (params) => request(`/api/reports/summary${qs(params)}`),
  reportPivot: (params) => request(`/api/reports/pivot-category-branch${qs(params)}`),
  reportTopDrinks: (params) => request(`/api/reports/top-drinks${qs(params)}`),
  reportToppings: (params) => request(`/api/reports/toppings${qs(params)}`),
  reportSizes: (params) => request(`/api/reports/sizes${qs(params)}`),
};
