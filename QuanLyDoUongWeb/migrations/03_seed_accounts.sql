-- =========================================================================
-- SEED 03: TẠO TÀI KHOẢN MẪU CHO 4 VAI TRÒ (Admin, QuanLy, NhanVien, KhachHang)
-- Mật khẩu đã được băm sẵn bằng bcrypt (10 rounds) — AN TOÀN, CHẠY LẠI ĐƯỢC (IDEMPOTENT)
-- Tài khoản demo (chỉ dùng cho môi trường học tập / bảo vệ đồ án):
--   1. admin     / Admin@123    (VaiTro = Admin, toàn chuỗi)
--   2. quanly1   / Manager@123  (VaiTro = QuanLy, MaNV = 1 - Chi nhánh 1)
--   3. quanly2   / Manager@123  (VaiTro = QuanLy, MaNV = 5 - Chi nhánh 2)
--   4. nhanvien1 / Staff@123    (VaiTro = NhanVien, MaNV = 3 - Thu ngân CN1)
--   5. khach1    / Customer@123 (VaiTro = KhachHang, MaKH = 1)
-- =========================================================================
USE QuanLyDoUongDB;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE TenDangNhap = 'admin')
BEGIN
    INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
    VALUES (
        'admin',
        N'$2b$10$6ETHnZKV9pCEF8dBORFFYeFlFJ5hKO4APNP2tkYAd.YxGj0AWOy/K',
        N'Admin',
        NULL,
        NULL,
        1
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE TenDangNhap = 'quanly1')
BEGIN
    INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
    VALUES (
        'quanly1',
        N'$2b$10$Xc8HHRAyXb.gRiICj.iKFO/3RYOC.SkS2DrhFNLhAAmghrPq0lUVa',
        N'QuanLy',
        1, -- Nhân Viên A01 (Quản lý CN1)
        NULL,
        1
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE TenDangNhap = 'quanly2')
BEGIN
    INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
    VALUES (
        'quanly2',
        N'$2b$10$Xc8HHRAyXb.gRiICj.iKFO/3RYOC.SkS2DrhFNLhAAmghrPq0lUVa',
        N'QuanLy',
        5, -- Nhân Viên B01 (Quản lý CN2)
        NULL,
        1
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE TenDangNhap = 'nhanvien1')
BEGIN
    INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
    VALUES (
        'nhanvien1',
        N'$2b$10$JjjGWf7JpVQgiz7qKZBJK.64M9AR66aKy2hoDBO6mf/TMko8bAIXa',
        N'NhanVien',
        3, -- Nhân Viên A03 (Thu ngân CN1)
        NULL,
        1
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.TaiKhoan WHERE TenDangNhap = 'khach1')
BEGIN
    INSERT INTO dbo.TaiKhoan (TenDangNhap, MatKhauHash, VaiTro, MaNV, MaKH, TrangThai)
    VALUES (
        'khach1',
        N'$2b$10$LhndSxCGmajt69EYzJYLleltm9FLBTZUXI6UKpgCVsxJf.yLIrona',
        N'KhachHang',
        NULL,
        1, -- Khách Hàng Mẫu 001
        1
    );
END;
GO

SELECT MaTK, TenDangNhap, VaiTro, MaNV, MaKH, TrangThai, NgayTao
FROM dbo.TaiKhoan
ORDER BY MaTK;
GO
