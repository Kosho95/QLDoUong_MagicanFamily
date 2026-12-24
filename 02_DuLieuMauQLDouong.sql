USE QuanLyDoUongDB;
GO
SET NOCOUNT ON;

-- =========================================================================
-- 1. CỤM 1: CHI NHÁNH (4 CƠ SỞ) & NHÂN VIÊN QUẦY (16 NHÂN SỰ GIẢ LẬP)
-- =========================================================================
INSERT INTO dbo.ChiNhanh (TenCN, DiaChi, SoDienThoai, TrangThai) VALUES
(N'Chi nhánh Số 01 - Khu A', N'Số 101 Đường Mẫu 01, Phường A, Quận 1', '0900000001', 1),
(N'Chi nhánh Số 02 - Khu B', N'Số 202 Đường Mẫu 02, Phường B, Quận 2', '0900000002', 1),
(N'Chi nhánh Số 03 - Khu C', N'Số 303 Đường Mẫu 03, Phường C, Quận 3', '0900000003', 1),
(N'Chi nhánh Số 04 - Khu D', N'Số 404 Đường Mẫu 04, Phường D, Quận 4', '0900000004', 1);

-- Mỗi chi nhánh có 4 nhân viên (Quản lý, Barista, Thu ngân) chia theo 3 ca làm việc
INSERT INTO dbo.NhanVien (MaCN, HoTen, ViTri, CaLamViec, LuongCoBan) VALUES
-- Chi nhánh 1 (MaNV: 1 -> 4)
(1, N'Nhân Viên A01', N'Quản lý',  N'Sáng',  13000000),
(1, N'Nhân Viên A02', N'Barista',  N'Sáng',   8000000),
(1, N'Nhân Viên A03', N'Thu ngân', N'Chiều',  7500000),
(1, N'Nhân Viên A04', N'Barista',  N'Tối',    8200000),
-- Chi nhánh 2 (MaNV: 5 -> 8)
(2, N'Nhân Viên B01', N'Quản lý',  N'Sáng',  13000000),
(2, N'Nhân Viên B02', N'Barista',  N'Sáng',   8000000),
(2, N'Nhân Viên B03', N'Thu ngân', N'Chiều',  7500000),
(2, N'Nhân Viên B04', N'Barista',  N'Tối',    8200000),
-- Chi nhánh 3 (MaNV: 9 -> 12)
(3, N'Nhân Viên C01', N'Quản lý',  N'Sáng',  13000000),
(3, N'Nhân Viên C02', N'Barista',  N'Sáng',   8000000),
(3, N'Nhân Viên C03', N'Thu ngân', N'Chiều',  7500000),
(3, N'Nhân Viên C04', N'Barista',  N'Tối',    8200000),
-- Chi nhánh 4 (MaNV: 13 -> 16)
(4, N'Nhân Viên D01', N'Quản lý',  N'Sáng',  13000000),
(4, N'Nhân Viên D02', N'Barista',  N'Sáng',   8000000),
(4, N'Nhân Viên D03', N'Thu ngân', N'Chiều',  7500000),
(4, N'Nhân Viên D04', N'Barista',  N'Tối',    8200000);

-- =========================================================================
-- 2. CỤM 2: DANH MỤC, ĐỒ UỐNG (TEMPORAL TABLE) & TÙY CHỌN PHA CHẾ
-- =========================================================================
INSERT INTO dbo.DanhMuc (TenDM, MoTa) VALUES
(N'Trà Sữa',      N'Các dòng trà sữa pha chế từ cốt trà nguyên lá'),
(N'Cà Phê',       N'Cà phê pha máy và pha phin truyền thống'),
(N'Trà Trái Cây', N'Trà thanh nhiệt kết hợp syrup và trái cây'),
(N'Đá Xay',       N'Thức uống đá xay mát lạnh kèm kem sữa');

INSERT INTO dbo.DoUong (MaDM, TenDU, GiaCoBan, TrangThaiBan) VALUES
(1, N'Trà Sữa Truyền Thống',  35000, 1), -- MaDU = 1
(1, N'Trà Sữa Ô Long Nướng',  42000, 1), -- MaDU = 2
(1, N'Trà Sữa Matcha Nhật',   45000, 1), -- MaDU = 3
(2, N'Cà Phê Sữa Đá',         29000, 1), -- MaDU = 4
(2, N'Bạc Xỉu',               32000, 1), -- MaDU = 5
(2, N'Cà Phê Đen Đá',         25000, 1), -- MaDU = 6
(3, N'Trà Đào Cam Sả',        40000, 1), -- MaDU = 7
(3, N'Trà Vải Hoa Hồng',      42000, 1), -- MaDU = 8
(3, N'Trà Lài Chanh Vàng',    36000, 1), -- MaDU = 9
(4, N'Matcha Đá Xay',         52000, 1), -- MaDU = 10
(4, N'Sô Cô La Sữa Đá Xay',   50000, 1), -- MaDU = 11
(4, N'Cà Phê Cốt Dừa Đá Xay', 48000, 1); -- MaDU = 12

-- Tạo độ trễ 1 giây và cập nhật giá bán để sinh dữ liệu lịch sử trong bảng Temporal DoUong_History
WAITFOR DELAY '00:00:01';
UPDATE dbo.DoUong SET GiaCoBan = 38000 WHERE MaDU = 1;
UPDATE dbo.DoUong SET GiaCoBan = 44000 WHERE MaDU = 7;
UPDATE dbo.DoUong SET GiaCoBan = 31000 WHERE MaDU = 4;

-- Danh mục 14 Nguyên liệu pha chế tại quầy
INSERT INTO dbo.NguyenLieu (TenNL, DonViTinh) VALUES
(N'Hồng trà khô',          N'gram'), -- MaNL = 1
(N'Trà Ô Long nướng',      N'gram'), -- MaNL = 2
(N'Trà Lài thượng hạng',   N'gram'), -- MaNL = 3
(N'Bột sữa béo',           N'gram'), -- MaNL = 4
(N'Sữa tươi thanh trùng',  N'ml'),   -- MaNL = 5
(N'Sữa đặc có đường',      N'ml'),   -- MaNL = 6
(N'Hạt cà phê rang xay',   N'gram'), -- MaNL = 7
(N'Bột Matcha Nhật',       N'gram'), -- MaNL = 8
(N'Syrup Đào',             N'ml'),   -- MaNL = 9
(N'Syrup Vải',             N'ml'),   -- MaNL = 10
(N'Đường nước tinh luyện', N'ml'),   -- MaNL = 11
(N'Trân châu đen',         N'gram'), -- MaNL = 12 (Topping)
(N'Kem cheese mặn',        N'gram'), -- MaNL = 13 (Topping)
(N'Thạch dừa giòn',        N'gram'); -- MaNL = 14 (Topping)

-- Danh mục 4 nhóm Tùy chọn pha chế (Size, Đường, Đá, Topping) kèm giá cộng thêm & định lượng topping
INSERT INTO dbo.TuyChonPhaChe (MaNL, LoaiTuyChon, TenTuyChon, GiaCongThem, DinhLuongTieuHao) VALUES
-- Nhóm Size
(NULL, N'Size',    N'S',              0,     0),
(NULL, N'Size',    N'M',              0,     0),
(NULL, N'Size',    N'L',              5000,  0),
-- Nhóm Đường
(NULL, N'Đường',   N'0%',             0,     0),
(NULL, N'Đường',   N'30%',            0,     0),
(NULL, N'Đường',   N'50%',            0,     0),
(NULL, N'Đường',   N'70%',            0,     0),
(NULL, N'Đường',   N'100%',           0,     0),
-- Nhóm Đá
(NULL, N'Đá',      N'Ít đá',          0,     0),
(NULL, N'Đá',      N'Bình thường',    0,     0),
(NULL, N'Đá',      N'Đá riêng',       0,     0),
-- Nhóm Topping (gắn trực tiếp với MaNL trong kho để trừ nguyên liệu khi khách chọn)
(12,   N'Topping', N'Trân châu đen',  8000,  30),
(13,   N'Topping', N'Kem cheese mặn', 10000, 40),
(14,   N'Topping', N'Thạch dừa giòn', 6000,  30);

-- Công thức pha chế chuẩn cho 12 đồ uống (Size M)
INSERT INTO dbo.CongThucPhaChe (MaDU, MaNL, DinhLuongChuan, GhiChuPhaChe) VALUES
(1,  1, 10,  N'Ủ hồng trà 15 phút, khuấy tan bột sữa và đường'),
(1,  4, 25,  N'Bột sữa pha nền trà sữa truyền thống'),
(1, 11, 20,  N'Định lượng đường chuẩn 100%'),
(2,  2, 12,  N'Ủ trà Ô Long nhiệt độ 90 độ C'),
(2,  4, 25,  N'Bột sữa béo'),
(2, 11, 20,  N'Đường nước'),
(3,  8,  8,  N'Đánh tan bột Matcha với nước ấm 70 độ C'),
(3,  5, 150, N'Sữa tươi không đường'),
(3, 11, 20,  N'Đường nước'),
(4,  7, 18,  N'Chiết xuất 40ml cốt cà phê phin/máy'),
(4,  6, 30,  N'Sữa đặc khuấy đều tạo bọt'),
(5,  7, 12,  N'Cốt cà phê ít đắng'),
(5,  5, 80,  N'Sữa tươi tạo tầng'),
(5,  6, 35,  N'Sữa đặc đáy ly'),
(6,  7, 20,  N'Cốt cà phê nguyên chất'),
(6, 11, 15,  N'Đường nước pha kèm'),
(7,  1, 10,  N'Cốt hồng trà thanh nhiệt'),
(7,  9, 30,  N'Syrup đào lắc đều với đá'),
(7, 11, 15,  N'Đường nước'),
(8,  3, 10,  N'Cốt trà lài ủ lạnh'),
(8, 10, 30,  N'Syrup vải thơm'),
(8, 11, 15,  N'Đường nước'),
(9,  3, 12,  N'Cốt trà lài đậm vị'),
(9, 11, 25,  N'Đường nước cân bằng vị chua'),
(10, 8, 10,  N'Bột Matcha xay cùng đá viên'),
(10, 5, 120, N'Sữa tươi thanh trùng'),
(10, 6, 25,  N'Sữa đặc tạo độ sánh'),
(11, 4, 30,  N'Bột nền tạo độ béo'),
(11, 5, 120, N'Sữa tươi xay mịn'),
(11, 6, 25,  N'Sữa đặc'),
(12, 7, 15,  N'Cốt cà phê đậm'),
(12, 4, 20,  N'Bột béo'),
(12, 6, 30,  N'Sữa đặc');

-- Nạp tồn kho nguyên liệu tại quầy cho cả 4 chi nhánh (2.000.000 đơn vị/nguyên liệu)
INSERT INTO dbo.TonKhoQuay (MaCN, MaNL, SoLuongTon, MucCanhBao)
SELECT cn.MaCN, nl.MaNL, 2000000, 1000
FROM dbo.ChiNhanh cn
CROSS JOIN dbo.NguyenLieu nl;

INSERT INTO dbo.NhaCungCap (TenNCC, DiaChi, SoDienThoai, Email) VALUES
(N'Công ty TNHH Trà & Cà Phê Mẫu 01', N'Khu Công Nghiệp A, Quận 9',  '0910000001', 'ncc01@example.com'),
(N'Công ty Sữa & Bột Pha Chế Mẫu 02',  N'Khu Công Nghiệp B, Quận 7',  '0910000002', 'ncc02@example.com'),
(N'Công ty Topping & Syrup Mẫu 03',    N'Khu Công Nghiệp C, Bình Tân', '0910000003', 'ncc03@example.com');

-- Tạo 4 phiếu nhập đầu kỳ cho 4 chi nhánh (Trigger sẽ tự cộng vào TonKhoQuay)
INSERT INTO dbo.PhieuNhapKho (MaCN, MaNV, MaNCC, NgayNhap, GhiChu) VALUES
(1, 1, 1, '2026-06-01 06:30:00', N'Nhập nguyên liệu trà & cà phê đầu kỳ CN1'),
(2, 5, 2, '2026-06-01 06:30:00', N'Nhập sữa & bột béo đầu kỳ CN2'),
(3, 9, 3, '2026-06-01 06:30:00', N'Nhập topping & syrup đầu kỳ CN3'),
(4, 13, 1, '2026-06-01 06:30:00', N'Nhập nguyên liệu tổng hợp đầu kỳ CN4');

INSERT INTO dbo.ChiTietPhieuNhap (MaPN, MaNL, SoLuongNhap, DonGiaNhap) VALUES
(1, 1, 5000, 180),  -- 5.000g Hồng trà khô (180đ/g)
(1, 7, 8000, 220),  -- 8.000g Hạt cà phê rang xay (220đ/g)
(2, 4, 10000, 95),  -- 10.000g Bột sữa béo
(2, 5, 20000, 32),  -- 20.000ml Sữa tươi
(3, 9, 5000, 85),   -- 5.000ml Syrup đào
(3, 12, 15000, 45), -- 15.000g Trân châu đen
(4, 2, 5000, 210),  -- 5.000g Trà Ô Long
(4, 13, 6000, 110); -- 6.000g Kem cheese mặn
GO

-- =========================================================================
-- 3. CỤM 3: KHÁCH HÀNG THÀNH VIÊN (300 KHÁCH GIẢ LẬP)
-- =========================================================================
DECLARE @k INT = 1;
WHILE @k <= 300
BEGIN
    INSERT INTO dbo.KhachHang (HoTen, SoDienThoai, DiemTichLuy, HangThanhVien)
    VALUES (
        CONCAT(N'Khách Hàng Mẫu ', RIGHT('000' + CAST(@k AS VARCHAR(3)), 3)),
        CONCAT('098', RIGHT('0000000' + CAST(@k AS VARCHAR(7)), 7)),
        (@k * 15) % 1500,
        CASE 
            WHEN @k % 10 = 0 THEN N'Kim Cương'
            WHEN @k % 5  = 0 THEN N'Vàng'
            WHEN @k % 3  = 0 THEN N'Bạc'
            ELSE N'Thường'
        END
    );
    SET @k += 1;
END;

-- =========================================================================
-- 4. SINH 12.000 HÓA ĐƠN & ~18.000 CHI TIẾT HÓA ĐƠN BẰNG SCRIPT
-- =========================================================================
-- Tạm tắt Trigger để nạp nhanh 12.000 hóa đơn lịch sử, sau đó trừ kho tổng hợp một lần
DISABLE TRIGGER dbo.TRG_ChiTietHoaDon_TruTonKho ON dbo.ChiTietHoaDon;

DECLARE @i INT = 1;
DECLARE @MaCN INT, @MaNV INT, @MaKH INT, @ThoiGian DATETIME2(0), @PTTT NVARCHAR(30);
DECLARE @NewHD INT, @SoMon INT, @j INT, @MaDU INT, @SoLuong INT, @Gia DECIMAL(10,2);
DECLARE @JsonOpt NVARCHAR(MAX), @TienOpt DECIMAL(10,2);

WHILE @i <= 12000
BEGIN
    SET @MaCN = (@i % 4) + 1;
    -- Nhân viên tại chi nhánh tương ứng (mỗi chi nhánh có 4 NV)
    SET @MaNV = ((@MaCN - 1) * 4) + ((@i % 4) + 1);
    SET @MaKH = CASE WHEN @i % 4 = 0 THEN NULL ELSE (@i % 300) + 1 END;

    -- Rải thời gian trong 180 ngày gần nhất (tính đến 05/12/2026), khung giờ 07:00 -> 22:59
    SET @ThoiGian = DATEADD(MINUTE, (@i * 19) % 60,
                    DATEADD(HOUR, 7 + ((@i * 7 + (@i % 5)) % 16),
                    DATEADD(DAY, -(@i % 180), CAST('2026-12-05 00:00:00' AS DATETIME2(0)))));

    SET @PTTT = CASE @i % 4 
        WHEN 0 THEN N'Tiền mặt' 
        WHEN 1 THEN N'Chuyển khoản' 
        WHEN 2 THEN N'Ví điện tử' 
        ELSE N'Thẻ' 
    END;

    INSERT INTO dbo.HoaDon (MaCN, MaNV, MaKH, ThoiGianLap, TongTien, PhuongThucTT, TrangThaiHD)
    VALUES (@MaCN, @MaNV, @MaKH, @ThoiGian, 0, @PTTT, N'Hoàn thành');

    SET @NewHD = SCOPE_IDENTITY();
    SET @SoMon = (@i % 2) + 1; -- Mỗi hóa đơn có 1 hoặc 2 món (~18.000 dòng ChiTietHoaDon)
    SET @j = 1;

    WHILE @j <= @SoMon
    BEGIN
        SET @MaDU = ((@i + @j * 5) % 12) + 1;
        SET @SoLuong = ((@i + @j) % 3) + 1;
        SELECT @Gia = GiaCoBan FROM dbo.DoUong WHERE MaDU = @MaDU;

        -- Cấu trúc JSON đầy đủ 4 nhóm: size, duong, da, topping (khớp giá trong TuyChonPhaChe)
        IF (@i + @j) % 4 = 0
        BEGIN
            SET @JsonOpt = N'{"size":{"ten":"L","gia":5000},"duong":{"ten":"70%","gia":0},"da":{"ten":"Ít đá","gia":0},"topping":[{"ten":"Trân châu đen","gia":8000},{"ten":"Kem cheese mặn","gia":10000}]}';
            SET @TienOpt = 23000; -- 5.000 + 8.000 + 10.000
        END
        ELSE IF (@i + @j) % 4 = 1
        BEGIN
            SET @JsonOpt = N'{"size":{"ten":"M","gia":0},"duong":{"ten":"100%","gia":0},"da":{"ten":"Bình thường","gia":0},"topping":[]}';
            SET @TienOpt = 0;
        END
        ELSE IF (@i + @j) % 4 = 2
        BEGIN
            SET @JsonOpt = N'{"size":{"ten":"L","gia":5000},"duong":{"ten":"50%","gia":0},"da":{"ten":"Đá riêng","gia":0},"topping":[{"ten":"Thạch dừa giòn","gia":6000}]}';
            SET @TienOpt = 11000; -- 5.000 + 6.000
        END
        ELSE
        BEGIN
            SET @JsonOpt = N'{"size":{"ten":"S","gia":0},"duong":{"ten":"30%","gia":0},"da":{"ten":"Ít đá","gia":0},"topping":[]}';
            SET @TienOpt = 0;
        END;

        INSERT INTO dbo.ChiTietHoaDon (MaHD, MaDU, SoLuong, DonGiaCoBan, TuyChonJSON, TienTuyChon)
        VALUES (@NewHD, @MaDU, @SoLuong, @Gia, @JsonOpt, @TienOpt);

        SET @j += 1;
    END;

    SET @i += 1;
END;

-- Cập nhật TongTien chính xác cho toàn bộ 12.000 hóa đơn
UPDATE hd
SET hd.TongTien = sub.TongMon
FROM dbo.HoaDon hd
JOIN (
    SELECT MaHD, SUM(ThanhTien) AS TongMon
    FROM dbo.ChiTietHoaDon
    GROUP BY MaHD
) sub ON hd.MaHD = sub.MaHD;

-- Khấu trừ tồn kho tổng hợp cho toàn bộ 12.000 hóa đơn (gồm công thức theo Size + Topping JSON)
;WITH NguyenLieuDaDung AS (
    SELECT 
        hd.MaCN,
        ct.MaNL,
        SUM(
            i.SoLuong * ct.DinhLuongChuan * CASE JSON_VALUE(i.TuyChonJSON, '$.size.ten')
                WHEN 'S' THEN 0.8
                WHEN 'L' THEN 1.3
                ELSE 1.0
            END
        ) AS TongLuong
    FROM dbo.ChiTietHoaDon i
    JOIN dbo.HoaDon hd ON i.MaHD = hd.MaHD
    JOIN dbo.CongThucPhaChe ct ON i.MaDU = ct.MaDU
    WHERE hd.TrangThaiHD = N'Hoàn thành'
    GROUP BY hd.MaCN, ct.MaNL

    UNION ALL

    SELECT 
        hd.MaCN,
        tc.MaNL,
        SUM(i.SoLuong * tc.DinhLuongTieuHao) AS TongLuong
    FROM dbo.ChiTietHoaDon i
    JOIN dbo.HoaDon hd ON i.MaHD = hd.MaHD
    CROSS APPLY OPENJSON(i.TuyChonJSON, '$.topping') tp
    JOIN dbo.TuyChonPhaChe tc 
        ON JSON_VALUE(tp.value, '$.ten') = tc.TenTuyChon 
        AND tc.LoaiTuyChon = N'Topping'
    WHERE hd.TrangThaiHD = N'Hoàn thành'
      AND tc.MaNL IS NOT NULL
    GROUP BY hd.MaCN, tc.MaNL
),
TongHopTieuHao AS (
    SELECT MaCN, MaNL, SUM(TongLuong) AS TongTieuHao
    FROM NguyenLieuDaDung
    GROUP BY MaCN, MaNL
)
UPDATE tk
SET tk.SoLuongTon = tk.SoLuongTon - th.TongTieuHao
FROM dbo.TonKhoQuay tk
JOIN TongHopTieuHao th ON tk.MaCN = th.MaCN AND tk.MaNL = th.MaNL;

-- Bật lại Trigger để sẵn sàng chạy giao dịch bán hàng & kiểm tra hết nguyên liệu trực tiếp
ENABLE TRIGGER dbo.TRG_ChiTietHoaDon_TruTonKho ON dbo.ChiTietHoaDon;
GO

-- =========================================================================
-- 5. KIỂM TRA SỐ LƯỢNG DÒNG DỮ LIỆU ĐÃ SINH TRÊN TẤT CẢ CÁC BẢNG
-- =========================================================================
SELECT 'ChiNhanh'       AS TenBang, COUNT(*) AS SoDong FROM dbo.ChiNhanh       UNION ALL
SELECT 'NhanVien'       AS TenBang, COUNT(*) AS SoDong FROM dbo.NhanVien       UNION ALL
SELECT 'DanhMuc'        AS TenBang, COUNT(*) AS SoDong FROM dbo.DanhMuc        UNION ALL
SELECT 'DoUong'         AS TenBang, COUNT(*) AS SoDong FROM dbo.DoUong         UNION ALL
SELECT 'DoUong_History' AS TenBang, COUNT(*) AS SoDong FROM dbo.DoUong_History UNION ALL
SELECT 'NguyenLieu'     AS TenBang, COUNT(*) AS SoDong FROM dbo.NguyenLieu     UNION ALL
SELECT 'TuyChonPhaChe'  AS TenBang, COUNT(*) AS SoDong FROM dbo.TuyChonPhaChe  UNION ALL
SELECT 'CongThucPhaChe' AS TenBang, COUNT(*) AS SoDong FROM dbo.CongThucPhaChe UNION ALL
SELECT 'TonKhoQuay'     AS TenBang, COUNT(*) AS SoDong FROM dbo.TonKhoQuay     UNION ALL
SELECT 'KhachHang'      AS TenBang, COUNT(*) AS SoDong FROM dbo.KhachHang      UNION ALL
SELECT 'HoaDon'         AS TenBang, COUNT(*) AS SoDong FROM dbo.HoaDon         UNION ALL
SELECT 'ChiTietHoaDon'  AS TenBang, COUNT(*) AS SoDong FROM dbo.ChiTietHoaDon;
GO