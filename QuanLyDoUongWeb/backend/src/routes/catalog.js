import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import {
  AppError,
  asyncHandler,
  parseNonNegativeNumber,
  parsePositiveInt,
} from '../utils/errors.js';
import { utcToVietnamDate } from '../utils/time.js';
import {
  requireAuth,
  requireRole,
  resolveScopedBranchId,
} from '../middleware/auth.js';

const router = Router();

// Public catalog endpoints (khách hàng & khách xem thực đơn)
router.get(
  '/branches',
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT MaCN, TenCN, DiaChi, SoDienThoai, TrangThai
      FROM dbo.ChiNhanh
      ORDER BY MaCN
    `);
    res.json({ data: result.recordset });
  })
);

// Danh sách nhân viên: chỉ nội bộ; QuanLy & NhanVien bị khóa đúng chi nhánh mình
router.get(
  '/employees',
  requireAuth,
  requireRole('Admin', 'QuanLy', 'NhanVien'),
  asyncHandler(async (req, res) => {
    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const request = pool.request();
    let where = '';

    if (scopedBranchId !== null) {
      request.input('MaCN', sql.Int, scopedBranchId);
      where = 'WHERE nv.MaCN = @MaCN';
    }

    const result = await request.query(`
      SELECT
        nv.MaNV, nv.MaCN, cn.TenCN, nv.HoTen, nv.ViTri, nv.CaLamViec, nv.LuongCoBan,
        tk.MaTK, tk.TenDangNhap, tk.VaiTro AS VaiTroTK, tk.TrangThai AS TrangThaiTK
      FROM dbo.NhanVien nv
      JOIN dbo.ChiNhanh cn ON nv.MaCN = cn.MaCN
      LEFT JOIN dbo.TaiKhoan tk ON tk.MaNV = nv.MaNV
      ${where}
      ORDER BY nv.MaCN, nv.MaNV
    `);
    res.json({
      data: result.recordset.map((r) => ({
        ...r,
        LuongCoBan: Number(r.LuongCoBan),
        TrangThaiTK: r.TrangThaiTK === null ? null : Boolean(r.TrangThaiTK),
      })),
    });
  })
);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT dm.MaDM, dm.TenDM, dm.MoTa,
        COUNT(du.MaDU) AS SoMon,
        SUM(CASE WHEN du.TrangThaiBan = 1 THEN 1 ELSE 0 END) AS SoMonDangBan
      FROM dbo.DanhMuc dm
      LEFT JOIN dbo.DoUong du ON dm.MaDM = du.MaDM
      GROUP BY dm.MaDM, dm.TenDM, dm.MoTa
      ORDER BY dm.MaDM
    `);
    res.json({ data: result.recordset });
  })
);

router.get(
  '/drinks',
  asyncHandler(async (req, res) => {
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (req.query.categoryId !== undefined && req.query.categoryId !== '') {
      const categoryId = parsePositiveInt(req.query.categoryId, 'categoryId');
      request.input('MaDM', sql.Int, categoryId);
      conditions.push('du.MaDM = @MaDM');
    }

    if (req.query.activeOnly === '1' || req.query.activeOnly === 'true') {
      conditions.push('du.TrangThaiBan = 1');
    }

    if (req.query.search && String(req.query.search).trim()) {
      request.input('Search', sql.NVarChar(120), `%${String(req.query.search).trim()}%`);
      conditions.push('du.TenDU LIKE @Search');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await request.query(`
      SELECT
        du.MaDU,
        du.MaDM,
        dm.TenDM,
        du.TenDU,
        du.GiaCoBan,
        du.TrangThaiBan,
        du.ValidFrom,
        du.ValidTo,
        (SELECT COUNT(*) FROM dbo.CongThucPhaChe ct WHERE ct.MaDU = du.MaDU) AS SoNguyenLieu,
        (SELECT COUNT(*) FROM dbo.DoUong_History h WHERE h.MaDU = du.MaDU) AS SoLanDoiGia
      FROM dbo.DoUong du
      JOIN dbo.DanhMuc dm ON du.MaDM = dm.MaDM
      ${where}
      ORDER BY du.MaDM, du.MaDU
    `);

    const data = result.recordset.map((row) => ({
      ...row,
      GiaCoBan: Number(row.GiaCoBan),
      TrangThaiBan: Boolean(row.TrangThaiBan),
      ValidFromInfo: utcToVietnamDate(row.ValidFrom),
      ValidToInfo: utcToVietnamDate(row.ValidTo),
    }));

    res.json({ data });
  })
);

router.get(
  '/drinks/:id/recipe',
  asyncHandler(async (req, res) => {
    const drinkId = parsePositiveInt(req.params.id, 'MaDU');
    const pool = await getPool();
    const request = pool.request();
    request.input('MaDU', sql.Int, drinkId);

    const drinkCheck = await request.query(`
      SELECT MaDU, TenDU, GiaCoBan, TrangThaiBan
      FROM dbo.DoUong WHERE MaDU = @MaDU
    `);
    if (!drinkCheck.recordset.length) {
      throw new AppError(404, 'DRINK_NOT_FOUND', 'Không tìm thấy đồ uống.');
    }

    const recipeRes = await request.query(`
      SELECT
        ct.MaDU,
        ct.MaNL,
        nl.TenNL,
        nl.DonViTinh,
        ct.DinhLuongChuan,
        ct.GhiChuPhaChe
      FROM dbo.CongThucPhaChe ct
      JOIN dbo.NguyenLieu nl ON ct.MaNL = nl.MaNL
      WHERE ct.MaDU = @MaDU
      ORDER BY ct.MaNL
    `);

    res.json({
      drink: drinkCheck.recordset[0],
      data: recipeRes.recordset,
    });
  })
);

// Lịch sử giá Temporal: Admin & QuanLy xem; chỉ Admin được sửa giá/trạng thái toàn chuỗi
router.get(
  '/drinks/:id/history',
  requireAuth,
  requireRole('Admin', 'QuanLy'),
  asyncHandler(async (req, res) => {
    const drinkId = parsePositiveInt(req.params.id, 'MaDU');
    const pool = await getPool();
    const request = pool.request();
    request.input('MaDU', sql.Int, drinkId);

    const result = await request.query(`
      SELECT
        MaDU,
        MaDM,
        TenDU,
        GiaCoBan,
        TrangThaiBan,
        ValidFrom,
        ValidTo,
        CASE
          WHEN ValidTo >= CONVERT(DATETIME2, '9999-12-31 00:00:00') THEN 1
          ELSE 0
        END AS IsCurrent
      FROM dbo.DoUong FOR SYSTEM_TIME ALL
      WHERE MaDU = @MaDU
      ORDER BY ValidFrom DESC
    `);

    if (!result.recordset.length) {
      throw new AppError(404, 'DRINK_NOT_FOUND', 'Không tìm thấy lịch sử cho đồ uống này.');
    }

    const snapshotRes = await request.query(`
      SELECT
        DonGiaCoBan,
        COUNT(*) AS SoDongHoaDon,
        SUM(SoLuong) AS TongLy
      FROM dbo.ChiTietHoaDon
      WHERE MaDU = @MaDU
      GROUP BY DonGiaCoBan
      ORDER BY DonGiaCoBan DESC
    `);

    const timeline = result.recordset.map((row) => ({
      MaDU: row.MaDU,
      TenDU: row.TenDU,
      GiaCoBan: Number(row.GiaCoBan),
      TrangThaiBan: Boolean(row.TrangThaiBan),
      isCurrent: Boolean(row.IsCurrent),
      validFrom: utcToVietnamDate(row.ValidFrom),
      validTo: utcToVietnamDate(row.ValidTo),
    }));

    res.json({
      drinkId,
      data: timeline,
      invoicePriceSnapshots: snapshotRes.recordset.map((r) => ({
        DonGiaCoBan: Number(r.DonGiaCoBan),
        SoDongHoaDon: Number(r.SoDongHoaDon),
        TongLy: Number(r.TongLy),
      })),
    });
  })
);

router.patch(
  '/drinks/:id',
  requireAuth,
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const drinkId = parsePositiveInt(req.params.id, 'MaDU');
    const { giaCoBan, trangThaiBan } = req.body ?? {};

    if (giaCoBan === undefined && trangThaiBan === undefined) {
      throw new AppError(400, 'EMPTY_UPDATE', 'Cần cung cấp giaCoBan hoặc trangThaiBan để cập nhật.');
    }

    const pool = await getPool();
    const request = pool.request();
    request.input('MaDU', sql.Int, drinkId);

    const sets = [];
    if (giaCoBan !== undefined) {
      const price = parseNonNegativeNumber(giaCoBan, 'giaCoBan');
      if (price > 99999999) {
        throw new AppError(400, 'INVALID_PRICE', 'Giá cơ bản vượt quá giới hạn cho phép.');
      }
      request.input('GiaCoBan', sql.Decimal(10, 2), price);
      sets.push('GiaCoBan = @GiaCoBan');
    }

    if (trangThaiBan !== undefined) {
      if (typeof trangThaiBan !== 'boolean') {
        throw new AppError(400, 'INVALID_PARAM', 'trangThaiBan phải là boolean.');
      }
      request.input('TrangThaiBan', sql.Bit, trangThaiBan ? 1 : 0);
      sets.push('TrangThaiBan = @TrangThaiBan');
    }

    const result = await request.query(`
      UPDATE dbo.DoUong
      SET ${sets.join(', ')}
      OUTPUT INSERTED.MaDU, INSERTED.MaDM, INSERTED.TenDU, INSERTED.GiaCoBan, INSERTED.TrangThaiBan, INSERTED.ValidFrom, INSERTED.ValidTo
      WHERE MaDU = @MaDU
    `);

    if (!result.recordset.length) {
      throw new AppError(404, 'DRINK_NOT_FOUND', 'Không tìm thấy đồ uống.');
    }

    const updated = result.recordset[0];
    res.json({
      message: 'Cập nhật đồ uống thành công. SQL Server Temporal đã tự động lưu phiên bản cũ vào DoUong_History.',
      data: {
        ...updated,
        ValidFromInfo: utcToVietnamDate(updated.ValidFrom),
        ValidToInfo: utcToVietnamDate(updated.ValidTo),
      },
    });
  })
);

router.get(
  '/options',
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        tc.MaTC,
        tc.MaNL,
        nl.TenNL,
        nl.DonViTinh,
        tc.LoaiTuyChon,
        tc.TenTuyChon,
        tc.GiaCongThem,
        tc.DinhLuongTieuHao
      FROM dbo.TuyChonPhaChe tc
      LEFT JOIN dbo.NguyenLieu nl ON tc.MaNL = nl.MaNL
      ORDER BY
        CASE tc.LoaiTuyChon
          WHEN N'Size' THEN 1
          WHEN N'Đường' THEN 2
          WHEN N'Đá' THEN 3
          WHEN N'Topping' THEN 4
          ELSE 5
        END,
        tc.GiaCongThem,
        tc.MaTC
    `);

    const grouped = {
      Size: [],
      'Đường': [],
      'Đá': [],
      Topping: [],
    };
    for (const row of result.recordset) {
      if (!grouped[row.LoaiTuyChon]) grouped[row.LoaiTuyChon] = [];
      grouped[row.LoaiTuyChon].push(row);
    }

    res.json({ data: result.recordset, grouped });
  })
);

router.get(
  '/ingredients',
  requireAuth,
  requireRole('Admin', 'QuanLy', 'NhanVien'),
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT MaNL, TenNL, DonViTinh
      FROM dbo.NguyenLieu
      ORDER BY MaNL
    `);
    res.json({ data: result.recordset });
  })
);

router.get(
  '/suppliers',
  requireAuth,
  requireRole('Admin', 'QuanLy'),
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT MaNCC, TenNCC, DiaChi, SoDienThoai, Email, TrangThai
      FROM dbo.NhaCungCap
      ORDER BY MaNCC
    `);
    res.json({ data: result.recordset });
  })
);

export default router;
