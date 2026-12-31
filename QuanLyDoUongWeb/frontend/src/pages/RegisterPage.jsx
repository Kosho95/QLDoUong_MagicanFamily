import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Coffee, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, Card, CardBody, ErrorBanner, Field, inputClass } from '../components/ui.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    hoTen: '',
    soDienThoai: '',
    tenDangNhap: '',
    matKhau: '',
    xacNhanMatKhau: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.matKhau !== form.xacNhanMatKhau) {
      setError({ code: 'PASSWORD_MISMATCH', message: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await register({
        hoTen: form.hoTen,
        soDienThoai: form.soDienThoai,
        tenDangNhap: form.tenDangNhap,
        matKhau: form.matKhau,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-brand text-white flex items-center justify-center shadow-card">
              <Coffee className="w-6 h-6" />
            </div>
          </Link>
          <h1 className="text-2xl font-bold text-ink">Đăng ký Khách hàng</h1>
          <p className="text-sm text-ink-muted">
            Tạo tài khoản thành viên trong Transaction SQL Server (KhachHang + TaiKhoan).
          </p>
        </div>

        <Card>
          <CardBody className="space-y-4">
            {error && (
              <ErrorBanner
                title="Không thể đăng ký"
                code={error.code}
                message={error.message}
                onDismiss={() => setError(null)}
              />
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <Field label="Họ và tên" htmlFor="reg-name" required>
                <input
                  id="reg-name"
                  type="text"
                  required
                  maxLength={100}
                  value={form.hoTen}
                  onChange={(e) => setForm((p) => ({ ...p, hoTen: e.target.value }))}
                  placeholder="Nguyễn Văn An"
                  className={inputClass}
                />
              </Field>
              <Field label="Số điện thoại" htmlFor="reg-phone">
                <input
                  id="reg-phone"
                  type="tel"
                  maxLength={15}
                  value={form.soDienThoai}
                  onChange={(e) => setForm((p) => ({ ...p, soDienThoai: e.target.value }))}
                  placeholder="09xxxxxxxx"
                  className={inputClass}
                />
              </Field>
              <Field
                label="Tên đăng nhập"
                htmlFor="reg-user"
                required
                hint="3–50 ký tự gồm chữ, số và dấu . _ -"
              >
                <input
                  id="reg-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={form.tenDangNhap}
                  onChange={(e) => setForm((p) => ({ ...p, tenDangNhap: e.target.value }))}
                  placeholder="nguyenvanan"
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Mật khẩu" htmlFor="reg-pass" required>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.matKhau}
                    onChange={(e) => setForm((p) => ({ ...p, matKhau: e.target.value }))}
                    placeholder="Tối thiểu 6 ký tự"
                    className={inputClass}
                  />
                </Field>
                <Field label="Nhập lại mật khẩu" htmlFor="reg-pass2" required>
                  <input
                    id="reg-pass2"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.xacNhanMatKhau}
                    onChange={(e) => setForm((p) => ({ ...p, xacNhanMatKhau: e.target.value }))}
                    placeholder="Nhập lại"
                    className={inputClass}
                  />
                </Field>
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                <UserPlus className="w-4 h-4" />
                {submitting ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Thành viên'}
              </Button>
            </form>

            <div className="pt-3 border-t border-line flex items-center justify-between text-xs">
              <span className="text-ink-muted">Đã có tài khoản?</span>
              <Link to="/login" className="font-semibold text-brand hover:underline">
                Đăng nhập ngay
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
