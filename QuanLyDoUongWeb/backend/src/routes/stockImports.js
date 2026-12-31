import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import {
  AppError,
  asyncHandler,
  parseNonNegativeNumber,
  parsePositiveInt,
  parsePositiveNumber,
} from '../utils/errors.js';
import { formatLocalDateTime } from '../utils/time.js';
import {
  requireAuth,
  requireRole,
  resolveScopedBranchId,
} from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('Admin', 'QuanLy'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 20));
    const offset = (page - 1) * pageSize;

    const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (scopedBranchId !== null) {
      request.input('MaCN', sql.Int, scopedBranchId);
      conditions.push('pn.MaCN = @MaCN');
    }

    if (req.query.supplierId !== undefined && req.query.supplierId !== '') {
      request.input('MaNCC', sql.Int, parsePositiveInt(req.query.supplierId, 'supplierId'));
      conditions.push('pn.MaNCC = @MaNCC');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    request.input('Offset', sql.Int, offset);
    request.input('PageSize', sql.Int, pageSize);

    const countRes = await request.query(`
      SELECT COUNT(*) AS TotalItems
      FROM dbo.PhieuNhapKho pn
      ${where}
    `);

    const listRes = await request.query(`
      SELECT
        pn.MaPN,
        pn.MaCN,
        cn.TenCN,
        pn.MaNV,
        nv.HoTen AS TenNV,
        pn.MaNCC,
        ncc.TenNCC,
        pn.NgayNhap,
        pn.TongTienNhap,
        pn.GhiChu,
        (SELECT COUNT(*) FROM dbo.ChiTietPhieuNhap ct WHERE ct.MaPN = pn.MaPN) AS SoDongNL
      FROM dbo.PhieuNhapKho pn
      JOIN dbo.ChiNhanh cn ON pn.MaCN = cn.MaCN
      JOIN dbo.NhanVien nv ON pn.MaNV = nv.MaNV
      JOIN dbo.NhaCungCap ncc ON pn.MaNCC = ncc.MaNCC
      ${where}
      ORDER BY pn.MaPN DESC
      OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY
    `);

    const totalItems = Number(countRes.recordset[0]?.TotalItems || 0);
    res.json({
      data: listRes.recordset.map((r) => ({
        ...r,
        TongTienNhap: Number(r.TongTienNhap),
        SoDongNL: Number(r.SoDongNL || 0),
        NgayNhap: formatLocalDateTime(r.NgayNhap),
      })),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
      },
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'MaPN');
    const pool = await getPool();
    const request = pool.request();
    request.input('MaPN', sql.Int, id);

    const headerRes = await request.query(`
      SELECT
        pn.MaPN, pn.MaCN, cn.TenCN, pn.MaNV, nv.HoTen AS TenNV,
        pn.MaNCC, ncc.TenNCC, pn.NgayNhap, pn.TongTienNhap, pn.GhiChu
      FROM dbo.PhieuNhapKho pn
      JOIN dbo.ChiNhanh cn ON pn.MaCN = cn.MaCN
      JOIN dbo.NhanVien nv ON pn.MaNV = nv.MaNV
      JOIN dbo.NhaCungCap ncc ON pn.MaNCC = ncc.MaNCC
      WHERE pn.MaPN = @MaPN
    `);

    if (!headerRes.recordset.length) {
      throw new AppError(404, 'IMPORT_NOT_FOUND', 'Không tìm thấy phiếu nhập kho.');
    }

    const header = headerRes.recordset[0];
    if (req.user.vaiTro === 'QuanLy' && Number(header.MaCN) !== Number(req.user.maCN)) {
      throw new AppError(403, 'FORBIDDEN_BRANCH', 'Không có quyền xem phiếu nhập chi nhánh khác.');
    }

    const itemsRes = await pool
      .request()
      .input('MaPN', sql.Int, id)
      .query(`
        SELECT
          ct.MaCTPN, ct.MaPN, ct.MaNL, nl.TenNL, nl.DonViTinh,
          ct.SoLuongNhap, ct.DonGiaNhap, ct.ThanhTienNhap
        FROM dbo.ChiTietPhieuNhap ct
        JOIN dbo.NguyenLieu nl ON ct.MaNL = nl.MaNL
        WHERE ct.MaPN = @MaPN
        ORDER BY ct.MaCTPN
      `);

    res.json({
      data: {
        ...header,
        TongTienNhap: Number(header.TongTienNhap),
        NgayNhap: formatLocalDateTime(header.NgayNhap),
        items: itemsRes.recordset.map((r) => ({
          ...r,
          SoLuongNhap: Number(r.SoLuongNhap),
          DonGiaNhap: Number(r.DonGiaNhap),
          ThanhTienNhap: Number(r.ThanhTienNhap),
        })),
      },
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const scopedBranchId = resolveScopedBranchId(req.user, body.branchId);
    const branchId = scopedBranchId ?? parsePositiveInt(body.branchId, 'branchId');
    const employeeId = parsePositiveInt(body.employeeId ?? req.user.maNV, 'employeeId');
    const supplierId = parsePositiveInt(body.supplierId, 'supplierId');
    const note = body.note ? String(body.note).trim().slice(0, 255) : null;

    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new AppError(400, 'EMPTY_ITEMS', 'Phiếu nhập phải có ít nhất 1 nguyên liệu.');
    }

    const validatedItems = body.items.map((item, idx) => ({
      ingredientId: parsePositiveInt(
        item?.ingredientId ?? item?.MaNL,
        `items[${idx}].ingredientId`
      ),
      quantity: parsePositiveNumber(item?.quantity ?? item?.SoLuongNhap, `items[${idx}].quantity`),
      unitPrice: parseNonNegativeNumber(
        item?.unitPrice ?? item?.DonGiaNhap,
        `items[${idx}].unitPrice`
      ),
    }));

    const pool = await getPool();
    const branchReq = pool.request().input('MaCN', sql.Int, branchId);
    const empReq = pool.request().input('MaNV', sql.Int, employeeId);
    const supReq = pool.request().input('MaNCC', sql.Int, supplierId);

    const [branchRes, empRes, supRes, nlRes] = await Promise.all([
      branchReq.query('SELECT MaCN, TrangThai FROM dbo.ChiNhanh WHERE MaCN = @MaCN'),
      empReq.query('SELECT MaNV, MaCN, HoTen FROM dbo.NhanVien WHERE MaNV = @MaNV'),
      supReq.query('SELECT MaNCC, TenNCC, TrangThai FROM dbo.NhaCungCap WHERE MaNCC = @MaNCC'),
      pool.request().query('SELECT MaNL, TenNL FROM dbo.NguyenLieu'),
    ]);

    if (!branchRes.recordset.length || !branchRes.recordset[0].TrangThai) {
      throw new AppError(400, 'INVALID_BRANCH', 'Chi nhánh không tồn tại hoặc đã ngừng hoạt động.');
    }
    if (!empRes.recordset.length) {
      throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Nhân viên không tồn tại.');
    }
    if (Number(empRes.recordset[0].MaCN) !== branchId) {
      throw new AppError(
        400,
        'EMPLOYEE_WRONG_BRANCH',
        `Nhân viên "${empRes.recordset[0].HoTen}" không thuộc chi nhánh đã chọn.`
      );
    }
    if (!supRes.recordset.length || !supRes.recordset[0].TrangThai) {
      throw new AppError(400, 'INVALID_SUPPLIER', 'Nhà cung cấp không tồn tại hoặc đã ngừng hợp tác.');
    }

    const validNl = new Set(nlRes.recordset.map((n) => Number(n.MaNL)));
    for (const item of validatedItems) {
      if (!validNl.has(item.ingredientId)) {
        throw new AppError(404, 'INGREDIENT_NOT_FOUND', `Nguyên liệu #${item.ingredientId} không tồn tại.`);
      }
    }

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    let newMaPN;
    try {
      const headerInsert = await new sql.Request(transaction)
        .input('MaCN', sql.Int, branchId)
        .input('MaNV', sql.Int, employeeId)
        .input('MaNCC', sql.Int, supplierId)
        .input('GhiChu', sql.NVarChar(255), note)
        .query(`
          INSERT INTO dbo.PhieuNhapKho (MaCN, MaNV, MaNCC, GhiChu)
          OUTPUT INSERTED.MaPN
          VALUES (@MaCN, @MaNV, @MaNCC, @GhiChu)
        `);
      newMaPN = Number(headerInsert.recordset[0].MaPN);

      for (const item of validatedItems) {
        await new sql.Request(transaction)
          .input('MaPN', sql.Int, newMaPN)
          .input('MaNL', sql.Int, item.ingredientId)
          .input('SoLuongNhap', sql.Decimal(12, 2), item.quantity)
          .input('DonGiaNhap', sql.Decimal(12, 2), item.unitPrice)
          .query(`
            INSERT INTO dbo.ChiTietPhieuNhap (MaPN, MaNL, SoLuongNhap, DonGiaNhap)
            VALUES (@MaPN, @MaNL, @SoLuongNhap, @DonGiaNhap)
          `);
      }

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

    const headerRes = await pool
      .request()
      .input('MaPN', sql.Int, newMaPN)
      .query(`
        SELECT pn.MaPN, pn.MaCN, cn.TenCN, pn.MaNV, nv.HoTen AS TenNV,
               pn.MaNCC, ncc.TenNCC, pn.NgayNhap, pn.TongTienNhap, pn.GhiChu
        FROM dbo.PhieuNhapKho pn
        JOIN dbo.ChiNhanh cn ON pn.MaCN = cn.MaCN
        JOIN dbo.NhanVien nv ON pn.MaNV = nv.MaNV
        JOIN dbo.NhaCungCap ncc ON pn.MaNCC = ncc.MaNCC
        WHERE pn.MaPN = @MaPN
      `);
    const linesRes = await pool
      .request()
      .input('MaPN', sql.Int, newMaPN)
      .query(`
        SELECT ct.MaCTPN, ct.MaNL, nl.TenNL, nl.DonViTinh,
               ct.SoLuongNhap, ct.DonGiaNhap, ct.ThanhTienNhap
        FROM dbo.ChiTietPhieuNhap ct
        JOIN dbo.NguyenLieu nl ON ct.MaNL = nl.MaNL
        WHERE ct.MaPN = @MaPN
        ORDER BY ct.MaCTPN
      `);

    const header = headerRes.recordset[0];
    res.status(201).json({
      message: 'Tạo phiếu nhập thành công! Trigger đã tự động cộng tồn kho và tính tổng tiền nhập.',
      data: {
        ...header,
        TongTienNhap: Number(header.TongTienNhap),
        NgayNhap: formatLocalDateTime(header.NgayNhap),
        items: linesRes.recordset.map((r) => ({
          ...r,
          SoLuongNhap: Number(r.SoLuongNhap),
          DonGiaNhap: Number(r.DonGiaNhap),
          ThanhTienNhap: Number(r.ThanhTienNhap),
        })),
      },
    });
  })
);

export default router;
