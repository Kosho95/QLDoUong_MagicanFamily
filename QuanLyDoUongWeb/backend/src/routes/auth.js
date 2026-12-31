import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getPool, sql } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  clearAuthCookie,
  clearRefreshCookie,
  hashOpaqueToken,
  issueRefreshToken,
  loadAccountById,
  REFRESH_COOKIE_NAME,
  requireAuth,
  revokeAllRefreshTokensForUser,
  revokeRefreshToken,
  rotateRefreshToken,
  setAuthCookie,
  setRefreshCookie,
  signAuthToken,
} from '../middleware/auth.js';

const router = Router();
const SALT_ROUNDS = 10;

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};

    if (body.vaiTro !== undefined && body.vaiTro !== 'KhachHang') {
      throw new AppError(
        403,
        'ROLE_NOT_ALLOWED',
        'Cổng đăng ký chỉ hỗ trợ tạo tài khoản Khách hàng (KhachHang).'
      );
    }

    const tenDangNhap = String(body.tenDangNhap ?? '').trim();
    const matKhau = String(body.matKhau ?? '');
    const hoTen = String(body.hoTen ?? '').trim();
    const soDienThoai = body.soDienThoai ? String(body.soDienThoai).trim() : null;

    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(tenDangNhap)) {
      throw new AppError(
        400,
        'INVALID_USERNAME',
        'Tên đăng nhập từ 3–50 ký tự, chỉ gồm chữ cái, số và dấu ._-'
      );
    }
    if (matKhau.length < 6 || matKhau.length > 100) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Mật khẩu phải từ 6 đến 100 ký tự.');
    }
    if (!hoTen || hoTen.length > 100) {
      throw new AppError(400, 'INVALID_NAME', 'Họ và tên không được để trống (tối đa 100 ký tự).');
    }
    if (soDienThoai && !/^[0-9+\-\s]{8,15}$/.test(soDienThoai)) {
      throw new AppError(400, 'INVALID_PHONE', 'Số điện thoại không hợp lệ (8–15 chữ số).');
    }

    const pool = await getPool();
    const dupCheck = await pool
      .request()
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .query('SELECT MaTK FROM dbo.TaiKhoan WHERE TenDangNhap = @TenDangNhap');

    if (dupCheck.recordset.length > 0) {
      throw new AppError(409, 'USERNAME_EXISTS', 'Tên đăng nhập đã được sử dụng.');
    }

    const matKhauHash = await bcrypt.hash(matKhau, SALT_ROUNDS);

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    let newMaTK;
    try {
      const custRes = await new sql.Request(transaction)
        .input('HoTen', sql.NVarChar(100), hoTen)
        .input('SoDienThoai', sql.VarChar(15), soDienThoai)
        .query(`
          INSERT INTO dbo.KhachHang (HoTen, SoDienThoai, DiemTichLuy, HangThanhVien)
          OUTPUT INSERTED.MaKH
          VALUES (@HoTen, @SoDienThoai, 0, N'Thường')
        `);

      const newMaKH = Number(custRes.recordset[0].MaKH);

      const accRes = await new sql.Request(transaction)
        .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
        .input('MatKhauHash', sql.NVarChar(255), matKhauHash)
        .input('MaKH', sql.Int, newMaKH)
        .query(`
          INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
          OUTPUT INSERTED.MaTK
          VALUES (@TenDangNhap, @MatKhauHash, N'KhachHang', NULL, @MaKH, 1)
        `);

      newMaTK = Number(accRes.recordset[0].MaTK);
      await transaction.commit();
    } catch (err) {
      if (transaction._aborted !== true) {
        try {
          await transaction.rollback();
        } catch {
          // ignore
        }
      }
      throw err;
    }

    const user = await loadAccountById(newMaTK);
    const accessToken = signAuthToken(user);
    const { rawToken: refreshToken } = await issueRefreshToken(user.maTK);
    setAuthCookie(res, accessToken);
    setRefreshCookie(res, refreshToken);

    res.status(201).json({
      message: 'Đăng ký tài khoản thành viên thành công!',
      user,
    });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const tenDangNhap = String(req.body?.tenDangNhap ?? '').trim();
    const matKhau = String(req.body?.matKhau ?? '');
    const portal = req.body?.portal ? String(req.body.portal).trim() : null;

    if (!tenDangNhap || !matKhau) {
      throw new AppError(400, 'MISSING_CREDENTIALS', 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .query(`
        SELECT MaTK, TenDangNhap, MatKhauHash, VaiTro, TrangThai
        FROM dbo.TaiKhoan
        WHERE TenDangNhap = @TenDangNhap
      `);

    const row = result.recordset[0];
    if (!row) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng.');
    }

    const matched = await bcrypt.compare(matKhau, row.MatKhauHash);
    if (!matched) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng.');
    }

    if (!row.TrangThai) {
      throw new AppError(
        403,
        'ACCOUNT_LOCKED',
        'Tài khoản này đang bị khóa. Vui lòng liên hệ Quản lý hoặc Admin.'
      );
    }

    if (portal === 'staff' && row.VaiTro === 'KhachHang') {
      throw new AppError(
        403,
        'WRONG_PORTAL',
        'Tài khoản Khách hàng vui lòng đăng nhập tại cổng Khách hàng (/login).'
      );
    }

    if (portal === 'customer' && row.VaiTro !== 'KhachHang') {
      throw new AppError(
        403,
        'WRONG_PORTAL',
        'Tài khoản nội bộ (Nhân viên/Quản lý/Admin) vui lòng đăng nhập tại /staff/login.'
      );
    }

    const user = await loadAccountById(Number(row.MaTK));
    const accessToken = signAuthToken(user);
    const { rawToken: refreshToken } = await issueRefreshToken(user.maTK);
    setAuthCookie(res, accessToken);
    setRefreshCookie(res, refreshToken);

    res.json({
      message: 'Đăng nhập thành công.',
      user,
    });
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const rawOldToken = req.cookies?.[REFRESH_COOKIE_NAME];
    try {
      const { account, newRawRefreshToken } = await rotateRefreshToken(rawOldToken);
      const newAccessToken = signAuthToken(account);
      setAuthCookie(res, newAccessToken);
      setRefreshCookie(res, newRawRefreshToken);
      res.json({ message: 'Đã làm mới phiên đăng nhập.', user: account });
    } catch (err) {
      clearAuthCookie(res);
      clearRefreshCookie(res);
      throw err;
    }
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await revokeRefreshToken(req.cookies?.[REFRESH_COOKIE_NAME]);
    clearAuthCookie(res);
    clearRefreshCookie(res);
    res.json({ message: 'Đã đăng xuất và thu hồi Refresh Token.' });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);

router.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const matKhauCu = String(req.body?.matKhauCu ?? '');
    const matKhauMoi = String(req.body?.matKhauMoi ?? '');

    if (!matKhauCu || !matKhauMoi) {
      throw new AppError(400, 'MISSING_PASSWORDS', 'Vui lòng nhập mật khẩu cũ và mật khẩu mới.');
    }
    if (matKhauMoi.length < 6 || matKhauMoi.length > 100) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Mật khẩu mới phải từ 6 đến 100 ký tự.');
    }
    if (matKhauCu === matKhauMoi) {
      throw new AppError(400, 'SAME_PASSWORD', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    }

    const pool = await getPool();
    const resAcc = await pool
      .request()
      .input('MaTK', sql.Int, req.user.maTK)
      .query('SELECT MatKhauHash FROM dbo.TaiKhoan WHERE MaTK = @MaTK');

    const row = resAcc.recordset[0];
    if (!row || !(await bcrypt.compare(matKhauCu, row.MatKhauHash))) {
      throw new AppError(401, 'WRONG_CURRENT_PASSWORD', 'Mật khẩu hiện tại không chính xác.');
    }

    const newHash = await bcrypt.hash(matKhauMoi, SALT_ROUNDS);
    await pool
      .request()
      .input('MaTK', sql.Int, req.user.maTK)
      .input('MatKhauHash', sql.NVarChar(255), newHash)
      .query('UPDATE dbo.TaiKhoan SET MatKhauHash = @MatKhauHash WHERE MaTK = @MaTK');

    // Thu hồi toàn bộ Refresh Token cũ và cấp cặp token mới cho phiên hiện tại
    await revokeAllRefreshTokensForUser(req.user.maTK);
    const accessToken = signAuthToken(req.user);
    const { rawToken: refreshToken } = await issueRefreshToken(req.user.maTK);
    setAuthCookie(res, accessToken);
    setRefreshCookie(res, refreshToken);

    res.json({
      message: 'Đổi mật khẩu thành công. Các phiên đăng nhập khác đã bị thu hồi.',
    });
  })
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const tenDangNhap = String(req.body?.tenDangNhap ?? '').trim();
    if (!tenDangNhap) {
      throw new AppError(400, 'MISSING_USERNAME', 'Vui lòng nhập tên đăng nhập.');
    }

    const pool = await getPool();
    const resAcc = await pool
      .request()
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .query('SELECT MaTK, TrangThai FROM dbo.TaiKhoan WHERE TenDangNhap = @TenDangNhap');

    const isDev = (process.env.NODE_ENV || 'development') !== 'production';
    const row = resAcc.recordset[0];
    if (!row || !row.TrangThai) {
      // Phản hồi chung tránh dò tên đăng nhập tồn tại
      return res.json({
        message: 'Nếu tài khoản tồn tại và đang hoạt động, mã đặt lại mật khẩu (hạn 15 phút) đã được tạo.',
      });
    }

    const rawCode = String(crypto.randomInt(100000, 999999));
    const tokenHash = hashOpaqueToken(rawCode);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    // Đánh dấu mã cũ chưa dùng là đã hết hiệu lực
    await pool
      .request()
      .input('MaTK', sql.Int, Number(row.MaTK))
      .query('UPDATE dbo.PasswordResetTokens SET UsedAt = SYSDATETIME() WHERE MaTK = @MaTK AND UsedAt IS NULL');

    await pool
      .request()
      .input('MaTK', sql.Int, Number(row.MaTK))
      .input('TokenHash', sql.VarChar(128), tokenHash)
      .input('ExpiresAt', sql.DateTime2(0), expiresAt)
      .query(`
        INSERT INTO dbo.PasswordResetTokens (MaTK, TokenHash, ExpiresAt)
        VALUES (@MaTK, @TokenHash, @ExpiresAt)
      `);

    if (isDev) {
      console.log(`[DEV ONLY] Mã đặt lại mật khẩu cho "${tenDangNhap}": ${rawCode} (hạn 15 phút)`);
    }

    res.json({
      message: 'Mã đặt lại mật khẩu (hạn 15 phút) đã được tạo (mô phỏng gửi email ở môi trường dev).',
      ...(isDev ? { demoResetCode: rawCode, expiresAt: expiresAt.toISOString() } : {}),
    });
  })
);

router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const tenDangNhap = String(req.body?.tenDangNhap ?? '').trim();
    const resetCode = String(req.body?.resetCode ?? '').trim();
    const matKhauMoi = String(req.body?.matKhauMoi ?? '');

    if (!tenDangNhap || !resetCode || !matKhauMoi) {
      throw new AppError(400, 'MISSING_FIELDS', 'Cần nhập tên đăng nhập, mã xác nhận và mật khẩu mới.');
    }
    if (matKhauMoi.length < 6 || matKhauMoi.length > 100) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Mật khẩu mới phải từ 6 đến 100 ký tự.');
    }

    const pool = await getPool();
    const accRes = await pool
      .request()
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .query('SELECT MaTK, TrangThai FROM dbo.TaiKhoan WHERE TenDangNhap = @TenDangNhap');

    const acc = accRes.recordset[0];
    if (!acc || !acc.TrangThai) {
      throw new AppError(400, 'INVALID_RESET_CODE', 'Mã đặt lại không hợp lệ hoặc đã hết hạn.');
    }

    const tokenRes = await pool
      .request()
      .input('MaTK', sql.Int, Number(acc.MaTK))
      .input('TokenHash', sql.VarChar(128), hashOpaqueToken(resetCode))
      .query(`
        SELECT TOP 1 MaPRT, ExpiresAt, UsedAt
        FROM dbo.PasswordResetTokens
        WHERE MaTK = @MaTK AND TokenHash = @TokenHash
        ORDER BY MaPRT DESC
      `);

    const tok = tokenRes.recordset[0];
    if (!tok || tok.UsedAt !== null || new Date(tok.ExpiresAt).getTime() <= Date.now()) {
      throw new AppError(400, 'INVALID_RESET_CODE', 'Mã đặt lại không hợp lệ, đã sử dụng hoặc hết hạn.');
    }

    const newHash = await bcrypt.hash(matKhauMoi, SALT_ROUNDS);
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      await new sql.Request(tx)
        .input('MaTK', sql.Int, Number(acc.MaTK))
        .input('MatKhauHash', sql.NVarChar(255), newHash)
        .query('UPDATE dbo.TaiKhoan SET MatKhauHash = @MatKhauHash WHERE MaTK = @MaTK');

      await new sql.Request(tx)
        .input('MaPRT', sql.Int, Number(tok.MaPRT))
        .query('UPDATE dbo.PasswordResetTokens SET UsedAt = SYSDATETIME() WHERE MaPRT = @MaPRT');

      await new sql.Request(tx)
        .input('MaTK', sql.Int, Number(acc.MaTK))
        .query('UPDATE dbo.RefreshTokens SET RevokedAt = SYSDATETIME() WHERE MaTK = @MaTK AND RevokedAt IS NULL');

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

    res.json({
      message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    });
  })
);

export default router;
