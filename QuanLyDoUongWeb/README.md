# Quản Lý Đồ Uống & Quầy Pha Chế (`QuanLyDoUongWeb`)

Ứng dụng Web fullstack (React 18 + Vite + Tailwind CSS / Node.js + Express + `mssql`) kết nối trực tiếp vào SQL Server database **`QuanLyDoUongDB`**. Không sử dụng dữ liệu giả (mock) và không thay thế DB bằng `localStorage`.

## 0. Chuẩn bị Database trên SQL Server (dành cho người mới clone từ GitHub)

Nếu trên máy chưa có sẵn `QuanLyDoUongDB`:

1. Mở SSMS (hoặc `sqlcmd`) và chạy lần lượt 2 file SQL ở thư mục gốc repository:
   - `QuanLyDoUongDB.sql` (tạo database, 14 bảng + `DoUong_History`, Trigger và Stored Procedure)
   - `02_DuLieuMauQLDouong.sql` (nạp dữ liệu mẫu & 12.000 hóa đơn)
2. Bật **TCP/IP cổng `1433`** để Backend Node.js (`mssql`) kết nối được:
   - Nhấn `Win + R` → gõ `SQLServerManager16.msc` (hoặc `SQLServerManager15.msc`) → **SQL Server Network Configuration** → **Protocols for MSSQLSERVER** → **Enable TCP/IP**.
   - Trong tab **IP Addresses** → mục **IPAll**: đặt **TCP Port** = `1433` (để trống **TCP Dynamic Ports**).
   - Vào **SQL Server Services** → **Restart** dịch vụ `SQL Server (MSSQLSERVER)`.

## 1. Cấu hình môi trường `.env`

Sao chép file mẫu và tự điền thông tin đăng nhập SQL Server trên máy của bạn (không commit `.env` lên Git):

```powershell
cd QuanLyDoUongWeb/backend
Copy-Item .env.example .env
```

Nội dung `backend/.env`:

- **Default instance (`MSSQLSERVER`):** giữ `DB_INSTANCE=` trống, `DB_PORT=1433`, `DB_SERVER=localhost`
- **Named instance (`MSSQL$SQLEXPRESS`):** đặt `DB_INSTANCE=SQLEXPRESS` và để trống `DB_PORT=`
- Điền `DB_USER` và `DB_PASSWORD` của SQL Server (đảm bảo TCP/IP và SQL Server Authentication đã bật).
- `DB_NAME=QuanLyDoUongDB`, `DB_TRUST_CERT=true`, `PORT=5000`.

## 2. Cài đặt & Chạy ứng dụng

### Backend (cổng `5000`)

```powershell
cd QuanLyDoUongWeb/backend
npm install
npm run dev
```

Kiểm tra kết nối DB tại: `http://localhost:5000/api/health`

### Frontend (cổng `5173`)

```powershell
cd QuanLyDoUongWeb/frontend
npm install
npm run dev
```

Mở trình duyệt tại: `http://localhost:5173`

> **Lưu ý build production:** `npm run build` trong thư mục `frontend/`.

## 3. Kiểm thử tự động 5 luồng nghiệp vụ

Sau khi Backend đang chạy và đã kết nối `QuanLyDoUongDB`:

```powershell
# Chế độ an toàn (chỉ đọc + kiểm thử ROLLBACK lỗi 50003 + báo cáo PIVOT/DENSE_RANK/OPENJSON/Temporal)
node QuanLyDoUongWeb/scripts/verify-api.mjs

# Chế độ đầy đủ (chạy thêm Luồng 1, 2 chống gian lận giá 0đ, và Luồng 4 nhập kho thật)
node QuanLyDoUongWeb/scripts/verify-api.mjs --commit-writes
```

## 4. Các chốt kiểm soát bảo mật & toàn vẹn dữ liệu

- 100% truy vấn SQL dùng parameterized queries (`request.input(...)`), tuyệt đối không nối chuỗi SQL từ input người dùng.
- `POST /api/orders` **không tin giá từ Frontend**: tự đọc `DoUong` (`TrangThaiBan = 1`) và `TuyChonPhaChe` từ SQL Server rồi mới dựng `@DanhSachMonJSON` truyền vào `dbo.SP_TaoDonBanHang`.
- Chặn mảng món rỗng/`NULL`, chặn nhân viên sai chi nhánh (`NhanVien.MaCN ≠ MaCN`).
- Không mở API sửa/xóa/hủy hóa đơn hay phiếu nhập vì các Trigger gốc hiện chỉ bắt `AFTER INSERT`.
- Không sửa đổi cấu trúc bảng, Trigger hoặc Stored Procedure gốc của `QuanLyDoUongDB`.

## 5. Kịch bản Demo 3 phút bảo vệ đồ án

1. **Phút 1 — Bán hàng & Transaction trừ kho:**
   - Vào **Bán hàng (POS)**, chọn Chi nhánh 1, nhân viên CN1, chọn 1 khách hàng thành viên.
   - Mở món *Trà Sữa Truyền Thống* → chọn **Size L (×1.3)** + **Trân châu đen** + **Kem cheese mặn** → Thanh toán.
   - Mở biên lai: chỉ ra `MaHoaDonMoi`, `TuyChonJSON` gốc, điểm tích lũy tăng đúng `FLOOR(TongTien / 10000)`.
   - Chuyển sang **Tồn kho quầy** → bấm làm mới để đối chiếu số gram/ml vừa bị Trigger trừ.
2. **Phút 2 — Demo ROLLBACK & Nhập hàng:**
   - Quay lại **POS**, đặt 1 món với số lượng `99999` (không vượt `DECIMAL(12,2)` của `ThanhTien`) → bấm Thanh toán → banner đỏ hiện lỗi **`SQL_50003`** chỉ đích danh nguyên liệu thiếu; xác nhận không sinh hóa đơn rác và không âm kho.
   - Sang **Nhập hàng kho**, lập phiếu nhập bổ sung → xác nhận Trigger `TRG_ChiTietPhieuNhap_CongTonKho` tự `MERGE` cộng kho & tính `TongTienNhap`.
3. **Phút 3 — Temporal Table & Báo cáo 12.000+ HĐ:**
   - Sang **Menu & Lịch sử giá**, đổi thử giá 1 món → mở **Lịch sử** để chiếu mốc UTC → UTC+7 (`FOR SYSTEM_TIME ALL`) và đối chiếu giá snapshot trong `ChiTietHoaDon`.
   - Sang **Báo cáo nhanh** để trình bày doanh thu theo chi nhánh/khung giờ, bảng xoay **`PIVOT`**, Top 3 món **`DENSE_RANK()`** và thống kê Topping **`OPENJSON`**.
