# Quản Lý Đồ Uống & Quầy Pha Chế (`QuanLyDoUongWeb`)

Ứng dụng Web fullstack (React 18 + Vite + Tailwind CSS + React Router / Node.js + Express + `mssql` + `bcryptjs` + `JWT HttpOnly Cookie`) kết nối trực tiếp vào SQL Server database **`QuanLyDoUongDB`**. Không dùng dữ liệu giả (mock) và không lưu thay thế DB trong `localStorage`.

## 0. Chuẩn bị Database & Chạy Migration SQL (An toàn, không mất 12.000+ HĐ)

1. Nếu trên máy chưa có `QuanLyDoUongDB`, chạy `QuanLyDoUongDB.sql` và `02_DuLieuMauQLDouong.sql`, rồi bật **TCP/IP cổng `1433`** trong `SQLServerManager16.msc` và Restart `SQL Server (MSSQLSERVER)`.
2. Duyệt và chạy lần lượt 2 file migration trong thư mục `migrations/` (không chạy `DROP DATABASE`, có thể chạy lại an toàn):
   - **`migrations/02_auth_and_delivery.sql`**: đảm bảo bảng `dbo.TaiKhoan`, bổ sung cột `ThoiGianHenLay`, ràng buộc `CK_HoaDon_PhiGiaoHang`, `CK_HoaDon_ThongTinGiao`, index tra cứu địa chỉ gần nhất và cập nhật `dbo.SP_TaoDonBanHang` (tương thích ngược).
   - **`migrations/03_seed_accounts.sql`**: tạo sẵn tài khoản mẫu cho 4 vai trò với mật khẩu đã băm `bcrypt` (10 rounds).

```powershell
sqlcmd -S KOSHO -U sa -P <mat_khau_cua_ban> -d QuanLyDoUongDB -C -I -f 65001 -b -i QuanLyDoUongWeb\migrations\02_auth_and_delivery.sql
sqlcmd -S KOSHO -U sa -P <mat_khau_cua_ban> -d QuanLyDoUongDB -C -I -f 65001 -b -i QuanLyDoUongWeb\migrations\03_seed_accounts.sql
```

## 1. Cấu hình môi trường `backend/.env`

```powershell
cd QuanLyDoUongWeb/backend
Copy-Item .env.example .env
```

Điền `DB_SERVER`, `DB_PORT` (hoặc `DB_INSTANCE`), `DB_NAME=QuanLyDoUongDB`, `DB_USER`, `DB_PASSWORD` và **`JWT_SECRET`** (chuỗi bí mật dài tối thiểu 32 ký tự). Tuyệt đối không commit `.env` lên Git.

## 2. Cài đặt & Chạy ứng dụng

```powershell
# Terminal 1 — Backend (http://localhost:5000)
cd QuanLyDoUongWeb/backend
npm install
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd QuanLyDoUongWeb/frontend
npm install
npm run dev
```

## 3. Tài khoản Demo 4 Vai trò (RBAC) & Cổng đăng nhập

| Vai trò | Tên đăng nhập | Mật khẩu demo | Cổng đăng nhập | Trang sau khi vào |
| :--- | :--- | :--- | :--- | :--- |
| **Khách hàng** | `khach1` | `Customer@123` | `/login` (hoặc đăng ký `/register`) | `/` (Đặt nước • Đến lấy / Giao hàng) |
| **Nhân viên** | `nhanvien1` | `Staff@123` | `/staff/login` | `/pos` (POS CN1 • Hàng đợi online • Kho CN1) |
| **Quản lý CN1** | `quanly1` | `Manager@123` | `/staff/login` | `/manager` (Nhân sự/TK CN1 • Nhập kho CN1 • Báo cáo CN1) |
| **Quản lý CN2** | `quanly2` | `Manager@123` | `/staff/login` | `/manager` (Chỉ phạm vi Chi nhánh 2) |
| **Admin** | `admin` | `Admin@123` | `/staff/login` | `/admin` (Toàn chuỗi • Menu Temporal • Tài khoản • Báo cáo) |

## 4. Kiểm thử tự động (RBAC, Bảo mật & Đa hình thức giao hàng)

Sau khi đã chạy 2 file migration và khởi động Backend tại `http://localhost:5000`:

```powershell
node QuanLyDoUongWeb/scripts/verify-auth-delivery.mjs
```

Script sẽ xác minh tự động:
1. Chặn đăng ký leo thang đặc quyền (`VaiTro = Admin` → `403`).
2. Đăng ký `KhachHang` mới (Transaction `KhachHang` + `TaiKhoan` băm `bcrypt` + `JWT HttpOnly Cookie`).
3. Chặn giờ hẹn ngoài `07:00–22:00` (`400`), chặn đơn `Giao hàng` thiếu địa chỉ/SĐT (`CK_HoaDon_ThongTinGiao`).
4. Đặt đơn `Giao hàng` (chứng minh phí ship tự tính ở Backend: `<100k = 20k`, `100k–<200k = 10k`, `>=200k = 0đ`; `MaKH` luôn lấy từ JWT) & nút **"Dùng địa chỉ đơn trước"** (`GET /api/orders/last-delivery-address`).
5. Đặt đơn `Đến lấy` (`PhiGiaoHang = 0đ`).
6. RBAC: `KhachHang` và `NhanVien` gọi `/api/accounts` → `403 Forbidden`.
7. Scope Guard: `QuanLy` CN1 gọi nhân viên/nhập kho CN2 → `403 FORBIDDEN_BRANCH`.
8. Khóa tài khoản (`TrangThai = 0`) → không thể đăng nhập tiếp (`403 ACCOUNT_LOCKED`).

## 5. Kịch bản Demo từng vai trò khi bảo vệ

1. **Khách hàng (`/` & `/register`):** Đăng ký tài khoản mới → thêm ly nước xem thanh tiến trình *Mua thêm Xđ để được Freeship* → chọn **Giao hàng**, tick **Tách đá riêng** + **Hẹn giờ (07:00–22:00)** → đặt hàng → đặt đơn thứ 2 bấm **Dùng địa chỉ đơn trước**.
2. **Nhân viên (`/staff/login` → `/pos`):** Đăng nhập `nhanvien1` → mở tab **Hàng đợi đơn online**, lọc `Giao hàng` / `Đến lấy`, thấy ngay badge nổi bật **`TÁCH ĐÁ RIÊNG`**, giờ hẹn và nút **Copy SĐT**; thử đặt `99999` ly trên POS để demo Trigger `50003` ROLLBACK.
3. **Quản lý (`/staff/login` → `/manager`):** Đăng nhập `quanly1` → tạo/khóa tài khoản nhân viên thuộc CN1, lập phiếu nhập kho CN1, xem báo cáo CN1.
4. **Admin (`/staff/login` → `/admin`):** Đăng nhập `admin` → xem báo cáo toàn chuỗi (`PIVOT`, `DENSE_RANK`, `OPENJSON`), sửa giá trên **Menu & Lịch sử giá Temporal** (`FOR SYSTEM_TIME ALL` UTC+7), quản lý toàn bộ tài khoản.
