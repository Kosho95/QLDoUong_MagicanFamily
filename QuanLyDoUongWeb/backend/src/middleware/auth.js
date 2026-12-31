import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { AppError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'qldu_token';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new AppError(
      500,
      'JWT_CONFIG_MISSING',
      'Thiếu JWT_SECRET hợp lệ trong backend/.env (tối thiểu 16 ký tự).'
    );
  }
  return secret;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      maTK: user.maTK,
      vaiTro: user.vaiTro,
      maNV: user.maNV ?? null,
      maKH: user.maKH ?? null,
      maCN: user.maCN ?? null,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

export function setAuthCookie(res, token) {
  const isSecure = (process.env.COOKIE_SECURE ?? 'false').toLowerCase() === 'true';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000, // 8 giờ
  });
}

export function clearAuthCookie(res) {
  const isSecure = (process.env.COOKIE_SECURE ?? 'false').toLowerCase() === 'true';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
  });
}

export async function loadAccountById(maTK) {
  const pool = await getPool();
  const req = pool.request().input('MaTK', sql.Int, maTK);
  const res = await req.query(`
    SELECT
      tk.MaTK,
      tk.TenDangNhap,
      tk.VaiTro,
      tk.MaNV,
      tk.MaKH,
      tk.TrangThai,
      tk.NgayTao,
      nv.MaCN,
      cn.TenCN,
      nv.HoTen AS TenNV,
      nv.ViTri AS ViTriNV,
      kh.HoTen AS TenKH,
      kh.SoDienThoai AS SdtKH,
      kh.DiemTichLuy,
      kh.HangThanhVien
    FROM dbo.TaiKhoan tk
    LEFT JOIN dbo.NhanVien nv ON tk.MaNV = nv.MaNV
    LEFT JOIN dbo.ChiNhanh cn ON nv.MaCN = cn.MaCN
    LEFT JOIN dbo.KhachHang kh ON tk.MaKH = kh.MaKH
    WHERE tk.MaTK = @MaTK
  `);
  const row = res.recordset[0];
  if (!row) return null;

  return {
    maTK: Number(row.MaTK),
    tenDangNhap: row.TenDangNhap,
    vaiTro: row.VaiTro,
    maNV: row.MaNV !== null ? Number(row.MaNV) : null,
    maKH: row.MaKH !== null ? Number(row.MaKH) : null,
    maCN: row.MaCN !== null ? Number(row.MaCN) : null,
    tenCN: row.TenCN || null,
    hoTen: row.TenNV || row.TenKH || row.TenDangNhap,
    viTri: row.ViTriNV || null,
    soDienThoai: row.SdtKH || null,
    diemTichLuy: row.DiemTichLuy !== null && row.DiemTichLuy !== undefined ? Number(row.DiemTichLuy) : null,
    hangThanhVien: row.HangThanhVien || null,
    trangThai: Boolean(row.TrangThai),
  };
}

export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập để tiếp tục.');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.');
    }

    const account = await loadAccountById(Number(decoded.maTK));
    if (!account) {
      throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'Tài khoản không còn tồn tại.');
    }
    if (!account.trangThai) {
      throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');
    }

    req.user = account;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập để tiếp tục.'));
    }
    if (!allowedRoles.includes(req.user.vaiTro)) {
      return next(
        new AppError(
          403,
          'FORBIDDEN',
          `Vai trò "${req.user.vaiTro}" không có quyền thực hiện thao tác này.`
        )
      );
    }
    return next();
  };
}

/**
 * Đảm bảo NhanVien và QuanLy chỉ được thao tác/đọc dữ liệu đúng MaCN của mình.
 * Admin được phép thao tác mọi chi nhánh.
 */
export function resolveScopedBranchId(user, requestedBranchId) {
  const hasRequested =
    requestedBranchId !== undefined &&
    requestedBranchId !== null &&
    String(requestedBranchId).trim() !== '';

  if (user.vaiTro === 'Admin') {
    return hasRequested ? Number(requestedBranchId) : null;
  }

  if (user.vaiTro === 'QuanLy' || user.vaiTro === 'NhanVien') {
    if (!user.maCN) {
      throw new AppError(403, 'NO_BRANCH_ASSIGNED', 'Tài khoản nhân sự chưa được gán chi nhánh.');
    }
    if (hasRequested && Number(requestedBranchId) !== Number(user.maCN)) {
      throw new AppError(
        403,
        'FORBIDDEN_BRANCH',
        `Bạn chỉ có quyền thao tác dữ liệu tại chi nhánh #${user.maCN} (${user.tenCN || ''}).`
      );
    }
    return Number(user.maCN);
  }

  return hasRequested ? Number(requestedBranchId) : null;
}
