import React, { useState } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { api } from '../api.js';
import { Button, ErrorBanner, Field, inputClass, Modal } from './ui.jsx';

export function ChangePasswordModal({ open, onClose }) {
  const [form, setForm] = useState({ matKhauCu: '', matKhauMoi: '', xacNhan: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  const handleClose = () => {
    setForm({ matKhauCu: '', matKhauMoi: '', xacNhan: '' });
    setError(null);
    setSuccess('');
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess('');
    if (form.matKhauMoi !== form.xacNhan) {
      setError({ code: 'PASSWORD_MISMATCH', message: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.changePassword({
        matKhauCu: form.matKhauCu,
        matKhauMoi: form.matKhauMoi,
      });
      setSuccess(res.message);
      setForm({ matKhauCu: '', matKhauMoi: '', xacNhan: '' });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Đổi mật khẩu tài khoản"
      subtitle="Mật khẩu mới sẽ được băm bằng bcrypt và thu hồi mọi Refresh Token cũ trên thiết bị khác."
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {error && (
          <ErrorBanner
            title="Không thể đổi mật khẩu"
            code={error.code}
            message={error.message}
            onDismiss={() => setError(null)}
          />
        )}
        {success && (
          <div className="p-3 rounded-xl bg-matcha-soft border border-green-200 text-matcha text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <Field label="Mật khẩu hiện tại" htmlFor="cp-old" required>
            <input
              id="cp-old"
              type="password"
              required
              autoComplete="current-password"
              value={form.matKhauCu}
              onChange={(e) => setForm((p) => ({ ...p, matKhauCu: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Mật khẩu mới" htmlFor="cp-new" required hint="Tối thiểu 6 ký tự">
            <input
              id="cp-new"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={form.matKhauMoi}
              onChange={(e) => setForm((p) => ({ ...p, matKhauMoi: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Nhập lại mật khẩu mới" htmlFor="cp-confirm" required>
            <input
              id="cp-confirm"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={form.xacNhan}
              onChange={(e) => setForm((p) => ({ ...p, xacNhan: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={handleClose}>
              Đóng
            </Button>
            <Button type="submit" disabled={submitting}>
              <KeyRound className="w-3.5 h-3.5" />
              {submitting ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
