import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { api } from '../api.js';
import { formatNumber } from '../utils/format.js';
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
  PageHeader,
} from '../components/ui.jsx';

export default function InventoryPage({ defaultBranchId = 1 }) {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState(String(defaultBranchId));
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, lowCount: 0, criticalCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);

  useEffect(() => {
    api.branches().then((res) => setBranches(res.data || [])).catch(() => {});
  }, []);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.inventory({
        branchId,
        lowOnly: lowOnly ? 1 : '',
        search,
      });
      setRows(res.data || []);
      setSummary(res.summary || { total: 0, lowCount: 0, criticalCount: 0 });
      setLastRefreshed(new Date());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [branchId, lowOnly, search]);

  useEffect(() => {
    loadInventory();
  }, [branchId, lowOnly]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tồn kho nguyên liệu tại quầy"
        subtitle="Đọc real-time từ dbo.TonKhoQuay — đối chiếu trực tiếp sau mỗi lần bán hàng (Trigger trừ kho) hoặc nhập hàng (Trigger cộng kho)."
        actions={
          <Button variant="secondary" size="sm" onClick={loadInventory}>
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới real-time
          </Button>
        }
      />

      {error && (
        <ErrorBanner
          title="Không tải được tồn kho"
          code={error.code}
          message={error.message}
          onRetry={loadInventory}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardBody className="py-4">
            <div className="text-xs text-ink-muted">Tổng dòng nguyên liệu đang xem</div>
            <div className="text-2xl font-bold text-ink mt-1 tabular-nums">{summary.total}</div>
          </CardBody>
        </Card>
        <Card className={summary.lowCount > 0 ? 'border-orange-200 bg-warn-soft/50' : ''}>
          <CardBody className="py-4">
            <div className="text-xs text-ink-muted">Dưới mức cảnh báo (≤ MucCanhBao)</div>
            <div className="text-2xl font-bold text-warn mt-1 tabular-nums">{summary.lowCount}</div>
          </CardBody>
        </Card>
        <Card className={summary.criticalCount > 0 ? 'border-red-200 bg-danger-soft/50' : ''}>
          <CardBody className="py-4">
            <div className="text-xs text-ink-muted">Mức nguy cấp (≤ 50% cảnh báo hoặc hết)</div>
            <div className="text-2xl font-bold text-danger mt-1 tabular-nums">
              {summary.criticalCount}
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardBody className="py-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <Field label="Chi nhánh" htmlFor="inv-branch">
              <select
                id="inv-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className={inputClass}
              >
                <option value="">Tất cả chi nhánh</option>
                {branches.map((b) => (
                  <option key={b.MaCN} value={b.MaCN}>
                    #{b.MaCN} — {b.TenCN}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tìm tên nguyên liệu" htmlFor="inv-search">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="inv-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadInventory();
                  }}
                  placeholder="Hồng trà, Trân châu..."
                  className={`${inputClass} pl-8`}
                />
              </div>
            </Field>
            <div className="flex items-center h-10">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={lowOnly}
                  onChange={(e) => setLowOnly(e.target.checked)}
                  className="accent-[#b91c1c]"
                />
                Chỉ hiện nguyên liệu sắp hết / cảnh báo
              </label>
            </div>
            <div className="text-right text-[11px] text-ink-muted self-center">
              {lastRefreshed && (
                <span>Cập nhật lúc {lastRefreshed.toLocaleTimeString('vi-VN')}</span>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingRows rows={8} />
        ) : rows.length === 0 ? (
          <EmptyState title="Không có nguyên liệu phù hợp" description="Thử thay đổi bộ lọc chi nhánh hoặc từ khóa." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Chi nhánh</th>
                  <th className="text-left px-4 py-3 font-semibold">Mã NL</th>
                  <th className="text-left px-4 py-3 font-semibold">Tên nguyên liệu</th>
                  <th className="text-right px-4 py-3 font-semibold">Số lượng tồn</th>
                  <th className="text-right px-4 py-3 font-semibold">Mức cảnh báo</th>
                  <th className="text-left px-4 py-3 font-semibold">Đơn vị</th>
                  <th className="text-left px-4 py-3 font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr
                    key={`${r.MaCN}-${r.MaNL}`}
                    className={
                      r.isCritical
                        ? 'bg-danger-soft/60'
                        : r.isLow
                        ? 'bg-warn-soft/60'
                        : 'hover:bg-canvas/70'
                    }
                  >
                    <td className="px-4 py-3 text-xs text-ink-secondary">{r.TenCN}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">#{r.MaNL}</td>
                    <td className="px-4 py-3 font-medium text-ink">{r.TenNL}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                        r.isCritical ? 'text-danger' : r.isLow ? 'text-warn' : 'text-ink'
                      }`}
                    >
                      {formatNumber(r.SoLuongTon, 2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-ink-muted tabular-nums">
                      {formatNumber(r.MucCanhBao, 2)}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{r.DonViTinh}</td>
                    <td className="px-4 py-3 text-xs">
                      {r.isCritical ? (
                        <Badge className="bg-danger-soft text-danger border-red-200">
                          <AlertTriangle className="w-3 h-3" />
                          Nguy cấp
                        </Badge>
                      ) : r.isLow ? (
                        <Badge className="bg-warn-soft text-warn border-orange-200">
                          <AlertTriangle className="w-3 h-3" />
                          Sắp hết
                        </Badge>
                      ) : (
                        <Badge className="bg-matcha-soft text-matcha border-green-200">
                          <CheckCircle2 className="w-3 h-3" />
                          Đủ dùng
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
