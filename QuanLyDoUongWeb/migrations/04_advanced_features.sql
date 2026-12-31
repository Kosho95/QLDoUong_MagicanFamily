-- =========================================================================
-- MIGRATION 04B: 5 TÍNH NĂNG NÂNG CAO (IDEMPOTENT, KHÔNG MẤT DỮ LIỆU CŨ)
--   1. Mở rộng CK_HoaDon_TrangThai hỗ trợ đơn online nhiều bước:
--      Chờ xác nhận -> Đang pha chế -> Đang giao -> Hoàn thành / Đã hủy
--   2. Cập nhật TRG_ChiTietHoaDon_TruTonKho: trừ kho đúng 1 lần khi INSERT
--      cho mọi đơn hợp lệ (TrangThaiHD <> N'Đã hủy'), KHÔNG trừ lặp khi đổi bước
--   3. Cập nhật SP_TaoDonBanHang: hỗ trợ @TrangThaiBanDau + chặn chi nhánh khóa
--   4. Trigger TRG_KhachHang_CapNhatHang: tự nâng HangThanhVien khi đổi điểm
--   5. Tạo bảng dbo.RefreshTokens & dbo.PasswordResetTokens (chỉ lưu hash)
-- Chạy bằng:
--   sqlcmd -S KOSHO -U sa -P <pass> -d QuanLyDoUongDB -C -I -f 65001 -b -i 04_advanced_features.sql
-- =========================================================================
USE QuanLyDoUongDB;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- 1. Mở rộng CHECK constraint CK_HoaDon_TrangThai trên dbo.HoaDon
IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_HoaDon_TrangThai' AND parent_object_id = OBJECT_ID(N'dbo.HoaDon')
)
BEGIN
    ALTER TABLE dbo.HoaDon DROP CONSTRAINT CK_HoaDon_TrangThai;
END;
GO

ALTER TABLE dbo.HoaDon
ADD CONSTRAINT CK_HoaDon_TrangThai CHECK (
    TrangThaiHD IN (N'Chờ xác nhận', N'Đang pha chế', N'Đang giao', N'Hoàn thành', N'Đã hủy')
);
GO

-- 2. Cập nhật Trigger TRG_ChiTietHoaDon_TruTonKho
--    Lưu ý: Trigger chỉ bắt AFTER INSERT trên dbo.ChiTietHoaDon.
--    Khi chuyển bước trạng thái (UPDATE dbo.HoaDon.TrangThaiHD), Trigger này KHÔNG chạy lại
--    => đảm bảo tồn kho chỉ bị trừ DUY NHẤT 1 LẦN khi tạo đơn!
CREATE OR ALTER TRIGGER dbo.TRG_ChiTietHoaDon_TruTonKho
ON dbo.ChiTietHoaDon
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @NguyenLieuCanDung TABLE (
        MaCN        INT NOT NULL,
        MaNL        INT NOT NULL,
        TongCanDung DECIMAL(12,2) NOT NULL,
        PRIMARY KEY (MaCN, MaNL)
    );

    WITH NguyenLieuChiTiet AS (
        SELECT
            hd.MaCN,
            ct.MaNL,
            i.SoLuong * ct.DinhLuongChuan * CASE COALESCE(JSON_VALUE(i.TuyChonJSON, '$.size.ten'), JSON_VALUE(i.TuyChonJSON, '$.size'))
                WHEN 'S' THEN 0.8
                WHEN 'L' THEN 1.3
                ELSE 1.0
            END AS LuongDung
        FROM inserted i
        JOIN dbo.HoaDon hd ON i.MaHD = hd.MaHD
        JOIN dbo.CongThucPhaChe ct ON i.MaDU = ct.MaDU
        WHERE hd.TrangThaiHD <> N'Đã hủy'

        UNION ALL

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
        WHERE hd.TrangThaiHD <> N'Đã hủy'
          AND tc.MaNL IS NOT NULL
          AND tc.DinhLuongTieuHao > 0
    )
    INSERT INTO @NguyenLieuCanDung (MaCN, MaNL, TongCanDung)
    SELECT MaCN, MaNL, SUM(LuongDung)
    FROM NguyenLieuChiTiet
    GROUP BY MaCN, MaNL;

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

    UPDATE tk
    SET tk.SoLuongTon = tk.SoLuongTon - nc.TongCanDung
    FROM dbo.TonKhoQuay tk
    JOIN @NguyenLieuCanDung nc ON tk.MaCN = nc.MaCN AND tk.MaNL = nc.MaNL;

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

-- 3. Trigger tự động tính & nâng HangThanhVien khi DiemTichLuy thay đổi
--    Ngưỡng: 0-199 = Thường | 200-499 = Bạc | 500-999 = Vàng | >= 1000 = Kim Cương
CREATE OR ALTER TRIGGER dbo.TRG_KhachHang_CapNhatHang
ON dbo.KhachHang
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT UPDATE(DiemTichLuy)
        RETURN;

    UPDATE kh
    SET kh.HangThanhVien = CASE
        WHEN kh.DiemTichLuy >= 1000 THEN N'Kim Cương'
        WHEN kh.DiemTichLuy >= 500  THEN N'Vàng'
        WHEN kh.DiemTichLuy >= 200  THEN N'Bạc'
        ELSE N'Thường'
    END
    FROM dbo.KhachHang kh
    JOIN inserted i ON kh.MaKH = i.MaKH
    WHERE kh.HangThanhVien <> CASE
        WHEN kh.DiemTichLuy >= 1000 THEN N'Kim Cương'
        WHEN kh.DiemTichLuy >= 500  THEN N'Vàng'
        WHEN kh.DiemTichLuy >= 200  THEN N'Bạc'
        ELSE N'Thường'
    END;
END;
GO

-- 4. Cập nhật SP_TaoDonBanHang (bổ sung @TrangThaiBanDau + chặn chi nhánh bị khóa)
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
    @ThoiGianHenLay   DATETIME2(0) = NULL,
    @TrangThaiBanDau  NVARCHAR(30) = N'Hoàn thành'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @DanhSachMonJSON IS NULL OR ISJSON(@DanhSachMonJSON) = 0
        THROW 50002, N'Lỗi dữ liệu: Danh sách món đặt không đúng định dạng JSON!', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.ChiNhanh WHERE MaCN = @MaCN AND TrangThai = 1)
        THROW 50003, N'Chi nhánh không tồn tại hoặc đang tạm khóa, không thể lập đơn!', 1;

    DECLARE @SafeStatus NVARCHAR(30) = ISNULL(NULLIF(LTRIM(RTRIM(@TrangThaiBanDau)), N''), N'Hoàn thành');

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.HoaDon (
            MaCN, MaNV, MaKH, PhuongThucTT, TrangThaiHD,
            HinhThucNhanHang, DiaChiGiaoHang, SDTNguoiNhan,
            PhiGiaoHang, GhiChuDonHang, ThoiGianHenLay
        )
        VALUES (
            @MaCN, @MaNV, @MaKH, @PhuongThucTT, @SafeStatus,
            ISNULL(@HinhThucNhanHang, N'Tại quầy'),
            @DiaChiGiaoHang,
            @SDTNguoiNhan,
            ISNULL(@PhiGiaoHang, 0),
            @GhiChuDonHang,
            @ThoiGianHenLay
        );

        DECLARE @NewMaHD INT = SCOPE_IDENTITY();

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

        IF ISNULL(@PhiGiaoHang, 0) > 0
        BEGIN
            UPDATE dbo.HoaDon
            SET TongTien = TongTien + @PhiGiaoHang
            WHERE MaHD = @NewMaHD;
        END;

        -- Cộng điểm tích lũy; Trigger TRG_KhachHang_CapNhatHang tự nâng HangThanhVien!
        IF @MaKH IS NOT NULL
        BEGIN
            UPDATE dbo.KhachHang
            SET DiemTichLuy = DiemTichLuy + ISNULL((SELECT CAST(TongTien / 10000 AS INT) FROM dbo.HoaDon WHERE MaHD = @NewMaHD), 0)
            WHERE MaKH = @MaKH;
        END;

        COMMIT TRANSACTION;
        SELECT @NewMaHD AS MaHoaDonMoi, N'Đặt hàng thành công và đã trừ nguyên liệu theo công thức!' AS ThongBao;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrMsg NVARCHAR(4000) = ERROR_MESSAGE();
        THROW 50003, @ErrMsg, 1;
    END CATCH
END;
GO

-- 5. Bảng dbo.RefreshTokens (chỉ lưu hash SHA-256, tuyệt đối không lưu raw token)
IF OBJECT_ID(N'dbo.RefreshTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RefreshTokens (
        MaRT      INT IDENTITY(1,1) NOT NULL,
        MaTK      INT NOT NULL,
        TokenHash VARCHAR(128) NOT NULL,
        ExpiresAt DATETIME2(0) NOT NULL,
        RevokedAt DATETIME2(0) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_RefreshTokens_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_RefreshTokens PRIMARY KEY (MaRT),
        CONSTRAINT UQ_RefreshTokens_TokenHash UNIQUE (TokenHash),
        CONSTRAINT FK_RefreshTokens_TaiKhoan FOREIGN KEY (MaTK) REFERENCES dbo.TaiKhoan(MaTK)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_RefreshTokens_MaTK' AND object_id = OBJECT_ID(N'dbo.RefreshTokens')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_RefreshTokens_MaTK
    ON dbo.RefreshTokens(MaTK, RevokedAt, ExpiresAt);
END;
GO

-- 6. Bảng dbo.PasswordResetTokens (chỉ lưu hash SHA-256 của mã đặt lại/OTP)
IF OBJECT_ID(N'dbo.PasswordResetTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PasswordResetTokens (
        MaPRT     INT IDENTITY(1,1) NOT NULL,
        MaTK      INT NOT NULL,
        TokenHash VARCHAR(128) NOT NULL,
        ExpiresAt DATETIME2(0) NOT NULL,
        UsedAt    DATETIME2(0) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_PasswordResetTokens_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_PasswordResetTokens PRIMARY KEY (MaPRT),
        CONSTRAINT FK_PasswordResetTokens_TaiKhoan FOREIGN KEY (MaTK) REFERENCES dbo.TaiKhoan(MaTK)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_PasswordResetTokens_MaTK' AND object_id = OBJECT_ID(N'dbo.PasswordResetTokens')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_PasswordResetTokens_MaTK
    ON dbo.PasswordResetTokens(MaTK, UsedAt, ExpiresAt);
END;
GO

PRINT N'Migration 04_advanced_features.sql hoàn tất thành công!';
GO
