export class ApiError extends Error {
  constructor(message, code, status, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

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

  // Catalog
  branches: () => request('/api/branches'),
  employees: (params) => request(`/api/employees${qs(params)}`),
  categories: () => request('/api/categories'),
  drinks: (params) => request(`/api/drinks${qs(params)}`),
  drinkRecipe: (id) => request(`/api/drinks/${id}/recipe`),
  drinkHistory: (id) => request(`/api/drinks/${id}/history`),
  updateDrink: (id, body) =>
    request(`/api/drinks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  options: () => request('/api/options'),
  ingredients: () => request('/api/ingredients'),
  suppliers: () => request('/api/suppliers'),

  // Orders
  orders: (params) => request(`/api/orders${qs(params)}`),
  orderDetail: (id) => request(`/api/orders/${id}`),
  createOrder: (body) =>
    request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(body),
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
  reportDateRange: () => request('/api/reports/date-range'),
  reportSummary: (params) => request(`/api/reports/summary${qs(params)}`),
  reportPivot: (params) => request(`/api/reports/pivot-category-branch${qs(params)}`),
  reportTopDrinks: (params) => request(`/api/reports/top-drinks${qs(params)}`),
  reportToppings: (params) => request(`/api/reports/toppings${qs(params)}`),
  reportSizes: (params) => request(`/api/reports/sizes${qs(params)}`),
};
