/**
 * Script kiểm thử tự động RBAC, Auth (HttpOnly Cookie JWT) và Đa hình thức nhận hàng
 * Chạy sau khi đã chạy:
 *   1. migrations/02_auth_and_delivery.sql
 *   2. migrations/03_seed_accounts.sql
 *   3. Backend tại http://localhost:5000
 *
 * Lệnh chạy:
 *   node scripts/verify-auth-delivery.mjs
 */

const BASE_URL = process.env.API_URL || 'http://localhost:5000';

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

class SessionClient {
  constructor(label) {
    this.label = label;
    this.cookie = '';
  }

  async req(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (this.cookie) headers.Cookie = this.cookie;

    const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      if (pair.startsWith('qldu_token=')) {
        this.cookie = pair.endsWith('=') ? '' : pair;
      }
    }
    const body = await res.json().catch(() => null);
    return { status: res.status, body, setCookie };
  }
}

async function main() {
  console.log(`=== KIỂM THỬ AUTH, RBAC & DELIVERY TẠI ${BASE_URL} ===\n`);

  const anon = new SessionClient('anon');
  const health = await anon.req('/api/health');
  assert(health.status === 200 && health.body?.status === 'ok', `Health check lỗi: ${JSON.stringify(health.body)}`);
  console.log(`[PASS] 0. Health OK (${health.body.database.databaseName}, ${health.body.database.totalOrders} HĐ)`);

  // 1. Chặn đăng ký leo thang đặc quyền (gửi vaiTro = Admin)
  const escalateReg = await anon.req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      tenDangNhap: `hacker_${Date.now()}`,
      matKhau: 'Test@123',
      hoTen: 'Test Escalate',
      vaiTro: 'Admin',
    }),
  });
  assert(escalateReg.status === 403 && escalateReg.body?.error?.code === 'ROLE_NOT_ALLOWED', 'Phải chặn đăng ký VaiTro=Admin');
  console.log('[PASS] 1a. Chặn đăng ký giả vai trò Admin (403 ROLE_NOT_ALLOWED)');

  // 1b. Đăng ký Khách hàng mới -> tạo KhachHang + TaiKhoan (bcrypt hash) + set HttpOnly Cookie
  const custClient = new SessionClient('newCustomer');
  const uniqueUser = `kh_test_${Date.now()}`;
  const regRes = await custClient.req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      tenDangNhap: uniqueUser,
      matKhau: 'Customer@123',
      hoTen: 'Khách Test Tự Động',
      soDienThoai: '0909123456',
    }),
  });
  assert(regRes.status === 201 && regRes.body?.user?.vaiTro === 'KhachHang', `Đăng ký thất bại: ${JSON.stringify(regRes.body)}`);
  assert(regRes.setCookie && regRes.setCookie.includes('HttpOnly'), 'Cookie phải có cờ HttpOnly');
  const meRes = await custClient.req('/api/auth/me');
  assert(meRes.status === 200 && meRes.body?.user?.tenDangNhap === uniqueUser, '/api/auth/me không khớp');
  console.log(`[PASS] 1b. Đăng ký KhachHang "${uniqueUser}" (MaKH=#${regRes.body.user.maKH}) + JWT HttpOnly Cookie`);

  // 2a. Validate giờ hẹn ngoài 07:00-22:00 bị chặn
  const badTime = await custClient.req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      paymentMethod: 'Chuyển khoản',
      hinhThucNhanHang: 'Đến lấy',
      thoiGianHenLay: '2026-12-31T23:30',
      items: [{ drinkId: 1, quantity: 1, options: { size: 'M', duong: '70%', da: 'Ít đá', topping: [] } }],
    }),
  });
  assert(badTime.status === 400 && badTime.body?.error?.code === 'OUT_OF_OPENING_HOURS', `Phải chặn giờ hẹn 23:30: ${JSON.stringify(badTime.body)}`);
  console.log('[PASS] 2a. Chặn giờ hẹn ngoài khung 07:00–22:00 (400 OUT_OF_OPENING_HOURS)');

  // 2b. Đơn Giao hàng thiếu địa chỉ / SĐT bị chặn (khớp CK_HoaDon_ThongTinGiao)
  const missingAddr = await custClient.req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      paymentMethod: 'Chuyển khoản',
      hinhThucNhanHang: 'Giao hàng',
      diaChiGiaoHang: '',
      sdtNguoiNhan: '',
      items: [{ drinkId: 1, quantity: 1, options: { size: 'M', duong: '70%', da: 'Ít đá', topping: [] } }],
    }),
  });
  assert(missingAddr.status === 400 && missingAddr.body?.error?.code === 'MISSING_DELIVERY_INFO', `Phải chặn Giao hàng thiếu địa chỉ/SĐT: ${JSON.stringify(missingAddr.body)}`);
  console.log('[PASS] 2b. Chặn đơn Giao hàng thiếu địa chỉ/SĐT (CK_HoaDon_ThongTinGiao)');

  // 2c. Đặt đơn Giao hàng (cố tình gửi phiGiaoHang: 0 & customerId giả: 1) -> Backend vẫn tự tính phí ship 20.000đ & giữ đúng MaKH từ JWT!
  const deliveryOrder = await custClient.req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      customerId: 1, // cố tình giả mạo MaKH khác
      paymentMethod: 'Chuyển khoản',
      hinhThucNhanHang: 'Giao hàng',
      phiGiaoHang: 0, // cố tình giả mạo phí ship = 0đ
      diaChiGiaoHang: '123 Đường Test Giao Hàng, Q.1',
      sdtNguoiNhan: '0909123456',
      ghiChuDonHang: 'Tách đá riêng • Gọi trước khi giao',
      thoiGianHenLay: '2026-12-31T14:30',
      items: [{ drinkId: 1, quantity: 1, options: { size: 'M', duong: '70%', da: 'Ít đá', topping: [] } }],
    }),
  });
  assert(deliveryOrder.status === 201, `Đơn Giao hàng thất bại: ${JSON.stringify(deliveryOrder.body)}`);
  assert(deliveryOrder.body.data.MaKH === regRes.body.user.maKH, 'LỖ HỔNG: MaKH không lấy từ JWT!');
  assert(deliveryOrder.body.data.PhiGiaoHang === 20000, `LỖ HỔNG PHÍ SHIP: kỳ vọng 20000, nhận ${deliveryOrder.body.data.PhiGiaoHang}`);
  assert(deliveryOrder.body.data.HinhThucNhanHang === 'Giao hàng', 'Sai HinhThucNhanHang');
  console.log(`[PASS] 2c. Đơn Giao hàng #${deliveryOrder.body.orderId}: tự giữ MaKH từ JWT, phí ship server=20.000đ (bỏ qua 0đ client), lưu giờ hẹn & ghi chú`);

  // 2d. Kiểm tra nút "Dùng địa chỉ đơn trước"
  const lastAddr = await custClient.req('/api/orders/last-delivery-address');
  assert(
    lastAddr.status === 200 &&
      lastAddr.body?.data?.DiaChiGiaoHang === '123 Đường Test Giao Hàng, Q.1' &&
      lastAddr.body?.data?.SDTNguoiNhan === '0909123456',
    `Last address sai: ${JSON.stringify(lastAddr.body)}`
  );
  console.log('[PASS] 2d. GET /api/orders/last-delivery-address trả đúng địa chỉ đơn Giao hàng gần nhất');

  // 2e. Đặt đơn Đến lấy (Pickup) -> phí ship = 0đ
  const pickupOrder = await custClient.req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      paymentMethod: 'Ví điện tử',
      hinhThucNhanHang: 'Đến lấy',
      ghiChuDonHang: 'Không lấy ống hút',
      thoiGianHenLay: '2026-12-31T15:00',
      items: [{ drinkId: 4, quantity: 1, options: { size: 'L', duong: '50%', da: 'Ít đá', topping: [] } }],
    }),
  });
  assert(pickupOrder.status === 201 && pickupOrder.body.data.PhiGiaoHang === 0 && pickupOrder.body.data.HinhThucNhanHang === 'Đến lấy', `Đơn Đến lấy thất bại: ${JSON.stringify(pickupOrder.body)}`);
  console.log(`[PASS] 2e. Đơn Đến lấy #${pickupOrder.body.orderId}: phí ship = 0đ, lưu đúng DB`);

  // 3. RBAC: KhachHang & NhanVien gọi API quản lý tài khoản -> 403 Forbidden
  const custCallAccounts = await custClient.req('/api/accounts');
  assert(custCallAccounts.status === 403, `KhachHang gọi /api/accounts phải 403, nhận ${custCallAccounts.status}`);

  const staffClient = new SessionClient('nhanvien1');
  const staffLogin = await staffClient.req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: 'nhanvien1', matKhau: 'Staff@123', portal: 'staff' }),
  });
  assert(staffLogin.status === 200 && staffLogin.body?.user?.vaiTro === 'NhanVien', `Login nhanvien1 lỗi: ${JSON.stringify(staffLogin.body)}`);
  const staffCallAccounts = await staffClient.req('/api/accounts');
  assert(staffCallAccounts.status === 403, `NhanVien gọi /api/accounts phải 403, nhận ${staffCallAccounts.status}`);
  console.log('[PASS] 3. RBAC: KhachHang & NhanVien gọi /api/accounts đều bị chặn 403 Forbidden');

  // 4. Scope guard: QuanLy CN1 cố truy cập nhân viên & nhập kho CN2 -> 403 FORBIDDEN_BRANCH
  const mgrClient = new SessionClient('quanly1');
  const mgrLogin = await mgrClient.req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: 'quanly1', matKhau: 'Manager@123', portal: 'staff' }),
  });
  assert(mgrLogin.status === 200 && mgrLogin.body?.user?.maCN === 1, `Login quanly1 lỗi: ${JSON.stringify(mgrLogin.body)}`);

  const mgrReadBranch2Staff = await mgrClient.req('/api/employees?branchId=2');
  assert(mgrReadBranch2Staff.status === 403 && mgrReadBranch2Staff.body?.error?.code === 'FORBIDDEN_BRANCH', `QuanLy CN1 đọc NV CN2 phải 403: ${JSON.stringify(mgrReadBranch2Staff.body)}`);

  const mgrImportBranch2 = await mgrClient.req('/api/stock-imports', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 2,
      employeeId: 5,
      supplierId: 1,
      items: [{ ingredientId: 1, quantity: 10, unitPrice: 100 }],
    }),
  });
  assert(mgrImportBranch2.status === 403 && mgrImportBranch2.body?.error?.code === 'FORBIDDEN_BRANCH', `QuanLy CN1 nhập kho CN2 phải 403: ${JSON.stringify(mgrImportBranch2.body)}`);
  console.log('[PASS] 4. Scope guard: QuanLy CN1 truy cập nhân viên/nhập kho CN2 đều bị chặn 403 FORBIDDEN_BRANCH');

  // 5. Admin khóa tài khoản vừa đăng ký -> không thể đăng nhập tiếp (403 ACCOUNT_LOCKED)
  const adminClient = new SessionClient('admin');
  const adminLogin = await adminClient.req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: 'admin', matKhau: 'Admin@123', portal: 'staff' }),
  });
  assert(adminLogin.status === 200 && adminLogin.body?.user?.vaiTro === 'Admin', `Login admin lỗi: ${JSON.stringify(adminLogin.body)}`);

  const lockRes = await adminClient.req(`/api/accounts/${regRes.body.user.maTK}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ trangThai: false }),
  });
  assert(lockRes.status === 200, `Khóa tài khoản lỗi: ${JSON.stringify(lockRes.body)}`);

  const lockedLogin = await new SessionClient('locked').req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tenDangNhap: uniqueUser, matKhau: 'Customer@123', portal: 'customer' }),
  });
  assert(lockedLogin.status === 403 && lockedLogin.body?.error?.code === 'ACCOUNT_LOCKED', `Tài khoản khóa vẫn đăng nhập được: ${JSON.stringify(lockedLogin.body)}`);
  console.log(`[PASS] 5. Khóa tài khoản "${uniqueUser}" (TrangThai=0) -> đăng nhập lại bị chặn 403 ACCOUNT_LOCKED`);

  console.log('\n=== TẤT CẢ KỊCH BẢN BẢO MẬT, RBAC & GIAO HÀNG ĐỀU PASS! ===');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
