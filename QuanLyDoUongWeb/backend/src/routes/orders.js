import { Router } from 'express';
import { getPool, sql } from '../config/db.js';
import {
  AppError,
  asyncHandler,
  extractSqlErrorInfo,
  parsePositiveInt,
} from '../utils/errors.js';
import { formatLocalDateTime } from '../utils/time.js';
import {
  requireAuth,
  requireRole,
  resolveScopedBranchId,
} from '../middleware/auth.js';

const router = Router();

const ALLOWED_PAYMENT_METHODS = ['Tiền mặt', 'Chuyển khoản', 'Ví điện tử', 'Thẻ'];
const ALLOWED_DELIVERY_TYPES = ['Tại quầy', 'Đến lấy', 'Giao hàng'];

function safeParseJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Tính phí giao hàng chuẩn ở Backend (TUYỆT ĐỐI không tin client):
 * - Tại quầy / Đến lấy: 0đ
 * - Giao hàng: < 100.000đ -> 20.000đ; 100.000đ..199.999đ -> 10.000đ; >= 200.000đ -> 0đ
 */
export function calculateShippingFee(hinhThucNhanHang, drinkSubtotal) {
  if (hinhThucNhanHang !== 'Giao hàng') return 0;
  if (drinkSubtotal >= 200000) return 0;
  if (drinkSubtotal >= 100000) return 10000;
  return 20000;
}

/**
 * Validate giờ hẹn giao/nhận trong khung giờ mở cửa 07:00 – 22:00.
 * Nhận chuỗi dạng "YYYY-MM-DDTHH:mm" hoặc "YYYY-MM-DD HH:mm:ss".
 */
function parseAndValidateScheduledTime(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const str = String(raw).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) {
    throw new AppError(
      400,
      'INVALID_SCHEDULE_TIME',
      'Định dạng thời gian hẹn không hợp lệ (cần YYYY-MM-DDTHH:mm).'
    );
  }

  const [, y, m, d, hh, mm, ss = '00'] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const hour = Number(hh);
  const minute = Number(mm);
  const second = Number(ss);

  const dateObj = new Date(year, month - 1, day, hour, minute, second);
  if (
    Number.isNaN(dateObj.getTime()) ||
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    throw new AppError(400, 'INVALID_SCHEDULE_TIME', 'Ngày giờ hẹn không tồn tại.');
  }

  const totalMinutes = hour * 60 + minute;
  // Khung giờ mở cửa: 07:00 (420) -> 22:00 (1320)
  if (totalMinutes < 7 * 60 || totalMinutes > 22 * 60) {
    throw new AppError(
      400,
      'OUT_OF_OPENING_HOURS',
      'Giờ hẹn giao/nhận phải nằm trong khung giờ mở cửa từ 07:00 đến 22:00.'
    );
  }

  return dateObj;
}

// Tự điền địa chỉ giao gần nhất của khách hàng đang đăng nhập
router.get(
  '/last-delivery-address',
  requireAuth,
  requireRole('KhachHang'),
  asyncHandler(async (req, res) => {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('MaKH', sql.Int, req.user.maKH)
      .query(`
        SELECT TOP 1
          MaHD,
          MaCN,
          DiaChiGiaoHang,
          SDTNguoiNhan,
          GhiChuDonHang,
          ThoiGianLap
        FROM dbo.HoaDon
        WHERE MaKH = @MaKH
          AND HinhThucNhanHang = N'Giao hàng'
          AND DiaChiGiaoHang IS NOT NULL
          AND LEN(LTRIM(RTRIM(DiaChiGiaoHang))) > 0
        ORDER BY MaHD DESC
      `);

    const row = result.recordset[0] || null;
    res.json({
      data: row
        ? {
            ...row,
            ThoiGianLap: formatLocalDateTime(row.ThoiGianLap),
          }
        : null,
    });
  })
);

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 20));
    const offset = (page - 1) * pageSize;

    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (req.user.vaiTro === 'KhachHang') {
      request.input('MaKHScope', sql.Int, req.user.maKH);
      conditions.push('hd.MaKH = @MaKHScope');
    } else {
      const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId);
      if (scopedBranchId !== null) {
        request.input('MaCN', sql.Int, scopedBranchId);
        conditions.push('hd.MaCN = @MaCN');
      }
    }

    if (req.query.deliveryType && String(req.query.deliveryType).trim()) {
      const dt = String(req.query.deliveryType).trim();
      if (!ALLOWED_DELIVERY_TYPES.includes(dt)) {
        throw new AppError(400, 'INVALID_DELIVERY_TYPE', 'Hình thức nhận hàng không hợp lệ.');
      }
      request.input('HinhThuc', sql.NVarChar(20), dt);
      conditions.push('hd.HinhThucNhanHang = @HinhThuc');
    }

    if (req.query.orderId !== undefined && req.query.orderId !== '') {
      request.input('MaHD', sql.Int, parsePositiveInt(req.query.orderId, 'orderId'));
      conditions.push('hd.MaHD = @MaHD');
    }

    if (req.query.phone && String(req.query.phone).trim()) {
      request.input('Phone', sql.VarChar(20), `%${String(req.query.phone).trim()}%`);
      conditions.push('(kh.SoDienThoai LIKE @Phone OR hd.SDTNguoiNhan LIKE @Phone)');
    }

    if (req.query.fromDate && String(req.query.fromDate).trim()) {
      request.input('FromDate', sql.Date, String(req.query.fromDate).trim());
      conditions.push('hd.ThoiGianLap >= CAST(@FromDate AS DATETIME2(0))');
    }

    if (req.query.toDate && String(req.query.toDate).trim()) {
      request.input('ToDate', sql.Date, String(req.query.toDate).trim());
      conditions.push('hd.ThoiGianLap < DATEADD(DAY, 1, CAST(@ToDate AS DATETIME2(0)))');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    request.input('Offset', sql.Int, offset);
    request.input('PageSize', sql.Int, pageSize);

    const countRes = await request.query(`
      SELECT COUNT(*) AS TotalItems
      FROM dbo.HoaDon hd
      LEFT JOIN dbo.KhachHang kh ON hd.MaKH = kh.MaKH
      ${where}
    `);

    const listRes = await request.query(`
      SELECT
        hd.MaHD,
        hd.MaCN,
        cn.TenCN,
        hd.MaNV,
        nv.HoTen AS TenNV,
        hd.MaKH,
        kh.HoTen AS TenKH,
        kh.SoDienThoai AS SdtKH,
        hd.ThoiGianLap,
        hd.TongTien,
        hd.PhuongThucTT,
        hd.TrangThaiHD,
        hd.HinhThucNhanHang,
        hd.DiaChiGiaoHang,
        hd.SDTNguoiNhan,
        hd.PhiGiaoHang,
        hd.GhiChuDonHang,
        hd.ThoiGianHenLay,
        (SELECT SUM(ct.SoLuong) FROM dbo.ChiTietHoaDon ct WHERE ct.MaHD = hd.MaHD) AS TongSoLy,
        (SELECT COUNT(*) FROM dbo.ChiTietHoaDon ct WHERE ct.MaHD = hd.MaHD) AS SoDongMon
      FROM dbo.HoaDon hd
      JOIN dbo.ChiNhanh cn ON hd.MaCN = cn.MaCN
      JOIN dbo.NhanVien nv ON hd.MaNV = nv.MaNV
      LEFT JOIN dbo.KhachHang kh ON hd.MaKH = kh.MaKH
      ${where}
      ORDER BY hd.MaHD DESC
      OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY
    `);

    const totalItems = Number(countRes.recordset[0]?.TotalItems || 0);
    const data = listRes.recordset.map((r) => ({
      ...r,
      TongTien: Number(r.TongTien),
      PhiGiaoHang: Number(r.PhiGiaoHang || 0),
      TongSoLy: Number(r.TongSoLy || 0),
      SoDongMon: Number(r.SoDongMon || 0),
      ThoiGianLap: formatLocalDateTime(r.ThoiGianLap),
      ThoiGianHenLay: formatLocalDateTime(r.ThoiGianHenLay),
    }));

    res.json({
      data,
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
  requireAuth,
  asyncHandler(async (req, res) => {
    const orderId = parsePositiveInt(req.params.id, 'MaHD');
    const pool = await getPool();
    const request = pool.request();
    request.input('MaHD', sql.Int, orderId);

    const headerRes = await request.query(`
      SELECT
        hd.MaHD,
        hd.MaCN,
        cn.TenCN,
        hd.MaNV,
        nv.HoTen AS TenNV,
        nv.ViTri AS ViTriNV,
        hd.MaKH,
        kh.HoTen AS TenKH,
        kh.SoDienThoai AS SdtKH,
        kh.DiemTichLuy AS DiemHienTai,
        kh.HangThanhVien,
        hd.ThoiGianLap,
        hd.TongTien,
        hd.PhuongThucTT,
        hd.TrangThaiHD,
        hd.HinhThucNhanHang,
        hd.DiaChiGiaoHang,
        hd.SDTNguoiNhan,
        hd.PhiGiaoHang,
        hd.GhiChuDonHang,
        hd.ThoiGianHenLay
      FROM dbo.HoaDon hd
      JOIN dbo.ChiNhanh cn ON hd.MaCN = cn.MaCN
      JOIN dbo.NhanVien nv ON hd.MaNV = nv.MaNV
      LEFT JOIN dbo.KhachHang kh ON hd.MaKH = kh.MaKH
      WHERE hd.MaHD = @MaHD
    `);

    if (!headerRes.recordset.length) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy hóa đơn.');
    }

    const header = headerRes.recordset[0];
    if (req.user.vaiTro === 'KhachHang' && Number(header.MaKH) !== Number(req.user.maKH)) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được xem hóa đơn của chính mình.');
    }
    if (
      (req.user.vaiTro === 'NhanVien' || req.user.vaiTro === 'QuanLy') &&
      Number(header.MaCN) !== Number(req.user.maCN)
    ) {
      throw new AppError(403, 'FORBIDDEN_BRANCH', 'Bạn không có quyền xem hóa đơn chi nhánh khác.');
    }

    const itemsRes = await request.query(`
      SELECT
        ct.MaCTHD,
        ct.MaHD,
        ct.MaDU,
        du.TenDU,
        dm.TenDM,
        ct.SoLuong,
        ct.DonGiaCoBan,
        ct.TuyChonJSON,
        ct.TienTuyChon,
        ct.ThanhTien
      FROM dbo.ChiTietHoaDon ct
      JOIN dbo.DoUong du ON ct.MaDU = du.MaDU
      JOIN dbo.DanhMuc dm ON du.MaDM = dm.MaDM
      WHERE ct.MaHD = @MaHD
      ORDER BY ct.MaCTHD
    `);

    res.json({
      data: {
        ...header,
        TongTien: Number(header.TongTien),
        PhiGiaoHang: Number(header.PhiGiaoHang || 0),
        ThoiGianLap: formatLocalDateTime(header.ThoiGianLap),
        ThoiGianHenLay: formatLocalDateTime(header.ThoiGianHenLay),
        items: itemsRes.recordset.map((item) => ({
          ...item,
          DonGiaCoBan: Number(item.DonGiaCoBan),
          TienTuyChon: Number(item.TienTuyChon),
          ThanhTien: Number(item.ThanhTien),
          TuyChonParsed: safeParseJson(item.TuyChonJSON),
        })),
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const pool = await getPool();

    const paymentMethod = String(body.paymentMethod ?? '').trim();
    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
      throw new AppError(
        400,
        'INVALID_PAYMENT_METHOD',
        `Phương thức thanh toán không hợp lệ. Chỉ chấp nhận: ${ALLOWED_PAYMENT_METHODS.join(', ')}.`
      );
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new AppError(400, 'EMPTY_ITEMS', 'Đơn hàng phải có ít nhất 1 món.');
    }

    // Xác định branchId, employeeId, customerId, hinhThucNhanHang theo vai trò JWT (chống giả mạo)
    let branchId;
    let employeeId;
    let customerId;
    let hinhThucNhanHang = String(body.hinhThucNhanHang ?? 'Tại quầy').trim();

    if (!ALLOWED_DELIVERY_TYPES.includes(hinhThucNhanHang)) {
      throw new AppError(
        400,
        'INVALID_DELIVERY_TYPE',
        `Hình thức nhận hàng chỉ gồm: ${ALLOWED_DELIVERY_TYPES.join(', ')}.`
      );
    }

    if (req.user.vaiTro === 'KhachHang') {
      if (hinhThucNhanHang === 'Tại quầy') {
        throw new AppError(
          400,
          'INVALID_DELIVERY_TYPE',
          'Khách hàng đặt trực tuyến vui lòng chọn "Đến lấy" hoặc "Giao hàng".'
        );
      }
      branchId = parsePositiveInt(body.branchId, 'branchId');
      // BẮT BUỘC kiểm tra chi nhánh tồn tại & đang mở trước khi tìm nhân viên tiếp nhận
      const brCheck = await pool
        .request()
        .input('MaCN', sql.Int, branchId)
        .query('SELECT MaCN, TenCN, TrangThai FROM dbo.ChiNhanh WHERE MaCN = @MaCN');
      if (!brCheck.recordset.length) {
        throw new AppError(404, 'BRANCH_NOT_FOUND', 'Chi nhánh không tồn tại.');
      }
      if (!brCheck.recordset[0].TrangThai) {
        throw new AppError(400, 'BRANCH_INACTIVE', 'Chi nhánh này đang tạm ngưng hoạt động.');
      }

      // BẮT BUỘC lấy MaKH từ JWT, tuyệt đối không tin customerId từ body
      customerId = req.user.maKH;

      // Tự gán nhân viên tiếp nhận thuộc đúng chi nhánh đã chọn
      const autoEmpRes = await pool
        .request()
        .input('MaCN', sql.Int, branchId)
        .query(`
          SELECT TOP 1 MaNV
          FROM dbo.NhanVien
          WHERE MaCN = @MaCN
          ORDER BY CASE ViTri WHEN N'Thu ngân' THEN 1 WHEN N'Quản lý' THEN 2 ELSE 3 END, MaNV
        `);
      if (!autoEmpRes.recordset.length) {
        throw new AppError(400, 'NO_BRANCH_STAFF', 'Chi nhánh chưa có nhân viên tiếp nhận đơn.');
      }
      employeeId = Number(autoEmpRes.recordset[0].MaNV);
    } else {
      // NhanVien / QuanLy / Admin
      const scopedBranch = resolveScopedBranchId(req.user, body.branchId);
      branchId = scopedBranch ?? parsePositiveInt(body.branchId, 'branchId');
      employeeId =
        req.user.vaiTro === 'NhanVien'
          ? req.user.maNV
          : parsePositiveInt(body.employeeId ?? req.user.maNV, 'employeeId');
      customerId =
        body.customerId === null || body.customerId === undefined || body.customerId === ''
          ? null
          : parsePositiveInt(body.customerId, 'customerId');
    }

    const diaChiGiaoHang = body.diaChiGiaoHang ? String(body.diaChiGiaoHang).trim().slice(0, 255) : null;
    const sdtNguoiNhan = body.sdtNguoiNhan ? String(body.sdtNguoiNhan).trim().slice(0, 15) : null;
    const ghiChuDonHang = body.ghiChuDonHang ? String(body.ghiChuDonHang).trim().slice(0, 255) : null;
    const thoiGianHenLay = parseAndValidateScheduledTime(body.thoiGianHenLay);

    // Nếu là Giao hàng -> bắt buộc có địa chỉ và SĐT người nhận (khớp CK_HoaDon_ThongTinGiao)
    if (hinhThucNhanHang === 'Giao hàng') {
      if (!diaChiGiaoHang || !sdtNguoiNhan) {
        throw new AppError(
          400,
          'MISSING_DELIVERY_INFO',
          'Đơn Giao hàng bắt buộc nhập đầy đủ Địa chỉ giao hàng và Số điện thoại người nhận (CK_HoaDon_ThongTinGiao).'
        );
      }
      if (!/^[0-9+\-\s]{8,15}$/.test(sdtNguoiNhan)) {
        throw new AppError(400, 'INVALID_PHONE', 'Số điện thoại người nhận không hợp lệ (8–15 chữ số).');
      }
    }

    // Kiểm tra ChiNhanh & NhanVien (chặn nhân viên sai chi nhánh)
    const [branchRes, empRes] = await Promise.all([
      pool
        .request()
        .input('MaCN', sql.Int, branchId)
        .query('SELECT MaCN, TenCN, TrangThai FROM dbo.ChiNhanh WHERE MaCN = @MaCN'),
      pool
        .request()
        .input('MaNV', sql.Int, employeeId)
        .query('SELECT MaNV, MaCN, HoTen, ViTri FROM dbo.NhanVien WHERE MaNV = @MaNV'),
    ]);

    if (!branchRes.recordset.length) {
      throw new AppError(404, 'BRANCH_NOT_FOUND', 'Chi nhánh không tồn tại.');
    }
    if (!branchRes.recordset[0].TrangThai) {
      throw new AppError(400, 'BRANCH_INACTIVE', 'Chi nhánh này đang tạm ngưng hoạt động.');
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

    // Kiểm tra khách hàng (chụp lại điểm & hạng trước khi đặt để báo lên hạng!)
    let pointsBefore = null;
    let tierBefore = null;
    if (customerId !== null) {
      const custRes = await pool
        .request()
        .input('MaKH', sql.Int, customerId)
        .query('SELECT MaKH, HoTen, DiemTichLuy, HangThanhVien FROM dbo.KhachHang WHERE MaKH = @MaKH');
      if (!custRes.recordset.length) {
        throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Không tìm thấy khách hàng thành viên.');
      }
      pointsBefore = Number(custRes.recordset[0].DiemTichLuy);
      tierBefore = custRes.recordset[0].HangThanhVien;
    }

    // Tải bảng giá chuẩn từ DB (TUYỆT ĐỐI không tin giá từ Frontend!)
    const [drinksRes, optionsRes] = await Promise.all([
      pool.request().query('SELECT MaDU, TenDU, GiaCoBan, TrangThaiBan FROM dbo.DoUong'),
      pool.request().query('SELECT LoaiTuyChon, TenTuyChon, GiaCongThem FROM dbo.TuyChonPhaChe'),
    ]);

    const drinkMap = new Map(drinksRes.recordset.map((d) => [Number(d.MaDU), d]));
    const optionMap = new Map(
      optionsRes.recordset.map((o) => [`${o.LoaiTuyChon}::${o.TenTuyChon}`, o])
    );

    let drinkSubtotal = 0;
    const trustedItems = body.items.map((rawItem, idx) => {
      const drinkId = parsePositiveInt(rawItem?.drinkId ?? rawItem?.MaDU, `items[${idx}].drinkId`);
      const quantity = parsePositiveInt(
        rawItem?.quantity ?? rawItem?.SoLuong,
        `items[${idx}].quantity`
      );

      const drink = drinkMap.get(drinkId);
      if (!drink) {
        throw new AppError(404, 'DRINK_NOT_FOUND', `Món #${drinkId} không tồn tại.`);
      }
      if (!drink.TrangThaiBan) {
        throw new AppError(400, 'DRINK_UNAVAILABLE', `Món "${drink.TenDU}" hiện đang tạm ngưng bán.`);
      }

      const rawOpt = rawItem?.options ?? rawItem?.TuyChon ?? {};
      const extractName = (val, fallback) => {
        if (typeof val === 'string' && val.trim()) return val.trim();
        if (val && typeof val === 'object' && typeof val.ten === 'string' && val.ten.trim()) {
          return val.ten.trim();
        }
        return fallback;
      };

      const sizeName = extractName(rawOpt.size, 'M');
      const sugarName = extractName(rawOpt.duong ?? rawOpt.sugar, '100%');
      const iceName = extractName(rawOpt.da ?? rawOpt.ice, 'Bình thường');

      const sizeRow = optionMap.get(`Size::${sizeName}`);
      const sugarRow = optionMap.get(`Đường::${sugarName}`);
      const iceRow = optionMap.get(`Đá::${iceName}`);

      if (!sizeRow) throw new AppError(400, 'INVALID_OPTION', `Size "${sizeName}" không hợp lệ.`);
      if (!sugarRow) throw new AppError(400, 'INVALID_OPTION', `Mức đường "${sugarName}" không hợp lệ.`);
      if (!iceRow) throw new AppError(400, 'INVALID_OPTION', `Mức đá "${iceName}" không hợp lệ.`);

      const rawToppings = Array.isArray(rawOpt.topping ?? rawOpt.toppings)
        ? rawOpt.topping ?? rawOpt.toppings
        : [];

      const seenToppings = new Set();
      const trustedToppings = [];
      let toppingExtra = 0;
      for (const tp of rawToppings) {
        const tpName = typeof tp === 'string' ? tp.trim() : String(tp?.ten ?? '').trim();
        if (!tpName || seenToppings.has(tpName)) continue;
        const tpRow = optionMap.get(`Topping::${tpName}`);
        if (!tpRow) {
          throw new AppError(400, 'INVALID_OPTION', `Topping "${tpName}" không hợp lệ.`);
        }
        seenToppings.add(tpName);
        const tpPrice = Number(tpRow.GiaCongThem);
        toppingExtra += tpPrice;
        trustedToppings.push({ ten: tpRow.TenTuyChon, gia: tpPrice });
      }

      const unitPrice = Number(drink.GiaCoBan) + Number(sizeRow.GiaCongThem) + toppingExtra;
      drinkSubtotal += unitPrice * quantity;

      return {
        MaDU: drinkId,
        SoLuong: quantity,
        TuyChon: {
          size: { ten: sizeRow.TenTuyChon, gia: Number(sizeRow.GiaCongThem) },
          duong: { ten: sugarRow.TenTuyChon, gia: Number(sugarRow.GiaCongThem) },
          da: { ten: iceRow.TenTuyChon, gia: Number(iceRow.GiaCongThem) },
          topping: trustedToppings,
        },
      };
    });

    // Tính phí giao hàng chuẩn phía server (bỏ qua mọi giá trị phiGiaoHang client gửi)
    const serverShippingFee = calculateShippingFee(hinhThucNhanHang, drinkSubtotal);
    const jsonPayload = JSON.stringify(trustedItems);

    // Đơn online bắt đầu từ "Chờ xác nhận"; đơn tại quầy hoàn thành ngay
    const initialStatus = hinhThucNhanHang === 'Tại quầy' ? 'Hoàn thành' : 'Chờ xác nhận';

    let spResult;
    try {
      const spReq = pool.request();
      spReq.input('MaCN', sql.Int, branchId);
      spReq.input('MaNV', sql.Int, employeeId);
      spReq.input('MaKH', sql.Int, customerId);
      spReq.input('PhuongThucTT', sql.NVarChar(30), paymentMethod);
      spReq.input('DanhSachMonJSON', sql.NVarChar(sql.MAX), jsonPayload);
      spReq.input('HinhThucNhanHang', sql.NVarChar(20), hinhThucNhanHang);
      spReq.input('DiaChiGiaoHang', sql.NVarChar(255), hinhThucNhanHang === 'Giao hàng' ? diaChiGiaoHang : null);
      spReq.input('SDTNguoiNhan', sql.VarChar(15), hinhThucNhanHang === 'Giao hàng' ? sdtNguoiNhan : null);
      spReq.input('PhiGiaoHang', sql.Decimal(10, 2), serverShippingFee);
      spReq.input('GhiChuDonHang', sql.NVarChar(255), ghiChuDonHang);
      spReq.input('ThoiGianHenLay', sql.DateTime2(0), thoiGianHenLay);
      spReq.input('TrangThaiBanDau', sql.NVarChar(30), initialStatus);
      spResult = await spReq.execute('dbo.SP_TaoDonBanHang');
    } catch (err) {
      const sqlInfo = extractSqlErrorInfo(err);
      if (sqlInfo.number === 50001 || sqlInfo.number === 50002 || sqlInfo.number === 50003) {
        throw new AppError(409, `SQL_${sqlInfo.number}`, sqlInfo.message, {
          sqlErrorNumber: sqlInfo.number,
          rolledBack: true,
        });
      }
      throw err;
    }

    const createdRow = spResult.recordset?.[0];
    const newOrderId = Number(createdRow?.MaHoaDonMoi);

    // Đọc lại biên lai chính thức từ SQL Server
    const verifyReq = pool.request().input('MaHD', sql.Int, newOrderId);
    const headerRes = await verifyReq.query(`
      SELECT
        hd.MaHD, hd.MaCN, cn.TenCN, hd.MaNV, nv.HoTen AS TenNV,
        hd.MaKH, kh.HoTen AS TenKH, kh.SoDienThoai AS SdtKH,
        kh.DiemTichLuy AS DiemHienTai, kh.HangThanhVien,
        hd.ThoiGianLap, hd.TongTien, hd.PhuongThucTT, hd.TrangThaiHD,
        hd.HinhThucNhanHang, hd.DiaChiGiaoHang, hd.SDTNguoiNhan,
        hd.PhiGiaoHang, hd.GhiChuDonHang, hd.ThoiGianHenLay
      FROM dbo.HoaDon hd
      JOIN dbo.ChiNhanh cn ON hd.MaCN = cn.MaCN
      JOIN dbo.NhanVien nv ON hd.MaNV = nv.MaNV
      LEFT JOIN dbo.KhachHang kh ON hd.MaKH = kh.MaKH
      WHERE hd.MaHD = @MaHD
    `);

    const itemsRes = await pool
      .request()
      .input('MaHD', sql.Int, newOrderId)
      .query(`
        SELECT
          ct.MaCTHD, ct.MaDU, du.TenDU, ct.SoLuong,
          ct.DonGiaCoBan, ct.TuyChonJSON, ct.TienTuyChon, ct.ThanhTien
        FROM dbo.ChiTietHoaDon ct
        JOIN dbo.DoUong du ON ct.MaDU = du.MaDU
        WHERE ct.MaHD = @MaHD
        ORDER BY ct.MaCTHD
      `);

    const header = headerRes.recordset[0];
    const pointsAfter =
      header?.DiemHienTai !== null && header?.DiemHienTai !== undefined
        ? Number(header.DiemHienTai)
        : null;
    const tierAfter = header?.HangThanhVien || null;
    const tierUpgraded = Boolean(tierBefore && tierAfter && tierBefore !== tierAfter);

    res.status(201).json({
      message: createdRow?.ThongBao || 'Bán hàng thành công!',
      orderId: newOrderId,
      data: {
        ...header,
        TongTien: Number(header.TongTien),
        PhiGiaoHang: Number(header.PhiGiaoHang || 0),
        ThoiGianLap: formatLocalDateTime(header.ThoiGianLap),
        ThoiGianHenLay: formatLocalDateTime(header.ThoiGianHenLay),
        pointsBefore,
        pointsEarned:
          pointsBefore !== null && pointsAfter !== null ? pointsAfter - pointsBefore : 0,
        tierBefore,
        tierAfter,
        tierUpgraded,
        items: itemsRes.recordset.map((item) => ({
          ...item,
          DonGiaCoBan: Number(item.DonGiaCoBan),
          TienTuyChon: Number(item.TienTuyChon),
          ThanhTien: Number(item.ThanhTien),
          TuyChonParsed: safeParseJson(item.TuyChonJSON),
        })),
      },
    });
  })
);

// Chuyển trạng thái đơn hàng theo state machine hợp lệ (chỉ UPDATE dbo.HoaDon -> KHÔNG trừ kho lần 2!)
const VALID_TRANSITIONS = {
  'Giao hàng': {
    'Chờ xác nhận': ['Đang pha chế', 'Đã hủy'],
    'Đang pha chế': ['Đang giao', 'Đã hủy'],
    'Đang giao': ['Hoàn thành'],
    'Hoàn thành': [],
    'Đã hủy': [],
  },
  'Đến lấy': {
    'Chờ xác nhận': ['Đang pha chế', 'Đã hủy'],
    'Đang pha chế': ['Hoàn thành', 'Đã hủy'],
    'Hoàn thành': [],
    'Đã hủy': [],
  },
  'Tại quầy': {
    'Chờ xác nhận': ['Đang pha chế', 'Đã hủy'],
    'Đang pha chế': ['Hoàn thành', 'Đã hủy'],
    'Hoàn thành': [],
    'Đã hủy': [],
  },
};

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('Admin', 'QuanLy', 'NhanVien'),
  asyncHandler(async (req, res) => {
    const orderId = parsePositiveInt(req.params.id, 'MaHD');
    const nextStatus = String(req.body?.trangThaiHD ?? '').trim();
    const allowedStatuses = ['Chờ xác nhận', 'Đang pha chế', 'Đang giao', 'Hoàn thành', 'Đã hủy'];
    if (!allowedStatuses.includes(nextStatus)) {
      throw new AppError(400, 'INVALID_STATUS', 'Trạng thái đơn hàng không hợp lệ.');
    }

    const pool = await getPool();
    const ordRes = await pool
      .request()
      .input('MaHD', sql.Int, orderId)
      .query('SELECT MaHD, MaCN, HinhThucNhanHang, TrangThaiHD FROM dbo.HoaDon WHERE MaHD = @MaHD');

    const order = ordRes.recordset[0];
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy hóa đơn.');
    }

    // Scope chi nhánh
    resolveScopedBranchId(req.user, order.MaCN);

    const flow = VALID_TRANSITIONS[order.HinhThucNhanHang] || VALID_TRANSITIONS['Tại quầy'];
    const allowedNext = flow[order.TrangThaiHD] || [];
    if (!allowedNext.includes(nextStatus)) {
      throw new AppError(
        400,
        'INVALID_STATUS_TRANSITION',
        `Không thể chuyển đơn "${order.HinhThucNhanHang}" từ "${order.TrangThaiHD}" sang "${nextStatus}".`
      );
    }

    // Chỉ UPDATE cột TrangThaiHD trên HoaDon — Trigger trừ kho trên ChiTietHoaDon KHÔNG chạy lại!
    await pool
      .request()
      .input('MaHD', sql.Int, orderId)
      .input('TrangThaiHD', sql.NVarChar(30), nextStatus)
      .query('UPDATE dbo.HoaDon SET TrangThaiHD = @TrangThaiHD WHERE MaHD = @MaHD');

    res.json({
      message: `Đã chuyển đơn #${orderId} sang trạng thái "${nextStatus}".`,
      data: {
        MaHD: orderId,
        previousStatus: order.TrangThaiHD,
        TrangThaiHD: nextStatus,
      },
    });
  })
);

export default router;
