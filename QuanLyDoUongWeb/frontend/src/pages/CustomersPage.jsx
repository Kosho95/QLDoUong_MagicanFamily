import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, UserPlus } from 'lucide-react';
import { api } from '../api.js';
import { TIER_BADGE_MAP } from '../utils/format.js';
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingRows,
  Modal,
  PageHeader,
  Pagination,
} from '../components/ui.jsx';

const TIERS = ['Thường', 'Bạc', 'Vàng', 'Kim Cương'];

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ hoTen: '', soDienThoai: '' });
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadCustomers = useCallback(async (targetPage = page, q = search, t = tier) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.customers({ page: targetPage, pageSize: 20, search: q, tier: t });
      setCustomers(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, search, tier]);

  useEffect(() => {
    loadCustomers(page, search, tier);
  }, [page, tier]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadCustomers(1, search, tier);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await api.createCustomer(form);
      setNotice(`Đã thêm khách hàng #${res.data.MaKH} — ${res.data.HoTen}`);
      setForm({ hoTen: '', soDienThoai: '' });
      setShowCreate(false);
      setPage(1);
      loadCustomers(1, search, tier);
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Khách hàng thành viên"
        subtitle="Đọc & ghi trực tiếp bảng dbo.KhachHang — điểm tích lũy được SP_TaoDonBanHang tự cộng FLOOR(TongTien / 10000)."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => loadCustomers(page, search, tier)}>
              <RefreshCw className="w-3.5 h-3.5" />
              Làm mới
            </Button>
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <UserPlus className="w-3.5 h-3.5" />
              Thêm khách hàng
            </Button>
          </>
        }
      />

      {error && (
        <ErrorBanner
          title="Lỗi thao tác khách hàng"
          code={error.code}
          message={error.message}
          onDismiss={() => setError(null)}
        />
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-matcha-soft border border-green-200 text-matcha text-xs font-medium flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Đóng
          </button>
        </div>
      )}

      <Card>
        <CardBody className="py-3.5">
          <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <Field label="Tìm theo tên hoặc số điện thoại" htmlFor="kh-search">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="kh-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nhập tên hoặc SĐT..."
                    className={`${inputClass} pl-8`}
                  />
                </div>
              </Field>
            </div>
            <Field label="Hạng thành viên" htmlFor="kh-tier">
              <select
                id="kh-tier"
                value={tier}
                onChange={(e) => {
                  setTier(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              >
                <option value="">Tất cả hạng</option>
                {TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit">
              <Search className="w-3.5 h-3.5" />
              Tìm kiếm
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingRows rows={8} />
        ) : customers.length === 0 ? (
          <EmptyState title="Không tìm thấy khách hàng nào" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Mã KH</th>
                    <th className="text-left px-4 py-3 font-semibold">Họ và tên</th>
                    <th className="text-left px-4 py-3 font-semibold">Số điện thoại</th>
                    <th className="text-right px-4 py-3 font-semibold">Điểm tích lũy</th>
                    <th className="text-center px-4 py-3 font-semibold">Hạng thành viên</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {customers.map((c) => (
                    <tr key={c.MaKH} className="hover:bg-canvas/70">
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">#{c.MaKH}</td>
                      <td className="px-4 py-3 font-semibold text-ink">{c.HoTen}</td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-secondary tabular-nums">
                        {c.SoDienThoai || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-brand tabular-nums">
                        {c.DiemTichLuy.toLocaleString('vi-VN')}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge className={TIER_BADGE_MAP[c.HangThanhVien] || TIER_BADGE_MAP['Thường']}>
                          {c.HangThanhVien}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              pageSize={pagination.pageSize}
              onPageChange={(next) => setPage(next)}
            />
          </>
        )}
      </Card>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Thêm khách hàng thành viên mới"
        subtitle="Lưu trực tiếp vào dbo.KhachHang (DiemTichLuy = 0, HangThanhVien = Thường)"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Họ và tên" htmlFor="new-kh-name" required>
            <input
              id="new-kh-name"
              type="text"
              required
              maxLength={100}
              value={form.hoTen}
              onChange={(e) => setForm((p) => ({ ...p, hoTen: e.target.value }))}
              placeholder="Nguyễn Văn An"
              className={inputClass}
            />
          </Field>
          <Field label="Số điện thoại" htmlFor="new-kh-phone">
            <input
              id="new-kh-phone"
              type="tel"
              maxLength={15}
              value={form.soDienThoai}
              onChange={(e) => setForm((p) => ({ ...p, soDienThoai: e.target.value }))}
              placeholder="09xxxxxxxx"
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowCreate(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Đang lưu...' : 'Tạo khách hàng'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
