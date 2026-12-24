const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Chuyển đổi cột Temporal DATETIME2 (lưu UTC trong SQL Server) sang chuỗi ISO có offset +07:00
 * và chuỗi hiển thị dễ đọc theo giờ Việt Nam.
 */
export function utcToVietnamDate(value) {
  if (!value) return null;
  const raw = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(raw.getTime())) return null;

  // Khi mssql chạy với useUTC: false, giá trị Date từ cột DATETIME2 UTC cần dựng lại từ các thành phần local
  // để không bị lệch múi giờ của máy chủ Node.js.
  const utcMs = Date.UTC(
    raw.getFullYear(),
    raw.getMonth(),
    raw.getDate(),
    raw.getHours(),
    raw.getMinutes(),
    raw.getSeconds(),
    raw.getMilliseconds()
  );

  // Kiểm tra mốc "infinity" của SQL Server Temporal Table
  if (raw.getFullYear() >= 9999) {
    return { isCurrent: true, utcIso: '9999-12-31T23:59:59.999Z', vnDisplay: 'Hiện hành' };
  }

  const vnDate = new Date(utcMs + VN_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  const vnDisplay = `${pad(vnDate.getUTCDate())}/${pad(vnDate.getUTCMonth() + 1)}/${vnDate.getUTCFullYear()} ${pad(vnDate.getUTCHours())}:${pad(vnDate.getUTCMinutes())}:${pad(vnDate.getUTCSeconds())}`;

  return {
    isCurrent: false,
    utcIso: new Date(utcMs).toISOString(),
    vnDisplay,
  };
}

/**
 * Định dạng DATETIME2 lưu theo giờ địa phương (SYSDATETIME()) mà không làm lệch múi giờ.
 */
export function formatLocalDateTime(value) {
  if (!value) return null;
  const raw = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(raw.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${raw.getFullYear()}-${pad(raw.getMonth() + 1)}-${pad(raw.getDate())}T${pad(raw.getHours())}:${pad(raw.getMinutes())}:${pad(raw.getSeconds())}`;
}
