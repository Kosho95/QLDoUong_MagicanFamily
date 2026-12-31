import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext.jsx';
import { Button, Card, CardBody, ErrorBanner, Field, inputClass } from '../components/ui.jsx';

export default function StaffLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const user = await login({ tenDangNhap, matKhau, portal: 'staff' });
      navigate(getHomePathForRole(user.vaiTro), { replace: true });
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
          <div className="mx-auto w-12 h-12 rounded-2xl bg-ink text-white flex items-center justify-center shadow-card">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-ink">Cổng Nội Bộ Quầy Pha Chế</h1>
          <p className="text-sm text-ink-muted">
            Dùng chung cho <strong>Nhân viên</strong> (/pos), <strong>Quản lý</strong> (/manager) và{' '}
            <strong>Admin</strong> (/admin).
          </p>
        </div>

        <Card>
          <CardBody className="space-y-4">
            {error && (
              <ErrorBanner
                title="Đăng nhập nội bộ thất bại"
                code={error.code}
                message={error.message}
                onDismiss={() => setError(null)}
              />
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Tên đăng nhập nội bộ" htmlFor="staff-user" required>
                <input
                  id="staff-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={tenDangNhap}
                  onChange={(e) => setTenDangNhap(e.target.value)}
                  placeholder="admin / quanly1 / nhanvien1"
                  className={inputClass}
                />
              </Field>
              <Field label="Mật khẩu" htmlFor="staff-pass" required>
                <input
                  id="staff-pass"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={matKhau}
                  onChange={(e) => setMatKhau(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </Field>
              <div className="text-right -mt-2">
                <Link to="/forgot-password" className="text-xs text-brand hover:underline">
                  Quên mật khẩu?
                </Link>
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                <LogIn className="w-4 h-4" />
                {submitting ? 'Đang xác thực JWT...' : 'Đăng nhập Nội bộ'}
              </Button>
            </form>
          </CardBody>
        </Card>

        <div className="flex items-center justify-between text-xs text-ink-muted px-1">
          <Link to="/" className="hover:text-ink hover:underline">
            ← Trang đặt nước khách hàng
          </Link>
          <Link to="/login" className="hover:text-brand font-medium">
            Đăng nhập Khách hàng
          </Link>
        </div>
      </div>
    </div>
  );
}
