USE QuanLyDoUongDB;
GO

-- =========================================================================
-- 1. BÁO CÁO DOANH THU THEO KHUNG GIỜ VÀ NGÀY TRONG TUẦN (DÙNG PIVOT)
-- Mục đích: Giúp quản lý nắm bắt khung giờ cao điểm từng thứ để xếp ca Barista
-- =========================================================================
WITH DoanhThuKhungGio AS (
    SELECT 
        CASE DATEPART(HOUR, ThoiGianLap)
            WHEN 7  THEN N'1. 07h - 09h (Sáng sớm)'
            WHEN 8  THEN N'1. 07h - 09h (Sáng sớm)'
            WHEN 9  THEN N'2. 09h - 11h (Sáng muộn)'
            WHEN 10 THEN N'2. 09h - 11h (Sáng muộn)'
            WHEN 11 THEN N'3. 11h - 14h (Cao điểm trưa)'
            WHEN 12 THEN N'3. 11h - 14h (Cao điểm trưa)'
            WHEN 13 THEN N'3. 11h - 14h (Cao điểm trưa)'
            WHEN 14 THEN N'4. 14h - 17h (Buổi chiều)'
            WHEN 15 THEN N'4. 14h - 17h (Buổi chiều)'
            WHEN 16 THEN N'4. 14h - 17h (Buổi chiều)'
            WHEN 17 THEN N'5. 17h - 20h (Cao điểm tối)'
            WHEN 18 THEN N'5. 17h - 20h (Cao điểm tối)'
            WHEN 19 THEN N'5. 17h - 20h (Cao điểm tối)'
            ELSE         N'6. 20h - 23h (Tối muộn)'
        END AS KhungGio,
        -- Tính thứ chuẩn từ mốc 1900-01-01 (Thứ 2) để không phụ thuộc cấu hình DATEFIRST của máy
        DATEDIFF(DAY, '19000101', ThoiGianLap) % 7 AS ThuTrongTuan,
        TongTien
    FROM dbo.HoaDon
    WHERE TrangThaiHD = N'Hoàn thành'
)
SELECT 
    KhungGio,
    ISNULL([0], 0) AS [Thứ 2],
    ISNULL([1], 0) AS [Thứ 3],
    ISNULL([2], 0) AS [Thứ 4],
    ISNULL([3], 0) AS [Thứ 5],
    ISNULL([4], 0) AS [Thứ 6],
    ISNULL([5], 0) AS [Thứ 7],
    ISNULL([6], 0) AS [Chủ Nhật],
    (ISNULL([0], 0) + ISNULL([1], 0) + ISNULL([2], 0) + ISNULL([3], 0) + 
     ISNULL([4], 0) + ISNULL([5], 0) + ISNULL([6], 0)) AS [Tổng Doanh Thu]
FROM DoanhThuKhungGio
PIVOT (
    SUM(TongTien)
    FOR ThuTrongTuan IN ([0], [1], [2], [3], [4], [5], [6])
) AS pvt
ORDER BY KhungGio;
GO

-- =========================================================================
-- 2. BÁO CÁO MÓN BÁN CHẠY NHẤT MỖI CHI NHÁNH (DÙNG WINDOW FUNCTION)
-- Mục đích: Xếp hạng sức tiêu thụ từng món theo từng chi nhánh (PARTITION BY MaCN)
-- =========================================================================
WITH XepHangMonChiNhanh AS (
    SELECT 
        cn.MaCN,
        cn.TenCN,
        du.TenDU,
        dm.TenDM AS DanhMuc,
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
    WHERE hd.TrangThaiHD = N'Hoàn thành'
    GROUP BY cn.MaCN, cn.TenCN, du.MaDU, du.TenDU, dm.TenDM
)
SELECT 
    TenCN AS [Chi Nhánh],
    ThuHang AS [Hạng],
    TenDU AS [Món Bán Chạy Nhất],
    DanhMuc AS [Danh Mục],
    TongLyBanRa AS [Tổng Số Ly Bán],
    DoanhThuMon AS [Doanh Thu (VNĐ)]
FROM XepHangMonChiNhanh
WHERE ThuHang = 1 -- Có thể đổi thành (WHERE ThuHang <= 3) nếu muốn xem Top 3 mỗi chi nhánh
ORDER BY MaCN, ThuHang;
GO

-- =========================================================================
-- 3. TRUY VẤN KHAI THÁC DỮ LIỆU TÙY CHỌN JSON (SIZE & TOPPING PHỔ BIẾN)
-- Mục đích: Chứng minh khả năng truy vấn cấu trúc JSON (JSON_VALUE & OPENJSON)
-- =========================================================================
-- 3A. Thống kê tỷ lệ chọn Size (S, M, L) từ cột TuyChonJSON
SELECT 
    JSON_VALUE(TuyChonJSON, '$.size.ten') AS KichCoLy,
    COUNT(*) AS SoDongChiTiet,
    SUM(SoLuong) AS TongSoLy,
    SUM(ThanhTien) AS TongDoanhThu
FROM dbo.ChiTietHoaDon
GROUP BY JSON_VALUE(TuyChonJSON, '$.size.ten')
ORDER BY TongSoLy DESC;

-- 3B. Thống kê các loại Topping được gọi thêm nhiều nhất từ mảng $.topping trong JSON
SELECT 
    JSON_VALUE(tp.value, '$.ten') AS TenTopping,
    SUM(ct.SoLuong) AS SoLuotGoiThem,
    SUM(ct.SoLuong * TRY_CAST(JSON_VALUE(tp.value, '$.gia') AS DECIMAL(10,2))) AS DoanhThuTopping
FROM dbo.ChiTietHoaDon ct
CROSS APPLY OPENJSON(ct.TuyChonJSON, '$.topping') tp
GROUP BY JSON_VALUE(tp.value, '$.ten')
ORDER BY SoLuotGoiThem DESC;
GO

-- =========================================================================
-- 4. TRUY VẤN LỊCH SỬ BIẾN ĐỘNG GIÁ TỪ BẢNG TEMPORAL (FOR SYSTEM_TIME ALL)
-- Mục đích: Xem lại giá cũ và thời điểm điều chỉnh giá của các món đồ uống
-- =========================================================================
SELECT 
    MaDU,
    TenDU,
    GiaCoBan,
    ValidFrom AS HieuLucTu_UTC,
    ValidTo   AS HieuLucDen_UTC,
    CASE 
        WHEN ValidTo = '9999-12-31 23:59:59.9999999' THEN N'Giá hiện hành'
        ELSE N'Giá lịch sử (Đã thay đổi)'
    END AS TrangThaiGia
FROM dbo.DoUong FOR SYSTEM_TIME ALL
WHERE MaDU IN (1, 4, 7)
ORDER BY MaDU, ValidFrom;
GO

-- =========================================================================
-- 5. DEMO GIAO DỊCH BÁN HÀNG & TRIGGER TRỪ TỒN KHO THEO CÔNG THỨC
-- =========================================================================

-- BƯỚC 5.1: Kiểm tra tồn kho nguyên liệu liên quan đến món "Trà Sữa Truyền Thống" (MaDU = 1) tại Chi nhánh 1
-- Công thức MaDU = 1 (Size M): Hồng trà (10g), Bột sữa béo (25g), Đường nước (20ml) + Topping Trân châu đen (30g)
SELECT tk.MaCN, nl.MaNL, nl.TenNL, tk.SoLuongTon, nl.DonViTinh
FROM dbo.TonKhoQuay tk
JOIN dbo.NguyenLieu nl ON tk.MaNL = nl.MaNL
WHERE tk.MaCN = 1 AND tk.MaNL IN (1, 4, 11, 12);

-- BƯỚC 5.2: Bán thành công 2 ly "Trà Sữa Truyền Thống" Size L + Trân châu đen tại Chi nhánh 1
-- Hệ số Size L = 1.3 => Tiêu hao dự kiến:
--   + Hồng trà khô:  2 * 10 * 1.3 = 26 (gram)
--   + Bột sữa béo:   2 * 25 * 1.3 = 65 (gram)
--   + Đường nước:    2 * 20 * 1.3 = 52 (ml)
--   + Trân châu đen: 2 * 30       = 60 (gram)
-- Thành tiền dự kiến: 2 * (38.000 giá gốc + 5.000 size L + 8.000 trân châu) = 102.000 VNĐ
EXEC dbo.SP_TaoDonBanHang
    @MaCN = 1,
    @MaNV = 3,
    @MaKH = 1,
    @PhuongThucTT = N'Chuyển khoản',
    @DanhSachMonJSON = N'[
        {
            "MaDU": 1,
            "SoLuong": 2,
            "TuyChon": {
                "size": {"ten": "L", "gia": 5000},
                "duong": {"ten": "70%", "gia": 0},
                "da": {"ten": "Ít đá", "gia": 0},
                "topping": [{"ten": "Trân châu đen", "gia": 8000}]
            }
        }
    ]';

-- Kiểm tra lại tồn kho tại Chi nhánh 1 sau khi bán (đã giảm đúng định lượng trên)
SELECT tk.MaCN, nl.MaNL, nl.TenNL, tk.SoLuongTon, nl.DonViTinh
FROM dbo.TonKhoQuay tk
JOIN dbo.NguyenLieu nl ON tk.MaNL = nl.MaNL
WHERE tk.MaCN = 1 AND tk.MaNL IN (1, 4, 11, 12);

-- BƯỚC 5.3: Kiểm thử tình huống HẾT NGUYÊN LIỆU (Đặt 999.999 ly vượt tồn kho)
-- Kỳ vọng: Trigger phát hiện thiếu nguyên liệu -> Báo lỗi chỉ đích danh nguyên liệu thiếu -> Giao dịch ROLLBACK toàn bộ
BEGIN TRY
    EXEC dbo.SP_TaoDonBanHang
        @MaCN = 1,
        @MaNV = 3,
        @MaKH = 1,
        @PhuongThucTT = N'Tiền mặt',
        @DanhSachMonJSON = N'[
            {
                "MaDU": 1,
                "SoLuong": 999999,
                "TuyChon": {
                    "size": {"ten": "L", "gia": 5000},
                    "duong": {"ten": "100%", "gia": 0},
                    "da": {"ten": "Bình thường", "gia": 0},
                    "topping": []
                }
            }
        ]';
END TRY
BEGIN CATCH
    SELECT 
        ERROR_NUMBER() AS MaLoi,
        ERROR_MESSAGE() AS ThongBaoTuHeThong,
        N'Giao dịch đã được ROLLBACK an toàn, không tạo hóa đơn rác và không làm âm kho!' AS KetQuaKiemThu;
END CATCH;
GO