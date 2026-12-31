import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import { asyncHandler } from '../utils/errors.js';
import {
  requireAuth,
  requireRole,
  resolveScopedBranchId,
} from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('Admin', 'QuanLy'));

function applyDateBranchFilters(req, request, alias = 'hd') {
  const conditions = [`${alias}.TrangThaiHD = N'Hoàn thành'`];
  const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);

  if (scopedBranchId !== null) {
    request.input('MaCN', sql.Int, scopedBranchId);
    conditions.push(`${alias}.MaCN = @MaCN`);
  }

  if (req.query.fromDate && String(req.query.fromDate).trim()) {
    request.input('FromDate', sql.Date, String(req.query.fromDate).trim());
    conditions.push(`${alias}.ThoiGianLap >= CAST(@FromDate AS DATETIME2(0))`);
  }

  if (req.query.toDate && String(req.query.toDate).trim()) {
    request.input('ToDate', sql.Date, String(req.query.toDate).trim());
    conditions.push(`${alias}.ThoiGianLap < DATEADD(DAY, 1, CAST(@ToDate AS DATETIME2(0)))`);
  }

  return { where: `WHERE ${conditions.join(' AND ')}`, scopedBranchId };
}

router.get(
  '/date-range',
  asyncHandler(async (req, res) => {
    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (scopedBranchId !== null) {
      request.input('MaCN', sql.Int, scopedBranchId);
      where = 'WHERE MaCN = @MaCN';
    }
    const result = await request.query(`
      SELECT
        CONVERT(VARCHAR(10), MIN(ThoiGianLap), 23) AS minDate,
        CONVERT(VARCHAR(10), MAX(ThoiGianLap), 23) AS maxDate,
        COUNT(*) AS totalOrders
      FROM dbo.HoaDon
      ${where}
    `);
    res.json({ data: result.recordset[0] });
  })
);

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const pool = await getPool();
    const reqTotals = pool.request();
    const { where: whereTotals } = applyDateBranchFilters(req, reqTotals, 'hd');

    const reqByBranch = pool.request();
    const { scopedBranchId } = applyDateBranchFilters(req, reqByBranch, 'hd');

    const reqBySlot = pool.request();
    const { where: whereBySlot } = applyDateBranchFilters(req, reqBySlot, 'hd');

    const hasFrom = Boolean(req.query.fromDate && String(req.query.fromDate).trim());
    const hasTo = Boolean(req.query.toDate && String(req.query.toDate).trim());

    const [totalsRes, branchRes, slotRes] = await Promise.all([
      reqTotals.query(`
        SELECT
          COUNT(*) AS SoHoaDon,
          ISNULL(SUM(hd.TongTien), 0) AS TongDoanhThu,
          ISNULL(AVG(hd.TongTien), 0) AS GiaTriTB,
          ISNULL((
            SELECT SUM(ct.SoLuong)
            FROM dbo.ChiTietHoaDon ct
            JOIN dbo.HoaDon hd2 ON ct.MaHD = hd2.MaHD
            ${whereTotals.replace(/\bhd\./g, 'hd2.')}
          ), 0) AS TongSoLy
        FROM dbo.HoaDon hd
        ${whereTotals}
      `),
      reqByBranch.query(`
        SELECT
          cn.MaCN,
          cn.TenCN,
          COUNT(hd.MaHD) AS SoHoaDon,
          ISNULL(SUM(hd.TongTien), 0) AS DoanhThu,
          ISNULL(AVG(hd.TongTien), 0) AS GiaTriTB
        FROM dbo.ChiNhanh cn
        LEFT JOIN dbo.HoaDon hd ON cn.MaCN = hd.MaCN
          AND hd.TrangThaiHD = N'Hoàn thành'
          ${hasFrom ? 'AND hd.ThoiGianLap >= CAST(@FromDate AS DATETIME2(0))' : ''}
          ${hasTo ? 'AND hd.ThoiGianLap < DATEADD(DAY, 1, CAST(@ToDate AS DATETIME2(0)))' : ''}
        ${scopedBranchId !== null ? 'WHERE cn.MaCN = @MaCN' : ''}
        GROUP BY cn.MaCN, cn.TenCN
        ORDER BY cn.MaCN
      `),
      reqBySlot.query(`
        SELECT
          CASE
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 7 AND 8 THEN N'07h–09h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 9 AND 10 THEN N'09h–11h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 11 AND 13 THEN N'11h–14h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 14 AND 16 THEN N'14h–17h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 17 AND 19 THEN N'17h–20h'
            ELSE N'20h–23h'
          END AS KhungGio,
          CASE
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 7 AND 8 THEN 1
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 9 AND 10 THEN 2
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 11 AND 13 THEN 3
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 14 AND 16 THEN 4
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 17 AND 19 THEN 5
            ELSE 6
          END AS ThuTu,
          COUNT(*) AS SoHoaDon,
          SUM(hd.TongTien) AS DoanhThu
        FROM dbo.HoaDon hd
        ${whereBySlot}
        GROUP BY
          CASE
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 7 AND 8 THEN N'07h–09h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 9 AND 10 THEN N'09h–11h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 11 AND 13 THEN N'11h–14h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 14 AND 16 THEN N'14h–17h'
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 17 AND 19 THEN N'17h–20h'
            ELSE N'20h–23h'
          END,
          CASE
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 7 AND 8 THEN 1
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 9 AND 10 THEN 2
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 11 AND 13 THEN 3
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 14 AND 16 THEN 4
            WHEN DATEPART(HOUR, hd.ThoiGianLap) BETWEEN 17 AND 19 THEN 5
            ELSE 6
          END
        ORDER BY ThuTu
      `),
    ]);

    const t = totalsRes.recordset[0];
    res.json({
      totals: {
        SoHoaDon: Number(t.SoHoaDon || 0),
        TongDoanhThu: Number(t.TongDoanhThu || 0),
        GiaTriTB: Math.round(Number(t.GiaTriTB || 0)),
        TongSoLy: Number(t.TongSoLy || 0),
      },
      byBranch: branchRes.recordset.map((r) => ({
        ...r,
        SoHoaDon: Number(r.SoHoaDon || 0),
        DoanhThu: Number(r.DoanhThu || 0),
        GiaTriTB: Math.round(Number(r.GiaTriTB || 0)),
      })),
      byTimeSlot: slotRes.recordset.map((r) => ({
        KhungGio: r.KhungGio,
        SoHoaDon: Number(r.SoHoaDon || 0),
        DoanhThu: Number(r.DoanhThu || 0),
      })),
    });
  })
);

router.get(
  '/pivot-category-branch',
  asyncHandler(async (req, res) => {
    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const bReq = pool.request();
    let bWhere = '';
    if (scopedBranchId !== null) {
      bReq.input('MaCN', sql.Int, scopedBranchId);
      bWhere = 'WHERE MaCN = @MaCN';
    }
    const branchesRes = await bReq.query(`SELECT MaCN, TenCN FROM dbo.ChiNhanh ${bWhere} ORDER BY MaCN`);
    const branches = branchesRes.recordset;

    if (!branches.length) {
      return res.json({ branches: [], rows: [] });
    }

    const idCols = branches.map((b) => `[${Number(b.MaCN)}]`).join(', ');
    const selectCols = branches
      .map((b) => `ISNULL([${Number(b.MaCN)}], 0) AS [CN_${Number(b.MaCN)}]`)
      .join(', ');
    const sumCols = branches.map((b) => `ISNULL([${Number(b.MaCN)}], 0)`).join(' + ');

    const request = pool.request();
    const { where } = applyDateBranchFilters(req, request, 'hd');

    const pivotRes = await request.query(`
      WITH Nguon AS (
        SELECT dm.MaDM, dm.TenDM, hd.MaCN, ct.ThanhTien
        FROM dbo.HoaDon hd
        JOIN dbo.ChiTietHoaDon ct ON hd.MaHD = ct.MaHD
        JOIN dbo.DoUong du ON ct.MaDU = du.MaDU
        JOIN dbo.DanhMuc dm ON du.MaDM = dm.MaDM
        ${where}
      )
      SELECT MaDM, TenDM, ${selectCols}, (${sumCols}) AS TongCong
      FROM Nguon
      PIVOT (SUM(ThanhTien) FOR MaCN IN (${idCols})) AS pvt
      ORDER BY TongCong DESC, MaDM
    `);

    const rows = pivotRes.recordset.map((row) => {
      const byBranch = {};
      for (const b of branches) {
        byBranch[b.MaCN] = Number(row[`CN_${b.MaCN}`] || 0);
      }
      return {
        MaDM: row.MaDM,
        TenDM: row.TenDM,
        byBranch,
        TongCong: Number(row.TongCong || 0),
      };
    });

    res.json({ branches, rows });
  })
);

router.get(
  '/top-drinks',
  asyncHandler(async (req, res) => {
    const limit = Math.min(20, Math.max(1, Number.parseInt(req.query.limit, 10) || 5));
    const pool = await getPool();
    const request = pool.request();
    const { where } = applyDateBranchFilters(req, request, 'hd');
    request.input('TopLimit', sql.Int, limit);

    const result = await request.query(`
      WITH XepHang AS (
        SELECT
          cn.MaCN, cn.TenCN, du.MaDU, du.TenDU, dm.TenDM,
          SUM(ct.SoLuong) AS TongLyBanRa,
          SUM(ct.ThanhTien) AS DoanhThuMon,
          DENSE_RANK() OVER (
            PARTITION BY cn.MaCN
            ORDER BY SUM(ct.SoLuong) DESC, SUM(ct.ThanhTien) DESC
          ) AS ThuHang
        FROM dbo.HoaDon hd
        JOIN dbo.ChiNhanh cn ON hd.MaCN = cn.MaCN
        JOIN dbo.ChiTietHoaDon ct ON hd.MaHD = ct.MaHD
        JOIN dbo.DoUong du ON ct.MaDU = du.MaDU
        JOIN dbo.DanhMuc dm ON du.MaDM = dm.MaDM
        ${where}
        GROUP BY cn.MaCN, cn.TenCN, du.MaDU, du.TenDU, dm.TenDM
      )
      SELECT MaCN, TenCN, ThuHang, MaDU, TenDU, TenDM, TongLyBanRa, DoanhThuMon
      FROM XepHang
      WHERE ThuHang <= @TopLimit
      ORDER BY MaCN, ThuHang, MaDU
    `);

    res.json({
      data: result.recordset.map((r) => ({
        ...r,
        ThuHang: Number(r.ThuHang),
        TongLyBanRa: Number(r.TongLyBanRa),
        DoanhThuMon: Number(r.DoanhThuMon),
      })),
    });
  })
);

router.get(
  '/toppings',
  asyncHandler(async (req, res) => {
    const pool = await getPool();
    const request = pool.request();
    const { where } = applyDateBranchFilters(req, request, 'hd');

    const result = await request.query(`
      SELECT
        JSON_VALUE(tp.value, '$.ten') AS TenTopping,
        COUNT(*) AS SoDongHoaDon,
        SUM(ct.SoLuong) AS SoLuotGoiThem,
        SUM(ct.SoLuong * ISNULL(TRY_CAST(JSON_VALUE(tp.value, '$.gia') AS DECIMAL(10,2)), 0)) AS DoanhThuTopping
      FROM dbo.ChiTietHoaDon ct
      JOIN dbo.HoaDon hd ON ct.MaHD = hd.MaHD
      CROSS APPLY OPENJSON(
        CASE WHEN JSON_QUERY(ct.TuyChonJSON, '$.topping') IS NOT NULL THEN ct.TuyChonJSON END,
        '$.topping'
      ) tp
      ${where}
      GROUP BY JSON_VALUE(tp.value, '$.ten')
      ORDER BY SoLuotGoiThem DESC
    `);

    res.json({
      data: result.recordset.map((r) => ({
        TenTopping: r.TenTopping,
        SoDongHoaDon: Number(r.SoDongHoaDon),
        SoLuotGoiThem: Number(r.SoLuotGoiThem),
        DoanhThuTopping: Number(r.DoanhThuTopping),
      })),
    });
  })
);

router.get(
  '/sizes',
  asyncHandler(async (req, res) => {
    const pool = await getPool();
    const request = pool.request();
    const { where } = applyDateBranchFilters(req, request, 'hd');

    const result = await request.query(`
      SELECT
        COALESCE(JSON_VALUE(ct.TuyChonJSON, '$.size.ten'), N'Không rõ') AS KichCoLy,
        COUNT(*) AS SoDongChiTiet,
        SUM(ct.SoLuong) AS TongSoLy,
        SUM(ct.ThanhTien) AS TongDoanhThu
      FROM dbo.ChiTietHoaDon ct
      JOIN dbo.HoaDon hd ON ct.MaHD = hd.MaHD
      ${where}
      GROUP BY COALESCE(JSON_VALUE(ct.TuyChonJSON, '$.size.ten'), N'Không rõ')
      ORDER BY TongSoLy DESC
    `);

    res.json({
      data: result.recordset.map((r) => ({
        KichCoLy: r.KichCoLy,
        SoDongChiTiet: Number(r.SoDongChiTiet),
        TongSoLy: Number(r.TongSoLy),
        TongDoanhThu: Number(r.TongDoanhThu),
      })),
    });
  })
);

export default router;
