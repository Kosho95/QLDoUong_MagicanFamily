import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
const ALLOWED_TIERS = ['Thường', 'Bạc', 'Vàng', 'Kim Cương'];

router.use(requireAuth, requireRole('Admin', 'QuanLy', 'NhanVien'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 20));
    const offset = (page - 1) * pageSize;

    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (req.query.search && String(req.query.search).trim()) {
      request.input('Search', sql.NVarChar(100), `%${String(req.query.search).trim()}%`);
      conditions.push('(HoTen LIKE @Search OR SoDienThoai LIKE @Search)');
    }

    if (req.query.tier && String(req.query.tier).trim()) {
      const tier = String(req.query.tier).trim();
      if (!ALLOWED_TIERS.includes(tier)) {
        throw new AppError(400, 'INVALID_TIER', 'Hạng thành viên không hợp lệ.');
      }
      request.input('HangThanhVien', sql.NVarChar(20), tier);
      conditions.push('HangThanhVien = @HangThanhVien');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    request.input('Offset', sql.Int, offset);
    request.input('PageSize', sql.Int, pageSize);

    const countRes = await request.query(`
      SELECT COUNT(*) AS TotalItems FROM dbo.KhachHang ${where}
    `);

    const listRes = await request.query(`
      SELECT MaKH, HoTen, SoDienThoai, DiemTichLuy, HangThanhVien
      FROM dbo.KhachHang
      ${where}
      ORDER BY MaKH DESC
      OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY
    `);

    const totalItems = Number(countRes.recordset[0]?.TotalItems || 0);
    res.json({
      data: listRes.recordset.map((r) => ({ ...r, DiemTichLuy: Number(r.DiemTichLuy) })),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
      },
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const hoTen = String(req.body?.hoTen ?? '').trim();
    const soDienThoai = req.body?.soDienThoai ? String(req.body.soDienThoai).trim() : null;

    if (!hoTen || hoTen.length > 100) {
      throw new AppError(400, 'INVALID_NAME', 'Họ tên khách hàng không được để trống (tối đa 100 ký tự).');
    }

    if (soDienThoai && !/^[0-9+\-\s]{8,15}$/.test(soDienThoai)) {
      throw new AppError(400, 'INVALID_PHONE', 'Số điện thoại không hợp lệ (8-15 ký tự số).');
    }

    const pool = await getPool();
    const request = pool.request();
    request.input('HoTen', sql.NVarChar(100), hoTen);
    request.input('SoDienThoai', sql.VarChar(15), soDienThoai);

    const result = await request.query(`
      INSERT INTO dbo.KhachHang (HoTen, SoDienThoai, DiemTichLuy, HangThanhVien)
      OUTPUT INSERTED.MaKH, INSERTED.HoTen, INSERTED.SoDienThoai, INSERTED.DiemTichLuy, INSERTED.HangThanhVien
      VALUES (@HoTen, @SoDienThoai, 0, N'Thường')
    `);

    res.status(201).json({
      message: 'Thêm khách hàng thành viên thành công.',
      data: result.recordset[0],
    });
  })
);

export default router;
