-- =========================================================================
-- MIGRATION 02: BỔ SUNG CỘT THỜI GIAN HẸN LẤY, RÀNG BUỘC GIAO HÀNG
-- VÀ CẬP NHẬT STORED PROCEDURE SP_TaoDonBanHang (AN TOÀN, KHÔNG MẤT DỮ LIỆU)
-- =========================================================================
USE QuanLyDoUongDB;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- 1. Đảm bảo bảng dbo.TaiKhoan tồn tại (chỉ tạo nếu chưa có)
IF OBJECT_ID(N'dbo.TaiKhoan', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TaiKhoan (
        MaTK        INT IDENTITY(1,1) NOT NULL,
        TenDangNhap VARCHAR(50) NOT NULL,
        MatKhauHash NVARCHAR(255) NOT NULL,
        VaiTro      NVARCHAR(20) NOT NULL,
        MaNV        INT NULL,
        MaKH        INT NULL,
        TrangThai   BIT NOT NULL CONSTRAINT DF_TaiKhoan_TrangThai DEFAULT (1),
        NgayTao     DATETIME2(0) NOT NULL CONSTRAINT DF_TaiKhoan_NgayTao DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_TaiKhoan PRIMARY KEY (MaTK),
        CONSTRAINT UQ_TaiKhoan_TenDangNhap UNIQUE (TenDangNhap),
        CONSTRAINT FK_TaiKhoan_NhanVien FOREIGN KEY (MaNV) REFERENCES dbo.NhanVien(MaNV),
        CONSTRAINT FK_TaiKhoan_KhachHang FOREIGN KEY (MaKH) REFERENCES dbo.KhachHang(MaKH),
        CONSTRAINT CK_TaiKhoan_VaiTro CHECK (VaiTro IN (N'Admin', N'QuanLy', N'NhanVien', N'KhachHang')),
        CONSTRAINT CK_TaiKhoan_VaiTro_LienKet CHECK (
            (VaiTro = N'KhachHang' AND MaKH IS NOT NULL AND MaNV IS NULL)
            OR (VaiTro IN (N'NhanVien', N'QuanLy') AND MaNV IS NOT NULL AND MaKH IS NULL)
            OR (VaiTro = N'Admin' AND MaKH IS NULL)
        )
    );
END;
GO

-- 2. Bổ sung cột ThoiGianHenLay trên dbo.HoaDon (nếu chưa có)
IF COL_LENGTH(N'dbo.HoaDon', N'ThoiGianHenLay') IS NULL
BEGIN
    ALTER TABLE dbo.HoaDon
    ADD ThoiGianHenLay DATETIME2(0) NULL;
END;
GO

-- 3. Bổ sung CHECK constraint cho phí giao hàng và thông tin bắt buộc khi Giao hàng
IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_HoaDon_PhiGiaoHang' AND parent_object_id = OBJECT_ID(N'dbo.HoaDon')
)
BEGIN
    ALTER TABLE dbo.HoaDon
    ADD CONSTRAINT CK_HoaDon_PhiGiaoHang CHECK (PhiGiaoHang >= 0);
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_HoaDon_ThongTinGiao' AND parent_object_id = OBJECT_ID(N'dbo.HoaDon')
)
BEGIN
    ALTER TABLE dbo.HoaDon
    ADD CONSTRAINT CK_HoaDon_ThongTinGiao CHECK (
        HinhThucNhanHang <> N'Giao hàng'
        OR (
            DiaChiGiaoHang IS NOT NULL AND LEN(LTRIM(RTRIM(DiaChiGiaoHang))) > 0
            AND SDTNguoiNhan IS NOT NULL AND LEN(LTRIM(RTRIM(SDTNguoiNhan))) > 0
        )
    );
END;
GO

-- 4. Index hỗ trợ hàng đợi đơn theo chi nhánh + hình thức nhận + tra cứu đơn gần nhất của khách
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_HoaDon_MaKH_HinhThuc' AND object_id = OBJECT_ID(N'dbo.HoaDon')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_HoaDon_MaKH_HinhThuc
    ON dbo.HoaDon(MaKH, HinhThucNhanHang, MaHD DESC)
    INCLUDE (DiaChiGiaoHang, SDTNguoiNhan, MaCN);
END;
GO

-- 5. Cập nhật SP_TaoDonBanHang bổ sung tham số mặc định cho đa hình thức nhận hàng
-- Giữ nguyên tương thích ngược khi gọi với 5 tham số cũ!
CREATE OR ALTER PROCEDURE dbo.SP_TaoDonBanHang
    @MaCN             INT,
    @MaNV             INT,
    @MaKH             INT = NULL,
    @PhuongThucTT     NVARCHAR(30),
    @DanhSachMonJSON  NVARCHAR(MAX),
    @HinhThucNhanHang NVARCHAR(20) = N'Tại quầy',
    @DiaChiGiaoHang   NVARCHAR(255) = NULL,
    @SDTNguoiNhan     VARCHAR(15) = NULL,
    @PhiGiaoHang      DECIMAL(10,2) = 0,
    @GhiChuDonHang    NVARCHAR(255) = NULL,
    @ThoiGianHenLay   DATETIME2(0) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @DanhSachMonJSON IS NULL OR ISJSON(@DanhSachMonJSON) = 0
        THROW 50002, N'Lỗi dữ liệu: Danh sách món đặt không đúng định dạng JSON!', 1;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- 1. Tạo hóa đơn tổng kèm thông tin nhận hàng / giao hàng
        INSERT INTO dbo.HoaDon (
            MaCN, MaNV, MaKH, PhuongThucTT, TrangThaiHD,
            HinhThucNhanHang, DiaChiGiaoHang, SDTNguoiNhan,
            PhiGiaoHang, GhiChuDonHang, ThoiGianHenLay
        )
        VALUES (
            @MaCN, @MaNV, @MaKH, @PhuongThucTT, N'Hoàn thành',
            ISNULL(@HinhThucNhanHang, N'Tại quầy'),
            @DiaChiGiaoHang,
            @SDTNguoiNhan,
            ISNULL(@PhiGiaoHang, 0),
            @GhiChuDonHang,
            @ThoiGianHenLay
        );

        DECLARE @NewMaHD INT = SCOPE_IDENTITY();

        -- 2. Chèn từng món từ JSON (Trigger TRG_ChiTietHoaDon_TruTonKho sẽ trừ kho & tính tiền đồ uống)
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

        -- 3. Cộng thêm phí giao hàng vào TongTien của hóa đơn (Trigger chỉ cộng tổng ThanhTien đồ uống)
        IF ISNULL(@PhiGiaoHang, 0) > 0
        BEGIN
            UPDATE dbo.HoaDon
            SET TongTien = TongTien + @PhiGiaoHang
            WHERE MaHD = @NewMaHD;
        END;

        -- 4. Cộng điểm tích lũy nếu có khách hàng thành viên (10.000đ = 1 điểm)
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
