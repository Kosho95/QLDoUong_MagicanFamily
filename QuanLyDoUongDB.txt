USE master;
GO

-- =========================================================================
-- 0. ĐẢM BẢO CHẠY LẠI ĐƯỢC TỪ ĐẦU (XÓA CSDL CŨ NẾU ĐÃ TỒN TẠI)
-- =========================================================================
IF DB_ID(N'QuanLyDoUongDB') IS NOT NULL
BEGIN
    ALTER DATABASE QuanLyDoUongDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE QuanLyDoUongDB;
END;
GO

CREATE DATABASE QuanLyDoUongDB;
GO

USE QuanLyDoUongDB;
GO

-- =========================================================================
-- 1. CỤM 1: CỬA HÀNG & NHÂN SỰ QUẦY (2 BẢNG)
-- =========================================================================

-- Bảng 1: Chi nhánh
CREATE TABLE dbo.ChiNhanh (
    MaCN        INT IDENTITY(1,1) NOT NULL,
    TenCN       NVARCHAR(100) NOT NULL,
    DiaChi      NVARCHAR(255) NOT NULL,
    SoDienThoai VARCHAR(15) NOT NULL,
    TrangThai   BIT NOT NULL CONSTRAINT DF_ChiNhanh_TrangThai DEFAULT (1),
    CONSTRAINT PK_ChiNhanh PRIMARY KEY (MaCN),
    CONSTRAINT UQ_ChiNhanh_TenCN UNIQUE (TenCN)
);

-- Bảng 2: Nhân viên (Quản lý, Barista pha chế, Thu ngân)
CREATE TABLE dbo.NhanVien (
    MaNV       INT IDENTITY(1,1) NOT NULL,
    MaCN       INT NOT NULL,
    HoTen      NVARCHAR(100) NOT NULL,
    ViTri      NVARCHAR(50) NOT NULL,
    CaLamViec  NVARCHAR(30) NOT NULL,
    LuongCoBan DECIMAL(12,2) NOT NULL,
    CONSTRAINT PK_NhanVien PRIMARY KEY (MaNV),
    CONSTRAINT FK_NhanVien_ChiNhanh FOREIGN KEY (MaCN) REFERENCES dbo.ChiNhanh(MaCN),
    CONSTRAINT CK_NhanVien_ViTri CHECK (ViTri IN (N'Quản lý', N'Barista', N'Thu ngân')),
    CONSTRAINT CK_NhanVien_CaLamViec CHECK (CaLamViec IN (N'Sáng', N'Chiều', N'Tối')),
    CONSTRAINT CK_NhanVien_Luong CHECK (LuongCoBan > 0)
);

-- =========================================================================
-- 2. CỤM 2: THỰC ĐƠN, TÙY CHỌN & CÔNG THỨC PHA CHẾ (6 BẢNG - CÓ TEMPORAL)
-- =========================================================================

-- Bảng 3: Danh mục đồ uống
CREATE TABLE dbo.DanhMuc (
    MaDM  INT IDENTITY(1,1) NOT NULL,
    TenDM NVARCHAR(100) NOT NULL,
    MoTa  NVARCHAR(255) NULL,
    CONSTRAINT PK_DanhMuc PRIMARY KEY (MaDM),
    CONSTRAINT UQ_DanhMuc_TenDM UNIQUE (TenDM)
);

-- Bảng 4: Đồ uống (TEMPORAL TABLE - Theo dõi lịch sử biến động giá bán)
CREATE TABLE dbo.DoUong (
    MaDU         INT IDENTITY(1,1) NOT NULL,
    MaDM         INT NOT NULL,
    TenDU        NVARCHAR(120) NOT NULL,
    GiaCoBan     DECIMAL(10,2) NOT NULL,
    TrangThaiBan BIT NOT NULL CONSTRAINT DF_DoUong_TrangThai DEFAULT (1),
    ValidFrom    DATETIME2 GENERATED ALWAYS AS ROW START HIDDEN NOT NULL
                 CONSTRAINT DF_DoUong_ValidFrom DEFAULT SYSUTCDATETIME(),
    ValidTo      DATETIME2 GENERATED ALWAYS AS ROW END HIDDEN NOT NULL
                 CONSTRAINT DF_DoUong_ValidTo DEFAULT CONVERT(DATETIME2, '9999-12-31 23:59:59.9999999'),
    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo),
    CONSTRAINT PK_DoUong PRIMARY KEY (MaDU),
    CONSTRAINT FK_DoUong_DanhMuc FOREIGN KEY (MaDM) REFERENCES dbo.DanhMuc(MaDM),
    CONSTRAINT UQ_DoUong_TenDU UNIQUE (TenDU),
    CONSTRAINT CK_DoUong_GiaCoBan CHECK (GiaCoBan >= 0)
)
WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.DoUong_History));

-- Bảng 5: Nguyên liệu pha chế
CREATE TABLE dbo.NguyenLieu (
    MaNL      INT IDENTITY(1,1) NOT NULL,
    TenNL     NVARCHAR(100) NOT NULL,
    DonViTinh NVARCHAR(20) NOT NULL, -- gram, ml
    CONSTRAINT PK_NguyenLieu PRIMARY KEY (MaNL),
    CONSTRAINT UQ_NguyenLieu_TenNL UNIQUE (TenNL)
);

-- Bảng 6: Danh mục tùy chọn pha chế (Size, Đường, Đá, Topping & giá cộng thêm)
CREATE TABLE dbo.TuyChonPhaChe (
    MaTC             INT IDENTITY(1,1) NOT NULL,
    MaNL             INT NULL, -- Gắn với nguyên liệu kho nếu là Topping
    LoaiTuyChon      NVARCHAR(30) NOT NULL,
    TenTuyChon       NVARCHAR(80) NOT NULL,
    GiaCongThem      DECIMAL(10,2) NOT NULL CONSTRAINT DF_TuyChon_Gia DEFAULT (0),
    DinhLuongTieuHao DECIMAL(10,2) NOT NULL CONSTRAINT DF_TuyChon_DinhLuong DEFAULT (0),
    CONSTRAINT PK_TuyChonPhaChe PRIMARY KEY (MaTC),
    CONSTRAINT FK_TuyChon_NguyenLieu FOREIGN KEY (MaNL) REFERENCES dbo.NguyenLieu(MaNL),
    CONSTRAINT UQ_TuyChon_Loai_Ten UNIQUE (LoaiTuyChon, TenTuyChon),
    CONSTRAINT CK_TuyChon_Loai CHECK (LoaiTuyChon IN (N'Size', N'Đường', N'Đá', N'Topping')),
    CONSTRAINT CK_TuyChon_Gia CHECK (GiaCongThem >= 0),
    CONSTRAINT CK_TuyChon_DinhLuong CHECK (DinhLuongTieuHao >= 0)
);

-- Bảng 7: Công thức pha chế (Định lượng chuẩn cho 1 ly Size M)
CREATE TABLE dbo.CongThucPhaChe (
    MaDU           INT NOT NULL,
    MaNL           INT NOT NULL,
    DinhLuongChuan DECIMAL(10,2) NOT NULL,
    GhiChuPhaChe   NVARCHAR(200) NULL,
    CONSTRAINT PK_CongThucPhaChe PRIMARY KEY (MaDU, MaNL),
    CONSTRAINT FK_CongThuc_DoUong FOREIGN KEY (MaDU) REFERENCES dbo.DoUong(MaDU),
    CONSTRAINT FK_CongThuc_NguyenLieu FOREIGN KEY (MaNL) REFERENCES dbo.NguyenLieu(MaNL),
    CONSTRAINT CK_CongThuc_DinhLuong CHECK (DinhLuongChuan > 0)
);

-- Bảng 8: Tồn kho nguyên liệu tại quầy của từng chi nhánh
CREATE TABLE dbo.TonKhoQuay (
    MaCN       INT NOT NULL,
    MaNL       INT NOT NULL,
    SoLuongTon DECIMAL(12,2) NOT NULL CONSTRAINT DF_TonKho_SoLuong DEFAULT (0),
    MucCanhBao DECIMAL(12,2) NOT NULL CONSTRAINT DF_TonKho_CanhBao DEFAULT (500),
    CONSTRAINT PK_TonKhoQuay PRIMARY KEY (MaCN, MaNL),
    CONSTRAINT FK_TonKho_ChiNhanh FOREIGN KEY (MaCN) REFERENCES dbo.ChiNhanh(MaCN),
    CONSTRAINT FK_TonKho_NguyenLieu FOREIGN KEY (MaNL) REFERENCES dbo.NguyenLieu(MaNL),
    CONSTRAINT CK_TonKho_SoLuong CHECK (SoLuongTon >= 0),
    CONSTRAINT CK_TonKho_CanhBao CHECK (MucCanhBao >= 0)
);

-- =========================================================================
-- 3. CỤM 3: BÁN HÀNG & KHÁCH HÀNG (3 BẢNG)
-- =========================================================================

-- Bảng 9: Khách hàng thành viên
CREATE TABLE dbo.KhachHang (
    MaKH          INT IDENTITY(1,1) NOT NULL,
    HoTen         NVARCHAR(100) NOT NULL,
    SoDienThoai   VARCHAR(15) NULL,
    DiemTichLuy   INT NOT NULL CONSTRAINT DF_KhachHang_Diem DEFAULT (0),
    HangThanhVien NVARCHAR(20) NOT NULL CONSTRAINT DF_KhachHang_Hang DEFAULT (N'Thường'),
    CONSTRAINT PK_KhachHang PRIMARY KEY (MaKH),
    CONSTRAINT CK_KhachHang_Diem CHECK (DiemTichLuy >= 0),
    CONSTRAINT CK_KhachHang_Hang CHECK (HangThanhVien IN (N'Thường', N'Bạc', N'Vàng', N'Kim Cương'))
);

-- Bảng 10: Hóa đơn bán hàng (Bảng giao dịch chính > 10.000 dòng)
CREATE TABLE dbo.HoaDon (
    MaHD         INT IDENTITY(1,1) NOT NULL,
    MaCN         INT NOT NULL,
    MaNV         INT NOT NULL,
    MaKH         INT NULL, -- Cho phép NULL với khách vãng lai
    ThoiGianLap  DATETIME2(0) NOT NULL CONSTRAINT DF_HoaDon_ThoiGian DEFAULT (SYSDATETIME()),
    TongTien     DECIMAL(12,2) NOT NULL CONSTRAINT DF_HoaDon_TongTien DEFAULT (0),
    PhuongThucTT NVARCHAR(30) NOT NULL CONSTRAINT DF_HoaDon_PTTT DEFAULT (N'Tiền mặt'),
    TrangThaiHD  NVARCHAR(30) NOT NULL CONSTRAINT DF_HoaDon_TrangThai DEFAULT (N'Hoàn thành'),
    CONSTRAINT PK_HoaDon PRIMARY KEY (MaHD),
    CONSTRAINT FK_HoaDon_ChiNhanh FOREIGN KEY (MaCN) REFERENCES dbo.ChiNhanh(MaCN),
    CONSTRAINT FK_HoaDon_NhanVien FOREIGN KEY (MaNV) REFERENCES dbo.NhanVien(MaNV),
    CONSTRAINT FK_HoaDon_KhachHang FOREIGN KEY (MaKH) REFERENCES dbo.KhachHang(MaKH),
    CONSTRAINT CK_HoaDon_TongTien CHECK (TongTien >= 0),
    CONSTRAINT CK_HoaDon_PTTT CHECK (PhuongThucTT IN (N'Tiền mặt', N'Chuyển khoản', N'Ví điện tử', N'Thẻ')),
    CONSTRAINT CK_HoaDon_TrangThai CHECK (TrangThaiHD IN (N'Hoàn thành', N'Đã hủy'))
);

-- Bảng 11: Chi tiết hóa đơn (Lưu tùy chọn Size, Đường, Đá, Topping dưới dạng JSON)
CREATE TABLE dbo.ChiTietHoaDon (
    MaCTHD      INT IDENTITY(1,1) NOT NULL,
    MaHD        INT NOT NULL,
    MaDU        INT NOT NULL,
    SoLuong     INT NOT NULL,
    DonGiaCoBan DECIMAL(10,2) NOT NULL,
    TuyChonJSON NVARCHAR(MAX) NULL,
    TienTuyChon DECIMAL(10,2) NOT NULL CONSTRAINT DF_CTHD_TienTuyChon DEFAULT (0),
    ThanhTien   AS (CAST(SoLuong * (DonGiaCoBan + TienTuyChon) AS DECIMAL(12,2))) PERSISTED,
    CONSTRAINT PK_ChiTietHoaDon PRIMARY KEY (MaCTHD),
    CONSTRAINT FK_CTHD_HoaDon FOREIGN KEY (MaHD) REFERENCES dbo.HoaDon(MaHD) ON DELETE CASCADE,
    CONSTRAINT FK_CTHD_DoUong FOREIGN KEY (MaDU) REFERENCES dbo.DoUong(MaDU),
    CONSTRAINT CK_CTHD_SoLuong CHECK (SoLuong > 0),
    CONSTRAINT CK_CTHD_DonGia CHECK (DonGiaCoBan >= 0),
    CONSTRAINT CK_CTHD_TienTuyChon CHECK (TienTuyChon >= 0),
    CONSTRAINT CK_CTHD_ValidJSON CHECK (TuyChonJSON IS NULL OR ISJSON(TuyChonJSON) = 1)
);
GO
-- Bảng 12: Nhà cung cấp nguyên liệu
CREATE TABLE dbo.NhaCungCap (
    MaNCC       INT IDENTITY(1,1) NOT NULL,
    TenNCC      NVARCHAR(150) NOT NULL,
    DiaChi      NVARCHAR(255) NOT NULL,
    SoDienThoai VARCHAR(15) NOT NULL,
    Email       VARCHAR(100) NULL,
    TrangThai   BIT NOT NULL CONSTRAINT DF_NhaCungCap_TrangThai DEFAULT (1),
    CONSTRAINT PK_NhaCungCap PRIMARY KEY (MaNCC),
    CONSTRAINT UQ_NhaCungCap_TenNCC UNIQUE (TenNCC)
);

-- Bảng 13: Phiếu nhập kho nguyên liệu tại chi nhánh
CREATE TABLE dbo.PhieuNhapKho (
    MaPN         INT IDENTITY(1,1) NOT NULL,
    MaCN         INT NOT NULL,
    MaNV         INT NOT NULL, -- Quản lý/nhân viên nhận hàng
    MaNCC        INT NOT NULL,
    NgayNhap     DATETIME2(0) NOT NULL CONSTRAINT DF_PhieuNhap_NgayNhap DEFAULT (SYSDATETIME()),
    TongTienNhap DECIMAL(14,2) NOT NULL CONSTRAINT DF_PhieuNhap_TongTien DEFAULT (0),
    GhiChu       NVARCHAR(255) NULL,
    CONSTRAINT PK_PhieuNhapKho PRIMARY KEY (MaPN),
    CONSTRAINT FK_PhieuNhap_ChiNhanh FOREIGN KEY (MaCN) REFERENCES dbo.ChiNhanh(MaCN),
    CONSTRAINT FK_PhieuNhap_NhanVien FOREIGN KEY (MaNV) REFERENCES dbo.NhanVien(MaNV),
    CONSTRAINT FK_PhieuNhap_NhaCungCap FOREIGN KEY (MaNCC) REFERENCES dbo.NhaCungCap(MaNCC),
    CONSTRAINT CK_PhieuNhap_TongTien CHECK (TongTienNhap >= 0)
);

-- Bảng 14: Chi tiết phiếu nhập kho (Thực thể yếu)
CREATE TABLE dbo.ChiTietPhieuNhap (
    MaCTPN        INT IDENTITY(1,1) NOT NULL,
    MaPN          INT NOT NULL,
    MaNL          INT NOT NULL,
    SoLuongNhap   DECIMAL(12,2) NOT NULL,
    DonGiaNhap    DECIMAL(12,2) NOT NULL,
    ThanhTienNhap AS (CAST(SoLuongNhap * DonGiaNhap AS DECIMAL(14,2))) PERSISTED,
    CONSTRAINT PK_ChiTietPhieuNhap PRIMARY KEY (MaCTPN),
    CONSTRAINT FK_CTPN_PhieuNhap FOREIGN KEY (MaPN) REFERENCES dbo.PhieuNhapKho(MaPN) ON DELETE CASCADE,
    CONSTRAINT FK_CTPN_NguyenLieu FOREIGN KEY (MaNL) REFERENCES dbo.NguyenLieu(MaNL),
    CONSTRAINT CK_CTPN_SoLuong CHECK (SoLuongNhap > 0),
    CONSTRAINT CK_CTPN_DonGia CHECK (DonGiaNhap >= 0)
);
GO

-- =========================================================================
-- 4. INDEX HỖ TRỢ TRUY VẤN BÁO CÁO HIỆU NĂNG CAO
-- =========================================================================
CREATE NONCLUSTERED INDEX IX_HoaDon_ThoiGian_ChiNhanh ON dbo.HoaDon(ThoiGianLap, MaCN) INCLUDE (TongTien, TrangThaiHD);
CREATE NONCLUSTERED INDEX IX_CTHD_MaDU ON dbo.ChiTietHoaDon(MaDU) INCLUDE (MaHD, SoLuong, ThanhTien);
GO

-- =========================================================================
-- 5. ĐIỂM NÓNG: TRIGGER TRỪ NGUYÊN LIỆU THEO CÔNG THỨC & CHẶN KHI HẾT HÀNG
-- =========================================================================
CREATE OR ALTER TRIGGER dbo.TRG_ChiTietHoaDon_TruTonKho
ON dbo.ChiTietHoaDon
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- 1. Tính tổng nguyên liệu cần dùng (gồm công thức pha chế theo Size + Topping trong JSON)
    DECLARE @NguyenLieuCanDung TABLE (
        MaCN        INT NOT NULL,
        MaNL        INT NOT NULL,
        TongCanDung DECIMAL(12,2) NOT NULL,
        PRIMARY KEY (MaCN, MaNL)
    );

    WITH NguyenLieuChiTiet AS (
        -- Phần A: Nguyên liệu theo công thức pha chế chuẩn (nhân hệ số Size trong JSON)
        SELECT 
            hd.MaCN,
            ct.MaNL,
            i.SoLuong * ct.DinhLuongChuan * CASE COALESCE(JSON_VALUE(i.TuyChonJSON, '$.size.ten'), JSON_VALUE(i.TuyChonJSON, '$.size'))
                WHEN 'S' THEN 0.8
                WHEN 'L' THEN 1.3
                ELSE 1.0 -- Mặc định Size M
            END AS LuongDung
        FROM inserted i
        JOIN dbo.HoaDon hd ON i.MaHD = hd.MaHD
        JOIN dbo.CongThucPhaChe ct ON i.MaDU = ct.MaDU
        WHERE hd.TrangThaiHD = N'Hoàn thành'

        UNION ALL

        -- Phần B: Nguyên liệu tiêu hao từ các Topping khách chọn thêm trong TuyChonJSON
        SELECT 
            hd.MaCN,
            tc.MaNL,
            i.SoLuong * tc.DinhLuongTieuHao AS LuongDung
        FROM inserted i
        JOIN dbo.HoaDon hd ON i.MaHD = hd.MaHD
        CROSS APPLY OPENJSON(
            CASE WHEN JSON_QUERY(i.TuyChonJSON, '$.topping') IS NOT NULL THEN i.TuyChonJSON END,
            '$.topping'
        ) tp
        JOIN dbo.TuyChonPhaChe tc 
            ON JSON_VALUE(tp.value, '$.ten') = tc.TenTuyChon 
            AND tc.LoaiTuyChon = N'Topping'
        WHERE hd.TrangThaiHD = N'Hoàn thành'
          AND tc.MaNL IS NOT NULL
          AND tc.DinhLuongTieuHao > 0
    )
    INSERT INTO @NguyenLieuCanDung (MaCN, MaNL, TongCanDung)
    SELECT MaCN, MaNL, SUM(LuongDung)
    FROM NguyenLieuChiTiet
    GROUP BY MaCN, MaNL;

    -- 2. Kiểm tra tồn kho tại quầy: Thiếu bất kỳ nguyên liệu nào -> Báo rõ tên & hủy giao dịch
    DECLARE @ThongBaoLoi NVARCHAR(500);

    SELECT TOP 1 
        @ThongBaoLoi = CONCAT(
            N'Lỗi pha chế: Nguyên liệu "', nl.TenNL,
            N'" tại quầy không đủ (Cần: ', CAST(nc.TongCanDung AS VARCHAR(20)),
            N' ', nl.DonViTinh,
            N', Tồn hiện tại: ', CAST(ISNULL(tk.SoLuongTon, 0) AS VARCHAR(20)),
            N' ', nl.DonViTinh, N')!'
        )
    FROM @NguyenLieuCanDung nc
    JOIN dbo.NguyenLieu nl ON nc.MaNL = nl.MaNL
    LEFT JOIN dbo.TonKhoQuay tk ON nc.MaCN = tk.MaCN AND nc.MaNL = tk.MaNL
    WHERE tk.SoLuongTon IS NULL OR tk.SoLuongTon < nc.TongCanDung;

    IF @ThongBaoLoi IS NOT NULL
    BEGIN
        THROW 50001, @ThongBaoLoi, 1;
        RETURN;
    END;

    -- 3. Đủ nguyên liệu -> Tiến hành trừ tồn kho quầy của chi nhánh
    UPDATE tk
    SET tk.SoLuongTon = tk.SoLuongTon - nc.TongCanDung
    FROM dbo.TonKhoQuay tk
    JOIN @NguyenLieuCanDung nc ON tk.MaCN = nc.MaCN AND tk.MaNL = nc.MaNL;

    -- 4. Cập nhật lại TongTien trên bảng HoaDon
    UPDATE hd
    SET hd.TongTien = ISNULL((
        SELECT SUM(cthd.ThanhTien)
        FROM dbo.ChiTietHoaDon cthd
        WHERE cthd.MaHD = hd.MaHD
    ), 0)
    FROM dbo.HoaDon hd
    WHERE hd.MaHD IN (SELECT DISTINCT MaHD FROM inserted);
END;
GO

-- =========================================================================
-- 6. ĐIỂM NÓNG: STORED PROCEDURE GIAO DỊCH BÁN HÀNG (TRANSACTION + JSON)
-- =========================================================================
CREATE OR ALTER PROCEDURE dbo.SP_TaoDonBanHang
    @MaCN            INT,
    @MaNV            INT,
    @MaKH            INT = NULL,
    @PhuongThucTT    NVARCHAR(30),
    @DanhSachMonJSON NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISJSON(@DanhSachMonJSON) = 0
        THROW 50002, N'Lỗi dữ liệu: Danh sách món đặt không đúng định dạng JSON!', 1;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- 1. Tạo hóa đơn tổng
        INSERT INTO dbo.HoaDon (MaCN, MaNV, MaKH, PhuongThucTT, TrangThaiHD)
        VALUES (@MaCN, @MaNV, @MaKH, @PhuongThucTT, N'Hoàn thành');

        DECLARE @NewMaHD INT = SCOPE_IDENTITY();

        -- 2. Chèn từng món từ JSON, tự động cộng tiền phụ thu từ Size và mảng Topping
        INSERT INTO dbo.ChiTietHoaDon (MaHD, MaDU, SoLuong, DonGiaCoBan, TuyChonJSON, TienTuyChon)
        SELECT 
            @NewMaHD,
            j.MaDU,
            j.SoLuong,
            du.GiaCoBan,
            j.TuyChon,
            ISNULL(TRY_CAST(JSON_VALUE(j.TuyChon, '$.size.gia') AS DECIMAL(10,2)), 0)
            + ISNULL((
                SELECT SUM(ISNULL(TRY_CAST(JSON_VALUE(tp.value, '$.gia') AS DECIMAL(10,2)), 0))
                FROM OPENJSON(
                    CASE WHEN JSON_QUERY(j.TuyChon, '$.topping') IS NOT NULL THEN j.TuyChon END,
                    '$.topping'
                ) tp
            ), 0)
        FROM OPENJSON(@DanhSachMonJSON)
        WITH (
            MaDU    INT '$.MaDU',
            SoLuong INT '$.SoLuong',
            TuyChon NVARCHAR(MAX) '$.TuyChon' AS JSON
        ) j
        JOIN dbo.DoUong du ON j.MaDU = du.MaDU;

        -- 3. Cộng điểm tích lũy nếu có khách hàng thành viên (10.000đ = 1 điểm)
        IF @MaKH IS NOT NULL
        BEGIN
            UPDATE dbo.KhachHang
            SET DiemTichLuy = DiemTichLuy + ISNULL((SELECT CAST(TongTien / 10000 AS INT) FROM dbo.HoaDon WHERE MaHD = @NewMaHD), 0)
            WHERE MaKH = @MaKH;
        END;

        COMMIT TRANSACTION;
        SELECT @NewMaHD AS MaHoaDonMoi, N'Bán hàng thành công và đã trừ nguyên liệu theo công thức!' AS ThongBao;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrMsg NVARCHAR(4000) = ERROR_MESSAGE();
        THROW 50003, @ErrMsg, 1;
    END CATCH
END;
GO
-- =========================================================================
-- TRIGGER TỰ ĐỘNG CỘNG TỒN KHO QUẦY & CẬP NHẬT TỔNG TIỀN KHI NHẬP HÀNG
-- =========================================================================
CREATE OR ALTER TRIGGER dbo.TRG_ChiTietPhieuNhap_CongTonKho
ON dbo.ChiTietPhieuNhap
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- 1. Gom tổng số lượng nhập theo từng (MaCN, MaNL)
    ;WITH NhapGomNhom AS (
        SELECT pn.MaCN, i.MaNL, SUM(i.SoLuongNhap) AS TongNhap
        FROM inserted i
        JOIN dbo.PhieuNhapKho pn ON i.MaPN = pn.MaPN
        GROUP BY pn.MaCN, i.MaNL
    )
    MERGE dbo.TonKhoQuay AS target
    USING NhapGomNhom AS source
    ON (target.MaCN = source.MaCN AND target.MaNL = source.MaNL)
    WHEN MATCHED THEN
        UPDATE SET target.SoLuongTon = target.SoLuongTon + source.TongNhap
    WHEN NOT MATCHED THEN
        INSERT (MaCN, MaNL, SoLuongTon, MucCanhBao)
        VALUES (source.MaCN, source.MaNL, source.TongNhap, 1000);

    -- 2. Cập nhật lại TongTienNhap trên bảng PhieuNhapKho
    UPDATE pn
    SET pn.TongTienNhap = ISNULL((
        SELECT SUM(ctpn.ThanhTienNhap)
        FROM dbo.ChiTietPhieuNhap ctpn
        WHERE ctpn.MaPN = pn.MaPN
    ), 0)
    FROM dbo.PhieuNhapKho pn
    WHERE pn.MaPN IN (SELECT DISTINCT MaPN FROM inserted);
END;
GO