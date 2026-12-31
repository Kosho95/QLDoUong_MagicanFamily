import React, { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, Search, Unlock, UserPlus } from 'lucide-react';
import { api } from '../api.js';
import { formatDateTime } from '../utils/format.js';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingRows,
  Modal,
} from './ui.jsx';

const ROLE_BADGE = {
  Admin: 'bg-ink text-white border-ink',
  QuanLy: 'bg-brand-soft text-brand border-brand-border',
  NhanVien: 'bg-accent-soft text-amber-900 border-amber-200',
  KhachHang: 'bg-matcha-soft text-matcha border-green-200',
};

export function AccountManagementPanel({ currentUser }) {
  const isAdmin = currentUser?.vaiTro === 'Admin';
  const [accounts, setAccounts] = useState([]);
  const [unassigned, setUnassigned] = useState([]);
  const [branches, setBranches] = useState([]);

  const [roleFilter, setRoleFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    tenDangNhap: '',
    matKhau: '',
    vaiTro: 'NhanVien',
    maNV: '',
  });
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [accRes, unRes, brRes] = await Promise.all([
        api.accounts({
          role: isAdmin ? roleFilter : '',
          branchId: isAdmin ? branchFilter : '',
          search,
        }),
        api.unassignedStaff(),
        api.branches(),
      ]);
      setAccounts(accRes.data || []);
      setUnassigned(unRes.data || []);
      setBranches(brRes.data || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, roleFilter, branchFilter, search]);

  useEffect(() => {
    loadData();
  }, [roleFilter, branchFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await api.createAccount({
        tenDangNhap: form.tenDangNhap,
        matKhau: form.matKhau,
        vaiTro: isAdmin ? form.vaiTro : 'NhanVien',
        maNV: form.vaiTro === 'Admin' && !form.maNV ? null : Number(form.maNV),
      });
      setNotice(`Đã tạo tài khoản "${form.tenDangNhap}" thành công.`);
      setForm({ tenDangNhap: '', matKhau: '', vaiTro: 'NhanVien', maNV: '' });
      setShowCreate(false);
      loadData();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (acc) => {
    setError(null);
    try {
      const res = await api.toggleAccountStatus(acc.MaTK, !acc.TrangThai);
      setNotice(`${res.message} (${acc.TenDangNhap})`);
      loadData();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <ErrorBanner
          title="Lỗi quản lý tài khoản"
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

      <Card>
        <CardHeader>
          <div>
            <h2 className="text-sm font-semibold text-ink">
              {isAdmin ? 'Toàn bộ tài khoản hệ thống (dbo.TaiKhoan)' : `Tài khoản Nhân viên — ${currentUser?.tenCN || `CN #${currentUser?.maCN}`}`}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {isAdmin
                ? 'Admin có thể tạo tài khoản Admin/QuanLy/NhanVien và khóa/mở mọi tài khoản.'
                : 'Quản lý chỉ được tạo và khóa/mở tài khoản NhanVien thuộc đúng chi nhánh mình.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadData}>
              <RefreshCw className="w-3.5 h-3.5" />
              Làm mới
            </Button>
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <UserPlus className="w-3.5 h-3.5" />
              Tạo tài khoản
            </Button>
          </div>
        </CardHeader>

        <CardBody className="py-3 border-b border-line">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className={isAdmin ? 'sm:col-span-1' : 'sm:col-span-3'}>
              <Field label="Tìm tên đăng nhập / họ tên" htmlFor="acc-search">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="acc-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadData()}
                    placeholder="Tên đăng nhập, họ tên..."
                    className={`${inputClass} pl-8`}
                  />
                </div>
              </Field>
            </div>
            {isAdmin && (
              <>
                <Field label="Vai trò" htmlFor="acc-role">
                  <select
                    id="acc-role"
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Tất cả vai trò</option>
                    <option value="Admin">Admin</option>
                    <option value="QuanLy">QuanLy</option>
                    <option value="NhanVien">NhanVien</option>
                    <option value="KhachHang">KhachHang</option>
                  </select>
                </Field>
                <Field label="Chi nhánh (nhân sự)" htmlFor="acc-branch">
                  <select
                    id="acc-branch"
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Tất cả chi nhánh</option>
                    {branches.map((b) => (
                      <option key={b.MaCN} value={b.MaCN}>
                        {b.TenCN}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <Button variant="secondary" onClick={loadData}>
              <Search className="w-3.5 h-3.5" />
              Tìm
            </Button>
          </div>
        </CardBody>

        {loading ? (
          <LoadingRows rows={6} />
        ) : accounts.length === 0 ? (
          <EmptyState title="Chưa có tài khoản phù hợp" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Mã TK</th>
                  <th className="text-left px-4 py-3 font-semibold">Tên đăng nhập</th>
                  <th className="text-left px-4 py-3 font-semibold">Họ tên</th>
                  <th className="text-left px-4 py-3 font-semibold">Vai trò</th>
                  <th className="text-left px-4 py-3 font-semibold">Chi nhánh / Hồ sơ</th>
                  <th className="text-center px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="text-left px-4 py-3 font-semibold">Ngày tạo</th>
                  <th className="text-right px-4 py-3 font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {accounts.map((acc) => {
                  const isSelf = Number(acc.MaTK) === Number(currentUser?.maTK);
                  return (
                    <tr key={acc.MaTK} className="hover:bg-canvas/70">
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">#{acc.MaTK}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-ink">{acc.TenDangNhap}</td>
                      <td className="px-4 py-3 text-xs font-medium text-ink">{acc.HoTen}</td>
                      <td className="px-4 py-3 text-xs">
                        <Badge className={ROLE_BADGE[acc.VaiTro] || 'bg-subtle text-ink'}>
                          {acc.VaiTro}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        {acc.TenCN ? (
                          <span>
                            {acc.TenCN} ({acc.ViTriNV})
                          </span>
                        ) : acc.MaKH ? (
                          <span>KH #{acc.MaKH} • {acc.SdtKH || '—'}</span>
                        ) : (
                          <span>Toàn chuỗi</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {acc.TrangThai ? (
                          <Badge className="bg-matcha-soft text-matcha border-green-200">
                            Hoạt động
                          </Badge>
                        ) : (
                          <Badge className="bg-danger-soft text-danger border-red-200">
                            Đã khóa
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-ink-muted whitespace-nowrap">
                        {formatDateTime(acc.NgayTao)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant={acc.TrangThai ? 'secondary' : 'subtle'}
                          size="sm"
                          disabled={isSelf}
                          onClick={() => handleToggleStatus(acc)}
                          title={isSelf ? 'Không thể tự khóa mình' : undefined}
                        >
                          {acc.TrangThai ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              Khóa
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              Mở khóa
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Tạo tài khoản nhân sự mới"
        subtitle="Mật khẩu sẽ được băm bằng bcrypt (10 rounds) trước khi lưu vào dbo.TaiKhoan"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          {isAdmin && (
            <Field label="Vai trò" htmlFor="ca-role" required>
              <select
                id="ca-role"
                value={form.vaiTro}
                onChange={(e) => setForm((p) => ({ ...p, vaiTro: e.target.value, maNV: '' }))}
                className={inputClass}
              >
                <option value="NhanVien">NhanVien (Bán hàng / Quầy)</option>
                <option value="QuanLy">QuanLy (Quản lý chi nhánh)</option>
                <option value="Admin">Admin (Toàn hệ thống)</option>
              </select>
            </Field>
          )}

          {form.vaiTro !== 'Admin' && (
            <Field
              label="Chọn nhân viên chưa có tài khoản"
              htmlFor="ca-nv"
              required
              hint={
                unassigned.length === 0
                  ? 'Tất cả nhân viên trong phạm vi đã có tài khoản.'
                  : undefined
              }
            >
              <select
                id="ca-nv"
                required
                value={form.maNV}
                onChange={(e) => setForm((p) => ({ ...p, maNV: e.target.value }))}
                className={inputClass}
              >
                <option value="">-- Chọn nhân viên --</option>
                {unassigned.map((nv) => (
                  <option key={nv.MaNV} value={nv.MaNV}>
                    #{nv.MaNV} — {nv.HoTen} ({nv.ViTri} • {nv.TenCN})
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Tên đăng nhập" htmlFor="ca-user" required>
            <input
              id="ca-user"
              type="text"
              required
              value={form.tenDangNhap}
              onChange={(e) => setForm((p) => ({ ...p, tenDangNhap: e.target.value }))}
              placeholder="nhanvien_cn1"
              className={inputClass}
            />
          </Field>

          <Field label="Mật khẩu ban đầu" htmlFor="ca-pass" required>
            <input
              id="ca-pass"
              type="password"
              required
              minLength={6}
              value={form.matKhau}
              onChange={(e) => setForm((p) => ({ ...p, matKhau: e.target.value }))}
              placeholder="Tối thiểu 6 ký tự"
              className={inputClass}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowCreate(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Đang tạo...' : 'Tạo tài khoản'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
