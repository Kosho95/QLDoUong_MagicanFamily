import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, KeyRound, Send } from 'lucide-react';
import { api } from '../api.js';
import { Button, Card, CardBody, ErrorBanner, Field, inputClass } from '../components/ui.jsx';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [demoCode, setDemoCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [matKhauMoi, setMatKhauMoi] = useState('');
  const [xacNhan, setXacNhan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage('');
    try {
      const res = await api.forgotPassword({ tenDangNhap });
      setMessage(res.message);
      if (res.demoResetCode) {
        setDemoCode(res.demoResetCode);
      }
      setStep(2);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError(null);
    setMessage('');
    if (matKhauMoi !== xacNhan) {
      setError({ code: 'PASSWORD_MISMATCH', message: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.resetPassword({ tenDangNhap, resetCode, matKhauMoi });
      setMessage(res.message);
      setStep(3);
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
          <div className="mx-auto w-12 h-12 rounded-2xl bg-brand text-white flex items-center justify-center shadow-card">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-ink">Quên mật khẩu</h1>
          <p className="text-sm text-ink-muted">
            Mã xác nhận được băm SHA-256 lưu trong <code className="font-mono">PasswordResetTokens</code> (hạn 15 phút).
          </p>
        </div>

        <Card>
          <CardBody className="space-y-4">
            {error && (
              <ErrorBanner
                title="Có lỗi xảy ra"
                code={error.code}
                message={error.message}
                onDismiss={() => setError(null)}
              />
            )}

            {step === 1 && (
              <form onSubmit={handleRequestCode} className="space-y-4">
                <Field label="Tên đăng nhập" htmlFor="fp-user" required>
                  <input
                    id="fp-user"
                    type="text"
                    required
                    value={tenDangNhap}
                    onChange={(e) => setTenDangNhap(e.target.value)}
                    placeholder="Nhập tên đăng nhập cần khôi phục..."
                    className={inputClass}
                  />
                </Field>
                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  <Send className="w-4 h-4" />
                  {submitting ? 'Đang tạo mã...' : 'Tạo mã đặt lại mật khẩu'}
                </Button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleReset} className="space-y-3.5">
                <div className="p-3 rounded-xl bg-accent-soft border border-amber-200 text-xs text-amber-950 space-y-1">
                  <div className="font-semibold">{message}</div>
                  {demoCode && (
                    <div>
                      Mã mô phỏng (chỉ hiện ở <code className="font-mono">NODE_ENV=development</code>):{' '}
                      <strong className="font-mono text-base text-brand">{demoCode}</strong>
                    </div>
                  )}
                </div>
                <Field label="Mã xác nhận (6 chữ số)" htmlFor="fp-code" required>
                  <input
                    id="fp-code"
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Nhập mã 6 số"
                    className={`${inputClass} font-mono`}
                  />
                </Field>
                <Field label="Mật khẩu mới" htmlFor="fp-new" required>
                  <input
                    id="fp-new"
                    type="password"
                    required
                    minLength={6}
                    value={matKhauMoi}
                    onChange={(e) => setMatKhauMoi(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className={inputClass}
                  />
                </Field>
                <Field label="Nhập lại mật khẩu mới" htmlFor="fp-confirm" required>
                  <input
                    id="fp-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={xacNhan}
                    onChange={(e) => setXacNhan(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <div className="flex gap-2 pt-1">
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    Quay lại
                  </Button>
                  <Button type="submit" className="flex-1" disabled={submitting}>
                    {submitting ? 'Đang đặt lại...' : 'Xác nhận đặt lại mật khẩu'}
                  </Button>
                </div>
              </form>
            )}

            {step === 3 && (
              <div className="text-center space-y-3 py-3">
                <CheckCircle2 className="w-10 h-10 text-matcha mx-auto" />
                <p className="text-sm font-semibold text-ink">{message}</p>
                <div className="flex justify-center gap-2">
                  <Link to="/login">
                    <Button size="sm">Đăng nhập Khách hàng</Button>
                  </Link>
                  <Link to="/staff/login">
                    <Button variant="secondary" size="sm">
                      Đăng nhập Nội bộ
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="flex items-center justify-between text-xs text-ink-muted px-1">
          <Link to="/login" className="hover:text-brand hover:underline">
            ← Cổng Khách hàng (/login)
          </Link>
          <Link to="/staff/login" className="hover:text-brand hover:underline">
            Cổng Nội bộ (/staff/login) →
          </Link>
        </div>
      </div>
    </div>
  );
}
