import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import {
  AppError,
  asyncHandler,
  extractSqlErrorInfo,
  parseNonNegativeNumber,
  parsePositiveInt,
  parsePositiveNumber,
} from '../utils/errors.js';
import { utcToVietnamDate } from '../utils/time.js';
import {
  requireAuth,
  requireRole,
  resolveScopedBranchId,
} from '../middleware/auth.js';

const router = Router();
const ALLOWED_OPTION_TYPES = ['Size', 'Đường', 'Đá', 'Topping'];

// ========== CHI NHÁNH ==========
router.get(
  '/branches',
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        cn.MaCN, cn.TenCN, cn.DiaChi, cn.SoDienThoai, cn.TrangThai,
        (SELECT COUNT(*) FROM dbo.NhanVien nv WHERE nv.MaCN = cn.MaCN) AS SoNhanVien,
        (SELECT COUNT(*) FROM dbo.TonKhoQuay tk WHERE tk.MaCN = cn.MaCN) AS SoDongTonKho
      FROM dbo.ChiNhanh cn
      ORDER BY cn.MaCN
    `);
    res.json({
      data: result.recordset.map((r) => ({ ...r, TrangThai: Boolean(r.TrangThai) })),
    });
  })
);

router.post(
  '/branches',
  requireAuth,
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const tenCN = String(req.body?.tenCN ?? '').trim();
    const diaChi = String(req.body?.diaChi ?? '').trim();
    const soDienThoai = String(req.body?.soDienThoai ?? '').trim();

    if (!tenCN || tenCN.length > 100) {
      throw new AppError(400, 'INVALID_NAME', 'Tên chi nhánh không được để trống (tối đa 100 ký tự).');
    }
    if (!diaChi || diaChi.length > 255) {
      throw new AppError(400, 'INVALID_ADDRESS', 'Địa chỉ chi nhánh không được để trống.');
    }
    if (!/^[0-9+\-\s]{8,15}$/.test(soDienThoai)) {
      throw new AppError(400, 'INVALID_PHONE', 'Số điện thoại chi nhánh không hợp lệ (8–15 ký tự số).');
    }

    const pool = await getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();
    let created;
    let stockInitialized = 0;
    try {
      const insertRes = await new sql.Request(tx)
        .input('TenCN', sql.NVarChar(100), tenCN)
        .input('DiaChi', sql.NVarChar(255), diaChi)
        .input('SoDienThoai', sql.VarChar(15), soDienThoai)
        .query(`
          INSERT INTO dbo.ChiNhanh (TenCN, DiaChi, SoDienThoai, TrangThai)
          OUTPUT INSERTED.MaCN, INSERTED.TenCN, INSERTED.DiaChi, INSERTED.SoDienThoai, INSERTED.TrangThai
          VALUES (@TenCN, @DiaChi, @SoDienThoai, 1)
        `);
      created = insertRes.recordset[0];

      // Khởi tạo tồn kho mặc định (0 / cảnh báo 500) cho mọi nguyên liệu hiện có
      const initRes = await new sql.Request(tx)
        .input('MaCN', sql.Int, Number(created.MaCN))
        .query(`
          INSERT INTO dbo.TonKhoQuay (MaCN, MaNL, SoLuongTon, MucCanhBao)
          SELECT @MaCN, nl.MaNL, 0, 500
          FROM dbo.NguyenLieu nl
        `);
      stockInitialized = initRes.rowsAffected?.[0] || 0;

      await tx.commit();
    } catch (err) {
      if (tx._aborted !== true) {
        try {
          await tx.rollback();
        } catch {
          // ignore
        }
      }
      const sqlInfo = extractSqlErrorInfo(err);
      if (sqlInfo.number === 2627 || sqlInfo.number === 2601) {
        throw new AppError(409, 'DUPLICATE_BRANCH', `Chi nhánh "${tenCN}" đã tồn tại.`);
      }
      throw err;
    }

    res.status(201).json({
      message: `Thêm chi nhánh thành công và đã khởi tạo ${stockInitialized} dòng tồn kho mặc định.`,
      data: { ...created, TrangThai: Boolean(created.TrangThai), stockInitialized },
    });
  })
);

router.put(
  '/branches/:id',
  requireAuth,
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const maCN = parsePositiveInt(req.params.id, 'MaCN');
    const tenCN = String(req.body?.tenCN ?? '').trim();
    const diaChi = String(req.body?.diaChi ?? '').trim();
    const soDienThoai = String(req.body?.soDienThoai ?? '').trim();

    if (!tenCN || tenCN.length > 100) {
      throw new AppError(400, 'INVALID_NAME', 'Tên chi nhánh không hợp lệ.');
    }
    if (!diaChi || diaChi.length > 255) {
      throw new AppError(400, 'INVALID_ADDRESS', 'Địa chỉ chi nhánh không hợp lệ.');
    }
    if (!/^[0-9+\-\s]{8,15}$/.test(soDienThoai)) {
      throw new AppError(400, 'INVALID_PHONE', 'Số điện thoại không hợp lệ.');
    }

    const pool = await getPool();
    try {
      const result = await pool
        .request()
        .input('MaCN', sql.Int, maCN)
        .input('TenCN', sql.NVarChar(100), tenCN)
        .input('DiaChi', sql.NVarChar(255), diaChi)
        .input('SoDienThoai', sql.VarChar(15), soDienThoai)
        .query(`
          UPDATE dbo.ChiNhanh
          SET TenCN = @TenCN, DiaChi = @DiaChi, SoDienThoai = @SoDienThoai
          OUTPUT INSERTED.MaCN, INSERTED.TenCN, INSERTED.DiaChi, INSERTED.SoDienThoai, INSERTED.TrangThai
          WHERE MaCN = @MaCN
        `);
      if (!result.recordset.length) {
        throw new AppError(404, 'BRANCH_NOT_FOUND', 'Không tìm thấy chi nhánh.');
      }
      res.json({
        message: 'Cập nhật thông tin chi nhánh thành công.',
        data: { ...result.recordset[0], TrangThai: Boolean(result.recordset[0].TrangThai) },
      });
    } catch (err) {
      const sqlInfo = extractSqlErrorInfo(err);
      if (sqlInfo.number === 2627 || sqlInfo.number === 2601) {
        throw new AppError(409, 'DUPLICATE_BRANCH', `Tên chi nhánh "${tenCN}" đã được sử dụng.`);
      }
      throw err;
    }
  })
);

router.patch(
  '/branches/:id/status',
  requireAuth,
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const maCN = parsePositiveInt(req.params.id, 'MaCN');
    const { trangThai } = req.body ?? {};
    if (typeof trangThai !== 'boolean') {
      throw new AppError(400, 'INVALID_PARAM', 'trangThai phải là boolean (true/false).');
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaCN', sql.Int, maCN)
      .input('TrangThai', sql.Bit, trangThai ? 1 : 0)
      .query(`
        UPDATE dbo.ChiNhanh
        SET TrangThai = @TrangThai
        OUTPUT INSERTED.MaCN, INSERTED.TenCN, INSERTED.TrangThai
        WHERE MaCN = @MaCN
      `);

    if (!result.recordset.length) {
      throw new AppError(404, 'BRANCH_NOT_FOUND', 'Không tìm thấy chi nhánh.');
    }

    res.json({
      message: trangThai
        ? `Đã mở lại chi nhánh "${result.recordset[0].TenCN}".`
        : `Đã tạm khóa chi nhánh "${result.recordset[0].TenCN}". Đơn hàng mới sẽ bị chặn.`,
      data: { ...result.recordset[0], TrangThai: Boolean(result.recordset[0].TrangThai) },
    });
  })
);

// ========== NHÂN VIÊN ==========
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

// ========== DANH MỤC & ĐỒ UỐNG ==========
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
      request.input('MaDM', sql.Int, parsePositiveInt(req.query.categoryId, 'categoryId'));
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
        du.MaDU, du.MaDM, dm.TenDM, du.TenDU, du.GiaCoBan, du.TrangThaiBan, du.ValidFrom, du.ValidTo,
        (SELECT COUNT(*) FROM dbo.CongThucPhaChe ct WHERE ct.MaDU = du.MaDU) AS SoNguyenLieu,
        (SELECT COUNT(*) FROM dbo.DoUong_History h WHERE h.MaDU = du.MaDU) AS SoLanDoiGia
      FROM dbo.DoUong du
      JOIN dbo.DanhMuc dm ON du.MaDM = dm.MaDM
      ${where}
      ORDER BY du.MaDM, du.MaDU
    `);

    res.json({
      data: result.recordset.map((row) => ({
        ...row,
        GiaCoBan: Number(row.GiaCoBan),
        TrangThaiBan: Boolean(row.TrangThaiBan),
        ValidFromInfo: utcToVietnamDate(row.ValidFrom),
        ValidToInfo: utcToVietnamDate(row.ValidTo),
      })),
    });
  })
);

router.post(
  '/drinks',
  requireAuth,
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const maDM = parsePositiveInt(body.maDM, 'maDM');
    const tenDU = String(body.tenDU ?? '').trim();
    const giaCoBan = parseNonNegativeNumber(body.giaCoBan, 'giaCoBan');
    const trangThaiBan = body.trangThaiBan === undefined ? true : Boolean(body.trangThaiBan);
    const recipeInput = Array.isArray(body.recipe) ? body.recipe : [];

    if (!tenDU || tenDU.length > 120) {
      throw new AppError(400, 'INVALID_NAME', 'Tên đồ uống không được để trống (tối đa 120 ký tự).');
    }
    if (giaCoBan > 99999999) {
      throw new AppError(400, 'INVALID_PRICE', 'Giá cơ bản vượt quá giới hạn cho phép.');
    }

    const validatedRecipe = [];
    const seenNL = new Set();
    for (let i = 0; i < recipeInput.length; i++) {
      const maNL = parsePositiveInt(recipeInput[i]?.maNL, `recipe[${i}].maNL`);
      const dinhLuongChuan = parsePositiveNumber(
        recipeInput[i]?.dinhLuongChuan,
        `recipe[${i}].dinhLuongChuan`
      );
      const ghiChuPhaChe = recipeInput[i]?.ghiChuPhaChe
        ? String(recipeInput[i].ghiChuPhaChe).trim().slice(0, 200)
        : null;
      if (seenNL.has(maNL)) {
        throw new AppError(400, 'DUPLICATE_RECIPE_INGREDIENT', `Nguyên liệu #${maNL} bị lặp trong công thức.`);
      }
      seenNL.add(maNL);
      validatedRecipe.push({ maNL, dinhLuongChuan, ghiChuPhaChe });
    }

    const pool = await getPool();
    const [dmCheck, nlListRes] = await Promise.all([
      pool.request().input('MaDM', sql.Int, maDM).query('SELECT MaDM FROM dbo.DanhMuc WHERE MaDM = @MaDM'),
      pool.request().query('SELECT MaNL FROM dbo.NguyenLieu'),
    ]);

    if (!dmCheck.recordset.length) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Danh mục đồ uống không tồn tại.');
    }
    const validNL = new Set(nlListRes.recordset.map((r) => Number(r.MaNL)));
    for (const r of validatedRecipe) {
      if (!validNL.has(r.maNL)) {
        throw new AppError(404, 'INGREDIENT_NOT_FOUND', `Nguyên liệu #${r.maNL} không tồn tại.`);
      }
    }

    const tx = new sql.Transaction(pool);
    await tx.begin();
    let created;
    try {
      const insertRes = await new sql.Request(tx)
        .input('MaDM', sql.Int, maDM)
        .input('TenDU', sql.NVarChar(120), tenDU)
        .input('GiaCoBan', sql.Decimal(10, 2), giaCoBan)
        .input('TrangThaiBan', sql.Bit, trangThaiBan ? 1 : 0)
        .query(`
          INSERT INTO dbo.DoUong (MaDM, TenDU, GiaCoBan, TrangThaiBan)
          OUTPUT INSERTED.MaDU, INSERTED.MaDM, INSERTED.TenDU, INSERTED.GiaCoBan, INSERTED.TrangThaiBan, INSERTED.ValidFrom, INSERTED.ValidTo
          VALUES (@MaDM, @TenDU, @GiaCoBan, @TrangThaiBan)
        `);
      created = insertRes.recordset[0];

      for (const r of validatedRecipe) {
        await new sql.Request(tx)
          .input('MaDU', sql.Int, Number(created.MaDU))
          .input('MaNL', sql.Int, r.maNL)
          .input('DinhLuongChuan', sql.Decimal(10, 2), r.dinhLuongChuan)
          .input('GhiChuPhaChe', sql.NVarChar(200), r.ghiChuPhaChe)
          .query(`
            INSERT INTO dbo.CongThucPhaChe (MaDU, MaNL, DinhLuongChuan, GhiChuPhaChe)
            VALUES (@MaDU, @MaNL, @DinhLuongChuan, @GhiChuPhaChe)
          `);
      }

      await tx.commit();
    } catch (err) {
      if (tx._aborted !== true) {
        try {
          await tx.rollback();
        } catch {
          // ignore
        }
      }
      const sqlInfo = extractSqlErrorInfo(err);
      if (sqlInfo.number === 2627 || sqlInfo.number === 2601) {
        throw new AppError(409, 'DUPLICATE_DRINK', `Tên đồ uống "${tenDU}" đã tồn tại.`);
      }
      throw err;
    }

    res.status(201).json({
      message: `Thêm món "${tenDU}" thành công (${validatedRecipe.length} dòng công thức)!`,
      data: {
        ...created,
        GiaCoBan: Number(created.GiaCoBan),
        TrangThaiBan: Boolean(created.TrangThaiBan),
        ValidFromInfo: utcToVietnamDate(created.ValidFrom),
        ValidToInfo: utcToVietnamDate(created.ValidTo),
      },
    });
  })
);

router.get(
  '/drinks/:id/recipe',
  asyncHandler(async (req, res) => {
    const drinkId = parsePositiveInt(req.params.id, 'MaDU');
    const pool = await getPool();
    const request = pool.request().input('MaDU', sql.Int, drinkId);

    const drinkCheck = await request.query(`
      SELECT MaDU, TenDU, GiaCoBan, TrangThaiBan FROM dbo.DoUong WHERE MaDU = @MaDU
    `);
    if (!drinkCheck.recordset.length) {
      throw new AppError(404, 'DRINK_NOT_FOUND', 'Không tìm thấy đồ uống.');
    }

    const recipeRes = await pool
      .request()
      .input('MaDU', sql.Int, drinkId)
      .query(`
        SELECT ct.MaDU, ct.MaNL, nl.TenNL, nl.DonViTinh, ct.DinhLuongChuan, ct.GhiChuPhaChe
        FROM dbo.CongThucPhaChe ct
        JOIN dbo.NguyenLieu nl ON ct.MaNL = nl.MaNL
        WHERE ct.MaDU = @MaDU
        ORDER BY ct.MaNL
      `);

    res.json({ drink: drinkCheck.recordset[0], data: recipeRes.recordset });
  })
);

router.get(
  '/drinks/:id/history',
  requireAuth,
  requireRole('Admin', 'QuanLy'),
  asyncHandler(async (req, res) => {
    const drinkId = parsePositiveInt(req.params.id, 'MaDU');
    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaDU', sql.Int, drinkId)
      .query(`
        SELECT
          MaDU, MaDM, TenDU, GiaCoBan, TrangThaiBan, ValidFrom, ValidTo,
          CASE WHEN ValidTo >= CONVERT(DATETIME2, '9999-12-31 00:00:00') THEN 1 ELSE 0 END AS IsCurrent
        FROM dbo.DoUong FOR SYSTEM_TIME ALL
        WHERE MaDU = @MaDU
        ORDER BY ValidFrom DESC
      `);

    if (!result.recordset.length) {
      throw new AppError(404, 'DRINK_NOT_FOUND', 'Không tìm thấy lịch sử cho đồ uống này.');
    }

    const snapshotRes = await pool
      .request()
      .input('MaDU', sql.Int, drinkId)
      .query(`
        SELECT DonGiaCoBan, COUNT(*) AS SoDongHoaDon, SUM(SoLuong) AS TongLy
        FROM dbo.ChiTietHoaDon WHERE MaDU = @MaDU
        GROUP BY DonGiaCoBan ORDER BY DonGiaCoBan DESC
      `);

    res.json({
      drinkId,
      data: result.recordset.map((row) => ({
        MaDU: row.MaDU,
        TenDU: row.TenDU,
        GiaCoBan: Number(row.GiaCoBan),
        TrangThaiBan: Boolean(row.TrangThaiBan),
        isCurrent: Boolean(row.IsCurrent),
        validFrom: utcToVietnamDate(row.ValidFrom),
        validTo: utcToVietnamDate(row.ValidTo),
      })),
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
    const request = pool.request().input('MaDU', sql.Int, drinkId);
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

// ========== TÙY CHỌN & TOPPING ==========
router.get(
  '/options',
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        tc.MaTC, tc.MaNL, nl.TenNL, nl.DonViTinh,
        tc.LoaiTuyChon, tc.TenTuyChon, tc.GiaCongThem, tc.DinhLuongTieuHao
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
        tc.GiaCongThem, tc.MaTC
    `);

    const grouped = { Size: [], 'Đường': [], 'Đá': [], Topping: [] };
    for (const row of result.recordset) {
      if (!grouped[row.LoaiTuyChon]) grouped[row.LoaiTuyChon] = [];
      grouped[row.LoaiTuyChon].push(row);
    }

    res.json({ data: result.recordset, grouped });
  })
);

router.post(
  '/options',
  requireAuth,
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const loaiTuyChon = String(body.loaiTuyChon ?? '').trim();
    const tenTuyChon = String(body.tenTuyChon ?? '').trim();
    const giaCongThem = parseNonNegativeNumber(body.giaCongThem ?? 0, 'giaCongThem');
    const dinhLuongTieuHao = parseNonNegativeNumber(body.dinhLuongTieuHao ?? 0, 'dinhLuongTieuHao');
    const maNL =
      body.maNL !== undefined && body.maNL !== null && body.maNL !== ''
        ? parsePositiveInt(body.maNL, 'maNL')
        : null;

    if (!ALLOWED_OPTION_TYPES.includes(loaiTuyChon)) {
      throw new AppError(
        400,
        'INVALID_OPTION_TYPE',
        `Loại tùy chọn phải thuộc: ${ALLOWED_OPTION_TYPES.join(', ')}.`
      );
    }
    if (!tenTuyChon || tenTuyChon.length > 80) {
      throw new AppError(400, 'INVALID_NAME', 'Tên tùy chọn không được để trống (tối đa 80 ký tự).');
    }

    const pool = await getPool();
    if (loaiTuyChon === 'Topping') {
      if (!maNL) {
        throw new AppError(400, 'MISSING_MANL', 'Topping bắt buộc chọn nguyên liệu kho (MaNL) để Trigger trừ kho.');
      }
      const nlCheck = await pool
        .request()
        .input('MaNL', sql.Int, maNL)
        .query('SELECT MaNL FROM dbo.NguyenLieu WHERE MaNL = @MaNL');
      if (!nlCheck.recordset.length) {
        throw new AppError(404, 'INGREDIENT_NOT_FOUND', `Nguyên liệu #${maNL} không tồn tại.`);
      }
    }

    try {
      const insertRes = await pool
        .request()
        .input('MaNL', sql.Int, loaiTuyChon === 'Topping' ? maNL : null)
        .input('LoaiTuyChon', sql.NVarChar(30), loaiTuyChon)
        .input('TenTuyChon', sql.NVarChar(80), tenTuyChon)
        .input('GiaCongThem', sql.Decimal(10, 2), giaCongThem)
        .input('DinhLuongTieuHao', sql.Decimal(10, 2), loaiTuyChon === 'Topping' ? dinhLuongTieuHao : 0)
        .query(`
          INSERT INTO dbo.TuyChonPhaChe (MaNL, LoaiTuyChon, TenTuyChon, GiaCongThem, DinhLuongTieuHao)
          OUTPUT INSERTED.MaTC, INSERTED.MaNL, INSERTED.LoaiTuyChon, INSERTED.TenTuyChon, INSERTED.GiaCongThem, INSERTED.DinhLuongTieuHao
          VALUES (@MaNL, @LoaiTuyChon, @TenTuyChon, @GiaCongThem, @DinhLuongTieuHao)
        `);
      res.status(201).json({
        message: `Đã thêm ${loaiTuyChon} "${tenTuyChon}" thành công!`,
        data: insertRes.recordset[0],
      });
    } catch (err) {
      const sqlInfo = extractSqlErrorInfo(err);
      if (sqlInfo.number === 2627 || sqlInfo.number === 2601) {
        throw new AppError(409, 'DUPLICATE_OPTION', `${loaiTuyChon} "${tenTuyChon}" đã tồn tại.`);
      }
      throw err;
    }
  })
);

router.get(
  '/ingredients',
  requireAuth,
  requireRole('Admin', 'QuanLy', 'NhanVien'),
  asyncHandler(async (_req, res) => {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT MaNL, TenNL, DonViTinh FROM dbo.NguyenLieu ORDER BY MaNL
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
      SELECT MaNCC, TenNCC, DiaChi, SoDienThoai, Email, TrangThai FROM dbo.NhaCungCap ORDER BY MaNCC
    `);
    res.json({ data: result.recordset });
  })
);

export default router;
