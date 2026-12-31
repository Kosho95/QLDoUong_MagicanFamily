import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Lock, Plus, RefreshCw, Store, Unlock } from 'lucide-react';
import { api } from '../api.js';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorBanner,
  Field,
  inputClass,
  LoadingRows,
  Modal,
} from './ui.jsx';

export function BranchManagementPanel() {
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingBranch, setEditingBranch] = useState(null);
  const [form, setForm] = useState({ tenCN: '', diaChi: '', soDienThoai: '' });
  const [saving, setSaving] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.branches();
      setBranches(res.data || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const openCreate = () => {
    setEditingBranch(null);
    setForm({ tenCN: '', diaChi: '', soDienThoai: '' });
    setModalMode('create');
  };

  const openEdit = (branch) => {
    setEditingBranch(branch);
    setForm({
      tenCN: branch.TenCN,
      diaChi: branch.DiaChi,
      soDienThoai: branch.SoDienThoai,
    });
    setModalMode('edit');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (modalMode === 'create') {
        const res = await api.createBranch(form);
        setNotice(res.message);
      } else if (editingBranch) {
        const res = await api.updateBranch(editingBranch.MaCN, form);
        setNotice(res.message);
      }
      setModalMode(null);
      loadBranches();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (branch) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.toggleBranchStatus(branch.MaCN, !branch.TrangThai);
      setNotice(res.message);
      loadBranches();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <ErrorBanner
          title="Lỗi quản lý chi nhánh"
          code={error.code}
          message={error.message}
          onDismiss={() => setError(null)}
        />
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-matcha-soft border border-green-200 text-matcha text-xs font-medium flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Đóng
          </button>
        </div>
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-brand" />
            <div>
              <h2 className="text-sm font-semibold text-ink">Danh sách chi nhánh (dbo.ChiNhanh)</h2>
              <p className="text-[11px] text-ink-muted">
                Thêm chi nhánh mới tự khởi tạo TonKhoQuay (0 / cảnh báo 500). Khóa mềm (TrangThai=0) thay vì xóa cứng.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={loadBranches}>
              <RefreshCw className="w-3.5 h-3.5" />
              Làm mới
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" />
              Thêm chi nhánh
            </Button>
          </div>
        </CardHeader>

        {loading ? (
          <LoadingRows rows={4} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Mã</th>
                  <th className="text-left px-4 py-3 font-semibold">Tên chi nhánh</th>
                  <th className="text-left px-4 py-3 font-semibold">Địa chỉ</th>
                  <th className="text-left px-4 py-3 font-semibold">SĐT</th>
                  <th className="text-center px-4 py-3 font-semibold">NV / Dòng kho</th>
                  <th className="text-center px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="text-right px-4 py-3 font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {branches.map((b) => (
                  <tr key={b.MaCN} className="hover:bg-canvas/70">
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">#{b.MaCN}</td>
                    <td className="px-4 py-3 font-semibold text-ink">{b.TenCN}</td>
                    <td className="px-4 py-3 text-xs text-ink-secondary max-w-xs truncate">{b.DiaChi}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{b.SoDienThoai}</td>
                    <td className="px-4 py-3 text-center text-xs tabular-nums">
                      {b.SoNhanVien} NV • {b.SoDongTonKho} NL
                    </td>
                    <td className="px-4 py-3 text-center">
                      {b.TrangThai ? (
                        <Badge className="bg-matcha-soft text-matcha border-green-200">Hoạt động</Badge>
                      ) : (
                        <Badge className="bg-danger-soft text-danger border-red-200">Tạm khóa</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(b)}>
                          <Edit3 className="w-3.5 h-3.5" />
                          Sửa
                        </Button>
                        <Button
                          variant={b.TrangThai ? 'secondary' : 'subtle'}
                          size="sm"
                          onClick={() => handleToggleStatus(b)}
                        >
                          {b.TrangThai ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              Khóa
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              Mở lại
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Thêm chi nhánh mới' : `Sửa chi nhánh #${editingBranch?.MaCN}`}
        subtitle={
          modalMode === 'create'
            ? 'Transaction tạo ChiNhanh + khởi tạo TonKhoQuay mặc định cho toàn bộ nguyên liệu hiện có.'
            : 'Cập nhật tên, địa chỉ và số điện thoại chi nhánh.'
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <Field label="Tên chi nhánh" htmlFor="br-name" required>
            <input
              id="br-name"
              type="text"
              required
              maxLength={100}
              value={form.tenCN}
              onChange={(e) => setForm((p) => ({ ...p, tenCN: e.target.value }))}
              placeholder="Chi nhánh Số 05 - Khu E"
              className={inputClass}
            />
          </Field>
          <Field label="Địa chỉ" htmlFor="br-addr" required>
            <input
              id="br-addr"
              type="text"
              required
              maxLength={255}
              value={form.diaChi}
              onChange={(e) => setForm((p) => ({ ...p, diaChi: e.target.value }))}
              placeholder="Số 505 Đường E, Quận 5"
              className={inputClass}
            />
          </Field>
          <Field label="Số điện thoại" htmlFor="br-phone" required>
            <input
              id="br-phone"
              type="tel"
              required
              maxLength={15}
              value={form.soDienThoai}
              onChange={(e) => setForm((p) => ({ ...p, soDienThoai: e.target.value }))}
              placeholder="0900000005"
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : modalMode === 'create' ? 'Tạo chi nhánh' : 'Lưu thay đổi'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
