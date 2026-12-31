import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import { asyncHandler } from '../utils/errors.js';
import {
  requireAuth,
  requireRole,
  resolveScopedBranchId,
} from '../middleware/auth.js';

const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole('Admin', 'QuanLy', 'NhanVien'),
  asyncHandler(async (req, res) => {
    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (scopedBranchId !== null) {
      request.input('MaCN', sql.Int, scopedBranchId);
      conditions.push('tk.MaCN = @MaCN');
    }

    if (req.query.lowOnly === '1' || req.query.lowOnly === 'true') {
      conditions.push('tk.SoLuongTon <= tk.MucCanhBao');
    }

    if (req.query.search && String(req.query.search).trim()) {
      request.input('Search', sql.NVarChar(100), `%${String(req.query.search).trim()}%`);
      conditions.push('nl.TenNL LIKE @Search');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await request.query(`
      SELECT
        tk.MaCN,
        cn.TenCN,
        tk.MaNL,
        nl.TenNL,
        nl.DonViTinh,
        tk.SoLuongTon,
        tk.MucCanhBao,
        CASE WHEN tk.SoLuongTon <= tk.MucCanhBao THEN 1 ELSE 0 END AS IsLow,
        CASE WHEN tk.SoLuongTon <= 0 OR tk.SoLuongTon <= tk.MucCanhBao * 0.5 THEN 1 ELSE 0 END AS IsCritical
      FROM dbo.TonKhoQuay tk
      JOIN dbo.ChiNhanh cn ON tk.MaCN = cn.MaCN
      JOIN dbo.NguyenLieu nl ON tk.MaNL = nl.MaNL
      ${where}
      ORDER BY tk.MaCN, IsCritical DESC, IsLow DESC, nl.MaNL
    `);

    const data = result.recordset.map((r) => ({
      ...r,
      SoLuongTon: Number(r.SoLuongTon),
      MucCanhBao: Number(r.MucCanhBao),
      isLow: Boolean(r.IsLow),
      isCritical: Boolean(r.IsCritical),
    }));

    const lowCount = data.filter((r) => r.isLow).length;
    const criticalCount = data.filter((r) => r.isCritical).length;

    res.json({
      data,
      summary: { total: data.length, lowCount, criticalCount },
    });
  })
);

export default router;
