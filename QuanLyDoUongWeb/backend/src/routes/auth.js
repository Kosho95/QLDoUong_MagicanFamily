import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getPool, sql } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  clearAuthCookie,
  loadAccountById,
  requireAuth,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth.js';

const router = Router();
const SALT_ROUNDS = 10;

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};

    // Chặn leo thang đặc quyền: tuyệt đối không nhận VaiTro từ client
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
    const token = signAuthToken(user);
    setAuthCookie(res, token);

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
    const token = signAuthToken(user);
    setAuthCookie(res, token);

    res.json({
      message: 'Đăng nhập thành công.',
      user,
    });
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Đã đăng xuất.' });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);

export default router;
