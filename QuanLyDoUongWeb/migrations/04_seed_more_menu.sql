-- =========================================================================
-- MIGRATION 04: BỔ SUNG THÊM 4 MÓN ĐỒ UỐNG & 3 TOPPING MỚI (IDEMPOTENT)
-- Kèm nguyên liệu kho (TonKhoQuay) và công thức pha chế (CongThucPhaChe)
-- để Trigger TRG_ChiTietHoaDon_TruTonKho trừ kho chuẩn xác 100%.
-- An toàn, KHÔNG ảnh hưởng 12 món cũ và 12.000+ hóa đơn mẫu.
-- Chạy bằng: sqlcmd -S KOSHO -U sa -P <pass> -d QuanLyDoUongDB -C -I -f 65001 -b -i 04_seed_more_menu.sql
-- =========================================================================
USE QuanLyDoUongDB;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- 1. Thêm 4 nguyên liệu mới (nếu chưa có)
IF NOT EXISTS (SELECT 1 FROM dbo.NguyenLieu WHERE TenNL = N'Trân châu trắng')
    INSERT INTO dbo.NguyenLieu (TenNL, DonViTinh) VALUES (N'Trân châu trắng', N'gram');

IF NOT EXISTS (SELECT 1 FROM dbo.NguyenLieu WHERE TenNL = N'Pudding trứng')
    INSERT INTO dbo.NguyenLieu (TenNL, DonViTinh) VALUES (N'Pudding trứng', N'gram');

IF NOT EXISTS (SELECT 1 FROM dbo.NguyenLieu WHERE TenNL = N'Sương sáo thảo mộc')
    INSERT INTO dbo.NguyenLieu (TenNL, DonViTinh) VALUES (N'Sương sáo thảo mộc', N'gram');

IF NOT EXISTS (SELECT 1 FROM dbo.NguyenLieu WHERE TenNL = N'Bột cacao nguyên chất')
    INSERT INTO dbo.NguyenLieu (TenNL, DonViTinh) VALUES (N'Bột cacao nguyên chất', N'gram');
GO

-- 2. Cấp tồn kho đầu kỳ (500.000 đơn vị/chi nhánh) cho các nguyên liệu mới trên cả 4 chi nhánh
INSERT INTO dbo.TonKhoQuay (MaCN, MaNL, SoLuongTon, MucCanhBao)
SELECT cn.MaCN, nl.MaNL, 500000, 1000
FROM dbo.ChiNhanh cn
CROSS JOIN dbo.NguyenLieu nl
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.TonKhoQuay tk
    WHERE tk.MaCN = cn.MaCN AND tk.MaNL = nl.MaNL
);
GO

-- 3. Thêm 3 Topping mới vào dbo.TuyChonPhaChe (gắn trực tiếp với MaNL trong kho)
DECLARE @NL_TCTrang INT = (SELECT MaNL FROM dbo.NguyenLieu WHERE TenNL = N'Trân châu trắng');
DECLARE @NL_Pudding INT = (SELECT MaNL FROM dbo.NguyenLieu WHERE TenNL = N'Pudding trứng');
DECLARE @NL_SuongSao INT = (SELECT MaNL FROM dbo.NguyenLieu WHERE TenNL = N'Sương sáo thảo mộc');

IF NOT EXISTS (SELECT 1 FROM dbo.TuyChonPhaChe WHERE LoaiTuyChon = N'Topping' AND TenTuyChon = N'Trân châu trắng')
    INSERT INTO dbo.TuyChonPhaChe (MaNL, LoaiTuyChon, TenTuyChon, GiaCongThem, DinhLuongTieuHao)
    VALUES (@NL_TCTrang, N'Topping', N'Trân châu trắng', 8000, 30);

IF NOT EXISTS (SELECT 1 FROM dbo.TuyChonPhaChe WHERE LoaiTuyChon = N'Topping' AND TenTuyChon = N'Pudding trứng')
    INSERT INTO dbo.TuyChonPhaChe (MaNL, LoaiTuyChon, TenTuyChon, GiaCongThem, DinhLuongTieuHao)
    VALUES (@NL_Pudding, N'Topping', N'Pudding trứng', 9000, 35);

IF NOT EXISTS (SELECT 1 FROM dbo.TuyChonPhaChe WHERE LoaiTuyChon = N'Topping' AND TenTuyChon = N'Sương sáo thảo mộc')
    INSERT INTO dbo.TuyChonPhaChe (MaNL, LoaiTuyChon, TenTuyChon, GiaCongThem, DinhLuongTieuHao)
    VALUES (@NL_SuongSao, N'Topping', N'Sương sáo thảo mộc', 7000, 35);
GO

-- 4. Thêm 4 món đồ uống mới (mỗi danh mục thêm 1 món -> tổng 16 món)
IF NOT EXISTS (SELECT 1 FROM dbo.DoUong WHERE TenDU = N'Trà Sữa Sương Sáo')
    INSERT INTO dbo.DoUong (MaDM, TenDU, GiaCoBan, TrangThaiBan) VALUES (1, N'Trà Sữa Sương Sáo', 41000, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.DoUong WHERE TenDU = N'Cà Phê Muối Kem Béo')
    INSERT INTO dbo.DoUong (MaDM, TenDU, GiaCoBan, TrangThaiBan) VALUES (2, N'Cà Phê Muối Kem Béo', 36000, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.DoUong WHERE TenDU = N'Trà Đào Vải Nhiệt Đới')
    INSERT INTO dbo.DoUong (MaDM, TenDU, GiaCoBan, TrangThaiBan) VALUES (3, N'Trà Đào Vải Nhiệt Đới', 45000, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.DoUong WHERE TenDU = N'Cacao Đá Xay Kem Cheese')
    INSERT INTO dbo.DoUong (MaDM, TenDU, GiaCoBan, TrangThaiBan) VALUES (4, N'Cacao Đá Xay Kem Cheese', 54000, 1);
GO

-- 5. Thêm công thức pha chế chuẩn (Size M) cho 4 món mới
DECLARE @DU_TSSS INT = (SELECT MaDU FROM dbo.DoUong WHERE TenDU = N'Trà Sữa Sương Sáo');
DECLARE @DU_CPM  INT = (SELECT MaDU FROM dbo.DoUong WHERE TenDU = N'Cà Phê Muối Kem Béo');
DECLARE @DU_TDV  INT = (SELECT MaDU FROM dbo.DoUong WHERE TenDU = N'Trà Đào Vải Nhiệt Đới');
DECLARE @DU_CCDX INT = (SELECT MaDU FROM dbo.DoUong WHERE TenDU = N'Cacao Đá Xay Kem Cheese');

DECLARE @NL_SuongSao INT = (SELECT MaNL FROM dbo.NguyenLieu WHERE TenNL = N'Sương sáo thảo mộc');
DECLARE @NL_Cacao    INT = (SELECT MaNL FROM dbo.NguyenLieu WHERE TenNL = N'Bột cacao nguyên chất');

-- Trà Sữa Sương Sáo (Hồng trà 10g, Bột sữa 25g, Đường 15ml, Sương sáo 40g)
IF NOT EXISTS (SELECT 1 FROM dbo.CongThucPhaChe WHERE MaDU = @DU_TSSS)
BEGIN
    INSERT INTO dbo.CongThucPhaChe (MaDU, MaNL, DinhLuongChuan, GhiChuPhaChe) VALUES
    (@DU_TSSS, 1,            10, N'Cốt hồng trà ủ nóng'),
    (@DU_TSSS, 4,            25, N'Bột sữa béo'),
    (@DU_TSSS, 11,           15, N'Đường nước tinh luyện'),
    (@DU_TSSS, @NL_SuongSao, 40, N'Sương sáo cắt hạt lựu');
END;

-- Cà Phê Muối Kem Béo (Cà phê 18g, Sữa đặc 25ml, Kem cheese mặn 25g)
IF NOT EXISTS (SELECT 1 FROM dbo.CongThucPhaChe WHERE MaDU = @DU_CPM)
BEGIN
    INSERT INTO dbo.CongThucPhaChe (MaDU, MaNL, DinhLuongChuan, GhiChuPhaChe) VALUES
    (@DU_CPM, 7,  18, N'Chiết xuất cà phê đậm'),
    (@DU_CPM, 6,  25, N'Sữa đặc tạo độ ngọt dịu'),
    (@DU_CPM, 13, 25, N'Lớp kem muối mặn phủ mặt');
END;

-- Trà Đào Vải Nhiệt Đới (Trà lài 10g, Syrup đào 20ml, Syrup vải 20ml, Đường 10ml)
IF NOT EXISTS (SELECT 1 FROM dbo.CongThucPhaChe WHERE MaDU = @DU_TDV)
BEGIN
    INSERT INTO dbo.CongThucPhaChe (MaDU, MaNL, DinhLuongChuan, GhiChuPhaChe) VALUES
    (@DU_TDV, 3,  10, N'Cốt trà lài ủ lạnh'),
    (@DU_TDV, 9,  20, N'Syrup đào thơm'),
    (@DU_TDV, 10, 20, N'Syrup vải ngọt thanh'),
    (@DU_TDV, 11, 10, N'Đường nước cân vị');
END;

-- Cacao Đá Xay Kem Cheese (Bột cacao 20g, Sữa tươi 120ml, Sữa đặc 25ml, Kem cheese 25g)
IF NOT EXISTS (SELECT 1 FROM dbo.CongThucPhaChe WHERE MaDU = @DU_CCDX)
BEGIN
    INSERT INTO dbo.CongThucPhaChe (MaDU, MaNL, DinhLuongChuan, GhiChuPhaChe) VALUES
    (@DU_CCDX, @NL_Cacao, 20,  N'Bột cacao nguyên chất xay mịn'),
    (@DU_CCDX, 5,         120, N'Sữa tươi thanh trùng'),
    (@DU_CCDX, 6,         25,  N'Sữa đặc tạo độ sánh'),
    (@DU_CCDX, 13,        25,  N'Kem cheese phủ mặt ly');
END;
GO

-- 6. Kiểm tra nhanh kết quả sau khi thêm
SELECT MaDU, MaDM, TenDU, GiaCoBan FROM dbo.DoUong ORDER BY MaDM, MaDU;
SELECT MaTC, MaNL, TenTuyChon, GiaCongThem, DinhLuongTieuHao FROM dbo.TuyChonPhaChe WHERE LoaiTuyChon = N'Topping' ORDER BY MaTC;
GO
