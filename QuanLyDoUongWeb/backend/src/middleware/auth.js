import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getPool, sql } from '../config/db.js';
import { AppError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'qldu_token';
export const REFRESH_COOKIE_NAME = 'qldu_refresh';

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

function getCookieBaseOptions() {
  const isSecure = (process.env.COOKIE_SECURE ?? 'false').toLowerCase() === 'true';
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
  };
}

export function hashOpaqueToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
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
    { expiresIn: process.env.JWT_EXPIRES_IN || '20m' }
  );
}

export function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getCookieBaseOptions(),
    maxAge: 30 * 60 * 1000, // 30 phút (Access Token ngắn hạn)
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, getCookieBaseOptions());
}

export function setRefreshCookie(res, rawRefreshToken) {
  const days = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS) || 7);
  res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, {
    ...getCookieBaseOptions(),
    maxAge: days * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, getCookieBaseOptions());
}

export async function issueRefreshToken(maTK) {
  const pool = await getPool();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const days = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS) || 7);
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  await pool
    .request()
    .input('MaTK', sql.Int, maTK)
    .input('TokenHash', sql.VarChar(128), tokenHash)
    .input('ExpiresAt', sql.DateTime2(0), expiresAt)
    .query(`
      INSERT INTO dbo.RefreshTokens (MaTK, TokenHash, ExpiresAt)
      VALUES (@MaTK, @TokenHash, @ExpiresAt)
    `);

  return { rawToken, expiresAt };
}

export async function revokeRefreshToken(rawToken) {
  if (!rawToken) return;
  const pool = await getPool();
  await pool
    .request()
    .input('TokenHash', sql.VarChar(128), hashOpaqueToken(rawToken))
    .query(`
      UPDATE dbo.RefreshTokens
      SET RevokedAt = SYSDATETIME()
      WHERE TokenHash = @TokenHash AND RevokedAt IS NULL
    `);
}

export async function revokeAllRefreshTokensForUser(maTK) {
  const pool = await getPool();
  await pool
    .request()
    .input('MaTK', sql.Int, maTK)
    .query(`
      UPDATE dbo.RefreshTokens
      SET RevokedAt = SYSDATETIME()
      WHERE MaTK = @MaTK AND RevokedAt IS NULL
    `);
}

export async function rotateRefreshToken(rawOldToken) {
  if (!rawOldToken) {
    throw new AppError(401, 'MISSING_REFRESH_TOKEN', 'Không tìm thấy Refresh Token.');
  }

  const pool = await getPool();
  const oldHash = hashOpaqueToken(rawOldToken);

  const checkRes = await pool
    .request()
    .input('TokenHash', sql.VarChar(128), oldHash)
    .query(`
      SELECT MaRT, MaTK, ExpiresAt, RevokedAt
      FROM dbo.RefreshTokens
      WHERE TokenHash = @TokenHash
    `);

  const row = checkRes.recordset[0];
  if (!row) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh Token không hợp lệ.');
  }
  if (row.RevokedAt !== null) {
    throw new AppError(401, 'REFRESH_TOKEN_REVOKED', 'Refresh Token đã bị thu hồi.');
  }
  if (new Date(row.ExpiresAt).getTime() <= Date.now()) {
    throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh Token đã hết hạn. Vui lòng đăng nhập lại.');
  }

  const account = await loadAccountById(Number(row.MaTK));
  if (!account || !account.trangThai) {
    await revokeAllRefreshTokensForUser(Number(row.MaTK));
    throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản không tồn tại hoặc đã bị khóa.');
  }

  // Rotation: thu hồi token cũ và cấp token mới trong Transaction
  const newRaw = crypto.randomBytes(32).toString('hex');
  const newHash = hashOpaqueToken(newRaw);
  const days = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS) || 7);
  const newExpiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    await new sql.Request(tx)
      .input('MaRT', sql.Int, Number(row.MaRT))
      .query('UPDATE dbo.RefreshTokens SET RevokedAt = SYSDATETIME() WHERE MaRT = @MaRT AND RevokedAt IS NULL');

    await new sql.Request(tx)
      .input('MaTK', sql.Int, account.maTK)
      .input('TokenHash', sql.VarChar(128), newHash)
      .input('ExpiresAt', sql.DateTime2(0), newExpiresAt)
      .query(`
        INSERT INTO dbo.RefreshTokens (MaTK, TokenHash, ExpiresAt)
        VALUES (@MaTK, @TokenHash, @ExpiresAt)
      `);

    await tx.commit();
  } catch (err) {
    if (tx._aborted !== true) {
      try {
        await tx.rollback();
      } catch {
        // ignore
      }
    }
    throw err;
  }

  return { account, newRawRefreshToken: newRaw };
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
    diemTichLuy:
      row.DiemTichLuy !== null && row.DiemTichLuy !== undefined ? Number(row.DiemTichLuy) : null,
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
