import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Coffee, LogIn, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext.jsx';
import { Button, Card, CardBody, ErrorBanner, Field, inputClass } from '../components/ui.jsx';

export default function CustomerLoginPage() {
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
      const user = await login({ tenDangNhap, matKhau, portal: 'customer' });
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
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-brand text-white flex items-center justify-center shadow-card">
              <Coffee className="w-6 h-6" />
            </div>
          </Link>
          <h1 className="text-2xl font-bold text-ink">Đăng nhập Thành viên</h1>
          <p className="text-sm text-ink-muted">
            Đặt nước online, tích điểm & tự điền địa chỉ giao hàng từ đơn trước.
          </p>
        </div>

        <Card>
          <CardBody className="space-y-4">
            {error && (
              <ErrorBanner
                title="Đăng nhập không thành công"
                code={error.code}
                message={error.message}
                onDismiss={() => setError(null)}
              />
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Tên đăng nhập" htmlFor="cust-user" required>
                <input
                  id="cust-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={tenDangNhap}
                  onChange={(e) => setTenDangNhap(e.target.value)}
                  placeholder="Ví dụ: khach1"
                  className={inputClass}
                />
              </Field>
              <Field label="Mật khẩu" htmlFor="cust-pass" required>
                <input
                  id="cust-pass"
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
                {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
              </Button>
            </form>

            <div className="pt-3 border-t border-line flex items-center justify-between text-xs">
              <span className="text-ink-muted">Chưa có tài khoản?</span>
              <Link to="/register" className="font-semibold text-brand hover:underline">
                Đăng ký thành viên mới
              </Link>
            </div>
          </CardBody>
        </Card>

        <div className="flex items-center justify-between text-xs text-ink-muted px-1">
          <Link to="/" className="hover:text-ink hover:underline">
            ← Quay lại thực đơn
          </Link>
          <Link to="/staff/login" className="inline-flex items-center gap-1 hover:text-brand font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            Cổng đăng nhập Nội bộ
          </Link>
        </div>
      </div>
    </div>
  );
}
