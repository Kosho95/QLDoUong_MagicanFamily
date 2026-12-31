import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getPool, sql } from '../config/db.js';
import { AppError, asyncHandler, parsePositiveInt } from '../utils/errors.js';
import { formatLocalDateTime } from '../utils/time.js';
import { requireAuth, requireRole, resolveScopedBranchId } from '../middleware/auth.js';

const router = Router();
const SALT_ROUNDS = 10;
const ALLOWED_ROLES = ['Admin', 'QuanLy', 'NhanVien', 'KhachHang'];

router.use(requireAuth, requireRole('Admin', 'QuanLy'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (req.user.vaiTro === 'QuanLy') {
      // Quản lý chỉ quản lý tài khoản NhanVien thuộc đúng chi nhánh mình
      request.input('MaCN', sql.Int, scopedBranchId);
      conditions.push("tk.VaiTro = N'NhanVien' AND nv.MaCN = @MaCN");
    } else {
      if (scopedBranchId !== null) {
        request.input('MaCN', sql.Int, scopedBranchId);
        conditions.push('nv.MaCN = @MaCN');
      }
      if (req.query.role && String(req.query.role).trim()) {
        const role = String(req.query.role).trim();
        if (!ALLOWED_ROLES.includes(role)) {
          throw new AppError(400, 'INVALID_ROLE', 'Vai trò lọc không hợp lệ.');
        }
        request.input('VaiTro', sql.NVarChar(20), role);
        conditions.push('tk.VaiTro = @VaiTro');
      }
    }

    if (req.query.search && String(req.query.search).trim()) {
      request.input('Search', sql.NVarChar(100), `%${String(req.query.search).trim()}%`);
      conditions.push(
        '(tk.TenDangNhap LIKE @Search OR nv.HoTen LIKE @Search OR kh.HoTen LIKE @Search)'
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(`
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
        COALESCE(nv.HoTen, kh.HoTen, tk.TenDangNhap) AS HoTen,
        nv.ViTri AS ViTriNV,
        kh.SoDienThoai AS SdtKH
      FROM dbo.TaiKhoan tk
      LEFT JOIN dbo.NhanVien nv ON tk.MaNV = nv.MaNV
      LEFT JOIN dbo.ChiNhanh cn ON nv.MaCN = cn.MaCN
      LEFT JOIN dbo.KhachHang kh ON tk.MaKH = kh.MaKH
      ${where}
      ORDER BY tk.MaTK DESC
    `);

    res.json({
      data: result.recordset.map((r) => ({
        ...r,
        TrangThai: Boolean(r.TrangThai),
        NgayTao: formatLocalDateTime(r.NgayTao),
      })),
    });
  })
);

router.get(
  '/unassigned-staff',
  asyncHandler(async (req, res) => {
    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const request = pool.request();
    const conditions = ['tk.MaTK IS NULL'];

    if (scopedBranchId !== null) {
      request.input('MaCN', sql.Int, scopedBranchId);
      conditions.push('nv.MaCN = @MaCN');
    }

    const result = await request.query(`
      SELECT nv.MaNV, nv.MaCN, cn.TenCN, nv.HoTen, nv.ViTri, nv.CaLamViec
      FROM dbo.NhanVien nv
      JOIN dbo.ChiNhanh cn ON nv.MaCN = cn.MaCN
      LEFT JOIN dbo.TaiKhoan tk ON tk.MaNV = nv.MaNV
      WHERE ${conditions.join(' AND ')}
      ORDER BY nv.MaCN, nv.MaNV
    `);

    res.json({ data: result.recordset });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const tenDangNhap = String(body.tenDangNhap ?? '').trim();
    const matKhau = String(body.matKhau ?? '');
    const vaiTro = String(body.vaiTro ?? '').trim();
    const maNV = body.maNV !== undefined && body.maNV !== null && body.maNV !== ''
      ? parsePositiveInt(body.maNV, 'maNV')
      : null;

    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(tenDangNhap)) {
      throw new AppError(400, 'INVALID_USERNAME', 'Tên đăng nhập 3–50 ký tự (chữ, số, ._-)');
    }
    if (matKhau.length < 6 || matKhau.length > 100) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Mật khẩu tối thiểu 6 ký tự.');
    }

    if (req.user.vaiTro === 'QuanLy') {
      if (vaiTro !== 'NhanVien') {
        throw new AppError(403, 'FORBIDDEN', 'Quản lý chỉ được tạo tài khoản vai trò NhanVien.');
      }
      if (!maNV) {
        throw new AppError(400, 'MISSING_MANV', 'Cần chọn nhân viên thuộc chi nhánh của bạn.');
      }
    } else if (!['Admin', 'QuanLy', 'NhanVien'].includes(vaiTro)) {
      throw new AppError(400, 'INVALID_ROLE', 'Vai trò tạo mới chỉ gồm Admin, QuanLy hoặc NhanVien.');
    }

    if ((vaiTro === 'QuanLy' || vaiTro === 'NhanVien') && !maNV) {
      throw new AppError(400, 'MISSING_MANV', 'Tài khoản QuanLy/NhanVien bắt buộc gắn với MaNV.');
    }

    const pool = await getPool();

    if (maNV !== null) {
      const nvRes = await pool
        .request()
        .input('MaNV', sql.Int, maNV)
        .query('SELECT MaNV, MaCN, HoTen, ViTri FROM dbo.NhanVien WHERE MaNV = @MaNV');

      if (!nvRes.recordset.length) {
        throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Nhân viên không tồn tại.');
      }

      if (req.user.vaiTro === 'QuanLy' && Number(nvRes.recordset[0].MaCN) !== Number(req.user.maCN)) {
        throw new AppError(
          403,
          'FORBIDDEN_BRANCH',
          'Không thể tạo tài khoản cho nhân viên thuộc chi nhánh khác.'
        );
      }

      const existNvAcc = await pool
        .request()
        .input('MaNV', sql.Int, maNV)
        .query('SELECT MaTK FROM dbo.TaiKhoan WHERE MaNV = @MaNV');
      if (existNvAcc.recordset.length) {
        throw new AppError(409, 'STAFF_HAS_ACCOUNT', 'Nhân viên này đã có tài khoản đăng nhập.');
      }
    }

    const matKhauHash = await bcrypt.hash(matKhau, SALT_ROUNDS);
    const insertRes = await pool
      .request()
      .input('TenDangNhap', sql.VarChar(50), tenDangNhap)
      .input('MatKhauHash', sql.NVarChar(255), matKhauHash)
      .input('VaiTro', sql.NVarChar(20), vaiTro)
      .input('MaNV', sql.Int, maNV)
      .query(`
        INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
        OUTPUT INSERTED.MaTK, INSERTED.TenDangNhap, INSERTED.VaiTro, INSERTED.MaNV, INSERTED.TrangThai, INSERTED.NgayTao
        VALUES (@TenDangNhap, @MatKhauHash, @VaiTro, @MaNV, NULL, 1)
      `);

    const created = insertRes.recordset[0];
    res.status(201).json({
      message: 'Tạo tài khoản nhân sự thành công.',
      data: {
        ...created,
        TrangThai: Boolean(created.TrangThai),
        NgayTao: formatLocalDateTime(created.NgayTao),
      },
    });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const maTK = parsePositiveInt(req.params.id, 'MaTK');
    const { trangThai } = req.body ?? {};
    if (typeof trangThai !== 'boolean') {
      throw new AppError(400, 'INVALID_PARAM', 'trangThai phải là boolean (true/false).');
    }

    if (maTK === req.user.maTK) {
      throw new AppError(400, 'CANNOT_LOCK_SELF', 'Không thể tự khóa tài khoản đang đăng nhập.');
    }

    const pool = await getPool();
    const targetRes = await pool
      .request()
      .input('MaTK', sql.Int, maTK)
      .query(`
        SELECT tk.MaTK, tk.VaiTro, tk.MaNV, nv.MaCN
        FROM dbo.TaiKhoan tk
        LEFT JOIN dbo.NhanVien nv ON tk.MaNV = nv.MaNV
        WHERE tk.MaTK = @MaTK
      `);

    const target = targetRes.recordset[0];
    if (!target) {
      throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'Không tìm thấy tài khoản.');
    }

    if (req.user.vaiTro === 'QuanLy') {
      if (target.VaiTro !== 'NhanVien' || Number(target.MaCN) !== Number(req.user.maCN)) {
        throw new AppError(
          403,
          'FORBIDDEN_BRANCH',
          'Quản lý chỉ được khóa/mở tài khoản Nhân viên thuộc chi nhánh của mình.'
        );
      }
    }

    await pool
      .request()
      .input('MaTK', sql.Int, maTK)
      .input('TrangThai', sql.Bit, trangThai ? 1 : 0)
      .query('UPDATE dbo.TaiKhoan SET TrangThai = @TrangThai WHERE MaTK = @MaTK');

    res.json({
      message: trangThai ? 'Đã mở khóa tài khoản.' : 'Đã khóa tài khoản thành công.',
      data: { MaTK: maTK, TrangThai: trangThai },
    });
  })
);

export default router;
