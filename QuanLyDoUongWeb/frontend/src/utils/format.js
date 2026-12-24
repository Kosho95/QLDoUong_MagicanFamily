export function formatVND(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('vi-VN').format(Math.round(num)) + ' đ';
}

export function formatNumber(value, maxFractionDigits = 2) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: maxFractionDigits }).format(num);
}

export function formatDateTime(isoLocal) {
  if (!isoLocal) return '—';
  const match = String(isoLocal).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return String(isoLocal);
  const [, y, m, d, hh, mm, ss = '00'] = match;
  return `${d}/${m}/${y} ${hh}:${mm}:${ss}`;
}

export function parseDrinkOptions(item) {
  if (!item) return null;
  if (item.TuyChonParsed && typeof item.TuyChonParsed === 'object') {
    return item.TuyChonParsed;
  }
  if (!item.TuyChonJSON) return null;
  try {
    return JSON.parse(item.TuyChonJSON);
  } catch {
    return null;
  }
}

export function formatOptionsSummary(opt) {
  if (!opt) return 'Mặc định';
  const parts = [];
  if (opt.size?.ten) parts.push(`Size ${opt.size.ten}`);
  if (opt.duong?.ten) parts.push(`Đường ${opt.duong.ten}`);
  if (opt.da?.ten) parts.push(opt.da.ten);
  if (Array.isArray(opt.topping) && opt.topping.length > 0) {
    parts.push(`+ ${opt.topping.map((t) => t.ten).join(', ')}`);
  }
  return parts.join(' • ') || 'Mặc định';
}

export const TIER_BADGE_MAP = {
  'Kim Cương': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Vàng': 'bg-amber-50 text-amber-800 border-amber-200',
  'Bạc': 'bg-slate-100 text-slate-700 border-slate-300',
  'Thường': 'bg-subtle text-ink-secondary border-line',
};
