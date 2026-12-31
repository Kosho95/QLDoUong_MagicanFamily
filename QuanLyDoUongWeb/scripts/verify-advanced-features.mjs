/**
 * Kiểm thử tự động đầy đủ 5 tính năng nâng cao trên API & SQL Server thật:
 *   1. Admin thêm món (kèm CongThucPhaChe) + thêm topping + chặn trùng UNIQUE (409)
 *   2. Admin thêm chi nhánh (tự khởi tạo TonKhoQuay) + sửa + khóa mềm chặn đặt đơn
 *   3. Tự động nâng HangThanhVien khi DiemTichLuy vượt ngưỡng (TRG_KhachHang_CapNhatHang)
 *   4. State machine đơn online (Chờ xác nhận -> Đang pha chế -> Đang giao -> Hoàn thành),
 *      chặn nhảy cóc và xác nhận KHÔNG trừ tồn kho 2 lần
 *   5. Đổi mật khẩu, Refresh Token rotation (thu hồi token cũ), Quên/Đặt lại mật khẩu
 */
import { execFileSync } from 'node:child_process';

const BASE_URL = process.env.API_URL || 'http://localhost:5000';

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

class Client {
  constructor() {
    this.cookies = new Map();
  }
  getCookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  getCookie(name) {
    return this.cookies.get(name) || '';
  }
  async req(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const cookieStr = this.getCookieHeader();
    if (cookieStr) headers.Cookie = cookieStr;
    const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(';')[0];
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (!val) this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
    }
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }
}

async function main() {
  const ts = Date.now();
  console.log(`=== KIỂM THỬ 5 TÍNH NĂNG NÂNG CAO TẠI ${BASE_URL} ===\n`);

  const admin = new Client();
  const adminLogin = await admin.req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: 'admin', matKhau: 'Admin@123', portal: 'staff' }),
  });
  assert(adminLogin.status === 200, `Admin login lỗi: ${JSON.stringify(adminLogin.body)}`);
  assert(admin.getCookie('qldu_token') && admin.getCookie('qldu_refresh'), 'Phải cấp cả Access & Refresh cookie');
  console.log('[PASS] 0. Admin đăng nhập thành công (nhận cả qldu_token & qldu_refresh HttpOnly cookies)');

  // ---------- 1. Admin thêm món + topping + chặn trùng ----------
  const drinkName = `Trà Test ${ts}`;
  const addDrink = await admin.req('/api/drinks', {
    method: 'POST',
    body: JSON.stringify({
      maDM: 3,
      tenDU: drinkName,
      giaCoBan: 45000,
      trangThaiBan: true,
      recipe: [
        { maNL: 3, dinhLuongChuan: 10, ghiChuPhaChe: 'Trà lài test' },
        { maNL: 11, dinhLuongChuan: 15, ghiChuPhaChe: 'Đường test' },
      ],
    }),
  });
  assert(addDrink.status === 201, `Thêm món thất bại: ${JSON.stringify(addDrink.body)}`);
  const dupDrink = await admin.req('/api/drinks', {
    method: 'POST',
    body: JSON.stringify({ maDM: 3, tenDU: drinkName, giaCoBan: 45000, recipe: [] }),
  });
  assert(dupDrink.status === 409 && dupDrink.body?.error?.code === 'DUPLICATE_DRINK', `Chặn trùng món sai: ${JSON.stringify(dupDrink.body)}`);

  const tpName = `Topping Test ${ts}`;
  const addTp = await admin.req('/api/options', {
    method: 'POST',
    body: JSON.stringify({
      loaiTuyChon: 'Topping',
      tenTuyChon: tpName,
      giaCongThem: 9000,
      dinhLuongTieuHao: 25,
      maNL: 12,
    }),
  });
  assert(addTp.status === 201, `Thêm topping thất bại: ${JSON.stringify(addTp.body)}`);
  const dupTp = await admin.req('/api/options', {
    method: 'POST',
    body: JSON.stringify({ loaiTuyChon: 'Topping', tenTuyChon: tpName, giaCongThem: 9000, dinhLuongTieuHao: 25, maNL: 12 }),
  });
  assert(dupTp.status === 409 && dupTp.body?.error?.code === 'DUPLICATE_OPTION', `Chặn trùng topping sai: ${JSON.stringify(dupTp.body)}`);
  console.log(`[PASS] 1. Thêm món #${addDrink.body.data.MaDU} (2 dòng công thức) + Topping #${addTp.body.data.MaTC} + chặn trùng 409 OK`);

  // ---------- 2. Admin thêm / sửa / khóa chi nhánh ----------
  const brName = `Chi nhánh Test ${ts}`;
  const addBr = await admin.req('/api/branches', {
    method: 'POST',
    body: JSON.stringify({ tenCN: brName, diaChi: '99 Đường Test', soDienThoai: '0911223344' }),
  });
  assert(addBr.status === 201 && addBr.body.data.stockInitialized > 0, `Thêm CN lỗi: ${JSON.stringify(addBr.body)}`);
  const newBrId = addBr.body.data.MaCN;

  const updBr = await admin.req(`/api/branches/${newBrId}`, {
    method: 'PUT',
    body: JSON.stringify({ tenCN: `${brName} (Updated)`, diaChi: '100 Đường Test', soDienThoai: '0911223355' }),
  });
  assert(updBr.status === 200, `Sửa CN lỗi: ${JSON.stringify(updBr.body)}`);

  const lockBr = await admin.req(`/api/branches/${newBrId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ trangThai: false }),
  });
  assert(lockBr.status === 200 && lockBr.body.data.TrangThai === false, `Khóa CN lỗi: ${JSON.stringify(lockBr.body)}`);
  console.log(`[PASS] 2. Thêm CN #${newBrId} (khởi tạo ${addBr.body.data.stockInitialized} dòng TonKhoQuay) + sửa + khóa mềm OK`);

  // ---------- 3. Tự nâng HangThanhVien khi đặt đơn vượt ngưỡng ----------
  const cust = new Client();
  const custUser = `adv_kh_${ts}`;
  const reg = await cust.req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: custUser, matKhau: 'Pass@123', hoTen: 'Khách Test Lên Hạng', soDienThoai: '0987654321' }),
  });
  assert(reg.status === 201, `Đăng ký khách lỗi: ${JSON.stringify(reg.body)}`);
  const maKH = reg.body.user.maKH;

  // Thử đặt ở chi nhánh đã khóa -> phải bị chặn 400 BRANCH_INACTIVE
  const lockedBrOrder = await cust.req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: newBrId,
      paymentMethod: 'Chuyển khoản',
      hinhThucNhanHang: 'Đến lấy',
      items: [{ drinkId: addDrink.body.data.MaDU, quantity: 1, options: { size: 'M', duong: '70%', da: 'Ít đá', topping: [tpName] } }],
    }),
  });
  assert(lockedBrOrder.status === 400 && lockedBrOrder.body?.error?.code === 'BRANCH_INACTIVE', `Phải chặn CN khóa: ${JSON.stringify(lockedBrOrder.body)}`);
  console.log(`[PASS] 2b. Đặt đơn vào CN đã khóa (#${newBrId}) bị chặn 400 BRANCH_INACTIVE`);

  // Bơm 196 điểm cho khách test để khi đặt đơn 54k (+5 điểm) sẽ nhảy từ Thường (196) -> Bạc (201)!
  execFileSync('sqlcmd', [
    '-S', 'KOSHO', '-U', 'sa', '-P', '123456', '-d', 'QuanLyDoUongDB', '-C', '-I', '-Q',
    `UPDATE dbo.KhachHang SET DiemTichLuy = 196, HangThanhVien = N'Thường' WHERE MaKH = ${maKH};`,
  ]);

  // ---------- 4. Đặt đơn online (dùng đúng món & topping mới tạo!) + State Machine + KHÔNG trừ kho 2 lần ----------
  const stockBeforeOrder = new Map(
    (await admin.req('/api/inventory?branchId=1')).body.data.map((r) => [r.MaNL, r.SoLuongTon])
  );

  const onlineOrd = await cust.req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      paymentMethod: 'Chuyển khoản',
      hinhThucNhanHang: 'Giao hàng',
      diaChiGiaoHang: '123 Đường Advanced Test',
      sdtNguoiNhan: '0987654321',
      ghiChuDonHang: 'Tách đá riêng',
      items: [
        {
          drinkId: addDrink.body.data.MaDU,
          quantity: 1,
          options: { size: 'M', duong: '70%', da: 'Ít đá', topping: [tpName] },
        },
      ],
    }),
  });
  assert(onlineOrd.status === 201, `Đặt đơn online lỗi: ${JSON.stringify(onlineOrd.body)}`);
  const orderId = onlineOrd.body.orderId;
  assert(onlineOrd.body.data.TrangThaiHD === 'Chờ xác nhận', `Đơn online phải bắt đầu ở Chờ xác nhận, nhận ${onlineOrd.body.data.TrangThaiHD}`);
  assert(onlineOrd.body.data.tierBefore === 'Thường' && onlineOrd.body.data.tierAfter === 'Bạc' && onlineOrd.body.data.tierUpgraded === true, `Tự nâng hạng sai: ${JSON.stringify({ before: onlineOrd.body.data.tierBefore, after: onlineOrd.body.data.tierAfter, pts: onlineOrd.body.data.DiemHienTai })}`);
  console.log(`[PASS] 3. Tự nâng HangThanhVien: Thường (196đ) → Bạc (${onlineOrd.body.data.DiemHienTai}đ) sau đơn #${orderId}!`);

  const stockAfterCreate = new Map(
    (await admin.req('/api/inventory?branchId=1')).body.data.map((r) => [r.MaNL, r.SoLuongTon])
  );
  assert(stockBeforeOrder.get(3) - stockAfterCreate.get(3) === 10, 'Trà lài phải bị trừ 10g khi tạo đơn');
  assert(stockBeforeOrder.get(12) - stockAfterCreate.get(12) === 25, 'Trân châu đen (topping mới) phải bị trừ 25g');

  // Chặn nhảy cóc: Chờ xác nhận -> Hoàn thành (đơn Giao hàng)
  const badJump = await admin.req(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ trangThaiHD: 'Hoàn thành' }),
  });
  assert(badJump.status === 400 && badJump.body?.error?.code === 'INVALID_STATUS_TRANSITION', `Phải chặn nhảy cóc: ${JSON.stringify(badJump.body)}`);

  for (const st of ['Đang pha chế', 'Đang giao', 'Hoàn thành']) {
    const step = await admin.req(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ trangThaiHD: st }),
    });
    assert(step.status === 200 && step.body.data.TrangThaiHD === st, `Chuyển sang ${st} lỗi: ${JSON.stringify(step.body)}`);
  }

  const stockAfterComplete = new Map(
    (await admin.req('/api/inventory?branchId=1')).body.data.map((r) => [r.MaNL, r.SoLuongTon])
  );
  assert(stockAfterComplete.get(3) === stockAfterCreate.get(3) && stockAfterComplete.get(12) === stockAfterCreate.get(12), 'LỖI: Bị trừ tồn kho 2 lần khi chuyển trạng thái!');
  console.log(`[PASS] 4. State machine đơn #${orderId} (Chờ xác nhận → Đang pha chế → Đang giao → Hoàn thành), chặn nhảy cóc & KHÔNG trừ kho 2 lần`);

  // ---------- 5. Refresh Token rotation, Đổi mật khẩu, Quên & Đặt lại mật khẩu ----------
  const oldRefresh = cust.getCookie('qldu_refresh');
  const refRes = await cust.req('/api/auth/refresh', { method: 'POST' });
  assert(refRes.status === 200, `Refresh lỗi: ${JSON.stringify(refRes.body)}`);
  const newRefresh = cust.getCookie('qldu_refresh');
  assert(newRefresh && newRefresh !== oldRefresh, 'Refresh token phải xoay vòng (rotation)');

  // Thử dùng lại oldRefresh -> phải bị từ chối 401 REFRESH_TOKEN_REVOKED
  const reuseClient = new Client();
  reuseClient.cookies.set('qldu_refresh', oldRefresh);
  const reuseRes = await reuseClient.req('/api/auth/refresh', { method: 'POST' });
  assert(reuseRes.status === 401, `Old refresh token vẫn dùng lại được: ${JSON.stringify(reuseRes.body)}`);

  // Đổi mật khẩu
  const chgRes = await cust.req('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ matKhauCu: 'Pass@123', matKhauMoi: 'NewPass@456' }),
  });
  assert(chgRes.status === 200, `Đổi MK lỗi: ${JSON.stringify(chgRes.body)}`);
  const oldLoginFail = await new Client().req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: custUser, matKhau: 'Pass@123', portal: 'customer' }),
  });
  assert(oldLoginFail.status === 401, 'Mật khẩu cũ không được đăng nhập nữa!');

  // Quên & Đặt lại mật khẩu
  const fpRes = await new Client().req('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: custUser }),
  });
  assert(fpRes.status === 200 && fpRes.body.demoResetCode, `Forgot password không trả mã dev: ${JSON.stringify(fpRes.body)}`);
  const rpRes = await new Client().req('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: custUser, resetCode: fpRes.body.demoResetCode, matKhauMoi: 'ResetPass@789' }),
  });
  assert(rpRes.status === 200, `Reset password lỗi: ${JSON.stringify(rpRes.body)}`);
  const reuseOtp = await new Client().req('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: custUser, resetCode: fpRes.body.demoResetCode, matKhauMoi: 'Other@999' }),
  });
  assert(reuseOtp.status === 400, 'Mã reset đã dùng không được dùng lại!');
  const finalLogin = await new Client().req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: custUser, matKhau: 'ResetPass@789', portal: 'customer' }),
  });
  assert(finalLogin.status === 200, 'Đăng nhập bằng mật khẩu mới sau reset thất bại!');
  console.log('[PASS] 5. Refresh Token rotation + Đổi MK (chặn MK cũ) + Quên/Đặt lại MK (chặn tái sử dụng OTP) đều OK!');

  console.log('\n=== TẤT CẢ 5 TÍNH NĂNG NÂNG CAO ĐỀU PASS 100%! ===');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
