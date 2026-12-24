import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, Plus, Trash2, Truck } from 'lucide-react';
import { api } from '../api.js';
import { formatDateTime, formatNumber, formatVND } from '../utils/format.js';
import {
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
  PageHeader,
  Pagination,
} from '../components/ui.jsx';

export default function StockImportsPage({ defaultBranchId = 1, onNavigate }) {
  const [branches, setBranches] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);

  const [branchId, setBranchId] = useState(defaultBranchId);
  const [employeeId, setEmployeeId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState([{ ingredientId: '', quantity: '', unitPrice: '' }]);

  const [submitting, setSubmitting] = useState(false);
  const [successInfo, setSuccessInfo] = useState(null);
  const [formError, setFormError] = useState(null);

  const [history, setHistory] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [selectedImport, setSelectedImport] = useState(null);

  const loadRefs = useCallback(async () => {
    try {
      const [brRes, supRes, nlRes] = await Promise.all([
        api.branches(),
        api.suppliers(),
        api.ingredients(),
      ]);
      const brList = (brRes.data || []).filter((b) => b.TrangThai);
      const supList = (supRes.data || []).filter((s) => s.TrangThai);
      const nlList = nlRes.data || [];
      setBranches(brList);
      setSuppliers(supList);
      setIngredients(nlList);

      if (brList.length && !brList.some((b) => b.MaCN === branchId)) {
        setBranchId(brList[0].MaCN);
      }
      if (supList.length && !supplierId) {
        setSupplierId(String(supList[0].MaNCC));
      }
      if (nlList.length && lines.length === 1 && !lines[0].ingredientId) {
        setLines([{ ingredientId: String(nlList[0].MaNL), quantity: '1000', unitPrice: '100' }]);
      }
    } catch (err) {
      setFormError(err);
    }
  }, []);

  const loadHistory = useCallback(async (targetPage = page) => {
    setLoadingHistory(true);
    try {
      const res = await api.stockImports({ page: targetPage, pageSize: 15 });
      setHistory(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 15, totalItems: 0, totalPages: 1 });
    } catch (err) {
      setFormError(err);
    } finally {
      setLoadingHistory(false);
    }
  }, [page]);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    loadHistory(page);
  }, [page, loadHistory]);

  useEffect(() => {
    if (!branchId) return;
    api
      .employees({ branchId })
      .then((res) => {
        const list = res.data || [];
        setEmployees(list);
        setEmployeeId((prev) => (list.some((e) => e.MaNV === Number(prev)) ? prev : list[0]?.MaNV || ''));
      })
      .catch(() => setEmployees([]));
  }, [branchId]);

  const totalPreview = useMemo(
    () =>
      lines.reduce(
        (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
        0
      ),
    [lines]
  );

  const updateLine = (idx, field, value) => {
    setLines((prev) => prev.map((line, i) => (i === idx ? { ...line, [field]: value } : line)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { ingredientId: ingredients[0] ? String(ingredients[0].MaNL) : '', quantity: '', unitPrice: '' },
    ]);
  };

  const removeLine = (idx) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    setSuccessInfo(null);
    try {
      const payload = {
        branchId: Number(branchId),
        employeeId: Number(employeeId),
        supplierId: Number(supplierId),
        note,
        items: lines.map((l) => ({
          ingredientId: Number(l.ingredientId),
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
        })),
      };
      const res = await api.createStockImport(payload);
      setSuccessInfo(res);
      setNote('');
      setLines([
        {
          ingredientId: ingredients[0] ? String(ingredients[0].MaNL) : '',
          quantity: '',
          unitPrice: '',
        },
      ]);
      setPage(1);
      loadHistory(1);
    } catch (err) {
      setFormError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await api.stockImportDetail(id);
      setSelectedImport(res.data);
    } catch (err) {
      setFormError(err);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhập hàng kho quầy"
        subtitle="Backend bọc Transaction chèn PhieuNhapKho & ChiTietPhieuNhap → Trigger TRG_ChiTietPhieuNhap_CongTonKho tự MERGE cộng tồn kho."
        actions={
          <Button variant="secondary" size="sm" onClick={() => onNavigate?.('inventory')}>
            Kiểm tra tồn kho
          </Button>
        }
      />

      {formError && (
        <ErrorBanner
          title="Không thể tạo phiếu nhập"
          code={formError.code}
          message={formError.message}
          onDismiss={() => setFormError(null)}
        />
      )}

      {successInfo && (
        <div className="p-4 rounded-xl bg-matcha-soft border border-green-200 text-matcha flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-xs flex-1">
            <div className="text-sm font-semibold">{successInfo.message}</div>
            <div className="mt-1 text-green-800">
              Phiếu nhập <strong className="font-mono">#{successInfo.data.MaPN}</strong> • Tổng tiền
              nhập (Trigger tính):{' '}
              <strong className="tabular-nums">{formatVND(successInfo.data.TongTienNhap)}</strong>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setSuccessInfo(null)}>
            Đóng
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-brand" />
            <h2 className="text-sm font-semibold text-ink">Lập phiếu nhập mới</h2>
          </div>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <Field label="Chi nhánh nhận hàng" htmlFor="imp-branch" required>
                <select
                  id="imp-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(Number(e.target.value))}
                  className={inputClass}
                >
                  {branches.map((b) => (
                    <option key={b.MaCN} value={b.MaCN}>
                      #{b.MaCN} — {b.TenCN}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Nhân viên nhận hàng" htmlFor="imp-emp" required>
                <select
                  id="imp-emp"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className={inputClass}
                >
                  {employees.map((e) => (
                    <option key={e.MaNV} value={e.MaNV}>
                      {e.HoTen} ({e.ViTri})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Nhà cung cấp" htmlFor="imp-sup" required>
                <select
                  id="imp-sup"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className={inputClass}
                >
                  {suppliers.map((s) => (
                    <option key={s.MaNCC} value={s.MaNCC}>
                      {s.TenNCC}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Ghi chú" htmlFor="imp-note">
                <input
                  id="imp-note"
                  type="text"
                  maxLength={255}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Nhập bổ sung ca sáng..."
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Danh sách nguyên liệu nhập
                </h3>
                <Button variant="subtle" size="sm" onClick={addLine}>
                  <Plus className="w-3.5 h-3.5" />
                  Thêm dòng
                </Button>
              </div>
              <div className="space-y-2">
                {lines.map((line, idx) => {
                  const ing = ingredients.find((x) => String(x.MaNL) === String(line.ingredientId));
                  const lineSum = (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0);
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-canvas border border-line"
                    >
                      <div className="md:col-span-5">
                        <select
                          value={line.ingredientId}
                          onChange={(e) => updateLine(idx, 'ingredientId', e.target.value)}
                          required
                          className={inputClass}
                          aria-label={`Nguyên liệu dòng ${idx + 1}`}
                        >
                          <option value="">-- Chọn nguyên liệu --</option>
                          {ingredients.map((nl) => (
                            <option key={nl.MaNL} value={nl.MaNL}>
                              #{nl.MaNL} — {nl.TenNL} ({nl.DonViTinh})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          required
                          placeholder={`SL (${ing?.DonViTinh || 'đv'})`}
                          value={line.quantity}
                          onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                          className={inputClass}
                          aria-label={`Số lượng nhập dòng ${idx + 1}`}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          placeholder="Đơn giá (đ)"
                          value={line.unitPrice}
                          onChange={(e) => updateLine(idx, 'unitPrice', e.target.value)}
                          className={inputClass}
                          aria-label={`Đơn giá nhập dòng ${idx + 1}`}
                        />
                      </div>
                      <div className="md:col-span-2 text-right text-xs font-semibold text-ink tabular-nums px-2">
                        {formatVND(lineSum)}
                      </div>
                      <div className="md:col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          disabled={lines.length <= 1}
                          className="p-2 text-ink-muted hover:text-danger disabled:opacity-30"
                          aria-label="Xóa dòng"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-line">
              <div className="text-xs text-ink-muted">
                Thành tiền từng dòng (<code className="font-mono">ThanhTienNhap</code>) là cột{' '}
                <strong className="text-ink">PERSISTED</strong> tự tính bởi SQL Server.
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[11px] text-ink-muted">Tạm tính tổng phiếu</div>
                  <div className="text-lg font-bold text-brand tabular-nums">
                    {formatVND(totalPreview)}
                  </div>
                </div>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Đang lưu Transaction...' : 'Xác nhận nhập kho'}
                </Button>
              </div>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <h2 className="text-sm font-semibold text-ink">Lịch sử phiếu nhập kho</h2>
        </CardHeader>
        {loadingHistory ? (
          <LoadingRows rows={5} />
        ) : history.length === 0 ? (
          <EmptyState title="Chưa có phiếu nhập kho nào" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Mã PN</th>
                    <th className="text-left px-4 py-3 font-semibold">Ngày nhập</th>
                    <th className="text-left px-4 py-3 font-semibold">Chi nhánh</th>
                    <th className="text-left px-4 py-3 font-semibold">Nhân viên</th>
                    <th className="text-left px-4 py-3 font-semibold">Nhà cung cấp</th>
                    <th className="text-right px-4 py-3 font-semibold">Số dòng</th>
                    <th className="text-right px-4 py-3 font-semibold">Tổng tiền nhập</th>
                    <th className="text-center px-4 py-3 font-semibold">Xem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((row) => (
                    <tr
                      key={row.MaPN}
                      onClick={() => openDetail(row.MaPN)}
                      className="hover:bg-canvas/70 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-brand">#{row.MaPN}</td>
                      <td className="px-4 py-3 text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                        {formatDateTime(row.NgayNhap)}
                      </td>
                      <td className="px-4 py-3 text-xs">{row.TenCN}</td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">{row.TenNV}</td>
                      <td className="px-4 py-3 text-xs">{row.TenNCC}</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">{row.SoDongNL}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatVND(row.TongTienNhap)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(row.MaPN);
                          }}
                          aria-label={`Xem phiếu nhập ${row.MaPN}`}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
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
        open={Boolean(selectedImport)}
        onClose={() => setSelectedImport(null)}
        title={`Chi tiết phiếu nhập #${selectedImport?.MaPN ?? ''}`}
        subtitle={
          selectedImport
            ? `${formatDateTime(selectedImport.NgayNhap)} • ${selectedImport.TenCN}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedImport && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-canvas p-3.5 rounded-xl border border-line">
              <div>
                <div className="text-ink-muted">Nhà cung cấp</div>
                <div className="font-semibold text-ink mt-0.5">{selectedImport.TenNCC}</div>
              </div>
              <div>
                <div className="text-ink-muted">Nhân viên nhận</div>
                <div className="font-semibold text-ink mt-0.5">{selectedImport.TenNV}</div>
              </div>
              <div>
                <div className="text-ink-muted">Ghi chú</div>
                <div className="font-semibold text-ink mt-0.5">{selectedImport.GhiChu || '—'}</div>
              </div>
            </div>
            <div className="border border-line rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-subtle text-ink-secondary">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Nguyên liệu</th>
                    <th className="text-right px-3 py-2 font-semibold">Số lượng</th>
                    <th className="text-right px-3 py-2 font-semibold">Đơn giá nhập</th>
                    <th className="text-right px-3 py-2 font-semibold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {selectedImport.items?.map((item) => (
                    <tr key={item.MaCTPN}>
                      <td className="px-3 py-2.5 font-medium text-ink">
                        {item.TenNL} <span className="text-ink-muted">({item.DonViTinh})</span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatNumber(item.SoLuongNhap)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatVND(item.DonGiaNhap)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {formatVND(item.ThanhTienNhap)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-right pt-2 border-t border-line">
              <span className="text-xs text-ink-muted mr-2">Tổng tiền nhập:</span>
              <span className="text-lg font-bold text-brand tabular-nums">
                {formatVND(selectedImport.TongTienNhap)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
