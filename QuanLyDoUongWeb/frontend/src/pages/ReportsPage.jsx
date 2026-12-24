import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api.js';
import { formatNumber, formatVND } from '../utils/format.js';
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
  PageHeader,
} from '../components/ui.jsx';

export default function ReportsPage() {
  const [branches, setBranches] = useState([]);
  const [dateRange, setDateRange] = useState(null);
  const [filters, setFilters] = useState({ branchId: '', fromDate: '', toDate: '' });

  const [summary, setSummary] = useState(null);
  const [pivot, setPivot] = useState({ branches: [], rows: [] });
  const [topDrinks, setTopDrinks] = useState([]);
  const [toppings, setToppings] = useState([]);
  const [sizes, setSizes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.branches(), api.reportDateRange()])
      .then(([brRes, drRes]) => {
        setBranches(brRes.data || []);
        setDateRange(drRes.data || null);
      })
      .catch(() => {});
  }, []);

  const loadReports = useCallback(async (activeFilters = filters) => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, pivRes, topRes, tpRes, szRes] = await Promise.all([
        api.reportSummary(activeFilters),
        api.reportPivot(activeFilters),
        api.reportTopDrinks({ ...activeFilters, limit: 3 }),
        api.reportToppings(activeFilters),
        api.reportSizes(activeFilters),
      ]);
      setSummary(sumRes);
      setPivot(pivRes);
      setTopDrinks(topRes.data || []);
      setToppings(tpRes.data || []);
      setSizes(szRes.data || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadReports(filters);
  }, []);

  const handleApply = (e) => {
    e.preventDefault();
    loadReports(filters);
  };

  const handleReset = () => {
    const empty = { branchId: '', fromDate: '', toDate: '' };
    setFilters(empty);
    loadReports(empty);
  };

  const branchChartData = (summary?.byBranch || []).map((b) => ({
    name: b.TenCN.replace('Chi nhánh ', 'CN '),
    doanhThuTrieu: Number((b.DoanhThu / 1_000_000).toFixed(2)),
    raw: b.DoanhThu,
    soHoaDon: b.SoHoaDon,
  }));

  const slotChartData = (summary?.byTimeSlot || []).map((s) => ({
    name: s.KhungGio,
    doanhThuTrieu: Number((s.DoanhThu / 1_000_000).toFixed(2)),
    raw: s.DoanhThu,
    soHoaDon: s.SoHoaDon,
  }));

  const formatTooltip = (value, _name, item) => [
    `${formatVND(item?.payload?.raw || value * 1_000_000)} (${formatNumber(item?.payload?.soHoaDon || 0)} HĐ)`,
    'Doanh thu',
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Báo cáo nhanh & Phân tích nâng cao"
        subtitle={
          dateRange
            ? `Khai thác ${Number(dateRange.totalOrders).toLocaleString('vi-VN')} hóa đơn (${dateRange.minDate || '—'} → ${dateRange.maxDate || '—'}) bằng PIVOT, DENSE_RANK() và OPENJSON.`
            : 'Khai thác dữ liệu bằng SQL Server PIVOT, DENSE_RANK() và OPENJSON.'
        }
        actions={
          <Button variant="secondary" size="sm" onClick={() => loadReports(filters)}>
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới báo cáo
          </Button>
        }
      />

      {error && (
        <ErrorBanner
          title="Không tải được báo cáo"
          code={error.code}
          message={error.message}
          onRetry={() => loadReports(filters)}
        />
      )}

      <Card>
        <CardBody className="py-3.5">
          <form onSubmit={handleApply} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <Field label="Lọc chi nhánh" htmlFor="rep-branch">
              <select
                id="rep-branch"
                value={filters.branchId}
                onChange={(e) => setFilters((p) => ({ ...p, branchId: e.target.value }))}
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
            <Field label="Từ ngày" htmlFor="rep-from">
              <input
                id="rep-from"
                type="date"
                value={filters.fromDate}
                onChange={(e) => setFilters((p) => ({ ...p, fromDate: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Đến ngày" htmlFor="rep-to">
              <input
                id="rep-to"
                type="date"
                value={filters.toDate}
                onChange={(e) => setFilters((p) => ({ ...p, toDate: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                <Search className="w-3.5 h-3.5" />
                Áp dụng
              </Button>
              <Button variant="secondary" onClick={handleReset}>
                Tất cả
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {loading ? (
        <Card>
          <LoadingRows rows={8} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardBody className="py-4">
                <div className="text-xs text-ink-muted">Tổng doanh thu</div>
                <div className="text-2xl font-bold text-brand mt-1 tabular-nums">
                  {formatVND(summary?.totals?.TongDoanhThu || 0)}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="py-4">
                <div className="text-xs text-ink-muted">Tổng số hóa đơn</div>
                <div className="text-2xl font-bold text-ink mt-1 tabular-nums">
                  {formatNumber(summary?.totals?.SoHoaDon || 0)}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="py-4">
                <div className="text-xs text-ink-muted">Tổng số ly bán ra</div>
                <div className="text-2xl font-bold text-ink mt-1 tabular-nums">
                  {formatNumber(summary?.totals?.TongSoLy || 0)}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="py-4">
                <div className="text-xs text-ink-muted">Giá trị TB / hóa đơn</div>
                <div className="text-2xl font-bold text-ink mt-1 tabular-nums">
                  {formatVND(summary?.totals?.GiaTriTB || 0)}
                </div>
              </CardBody>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <h2 className="text-sm font-semibold text-ink">Doanh thu theo chi nhánh</h2>
                  <p className="text-[11px] text-ink-muted">Đơn vị trục tung: triệu VNĐ</p>
                </div>
              </CardHeader>
              <CardBody>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={branchChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd4" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5a4b41' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#5a4b41' }} />
                      <Tooltip formatter={formatTooltip} />
                      <Bar dataKey="doanhThuTrieu" fill="#7c3a1d" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <h2 className="text-sm font-semibold text-ink">Doanh thu theo khung giờ</h2>
                  <p className="text-[11px] text-ink-muted">Hỗ trợ xếp ca Barista theo giờ cao điểm</p>
                </div>
              </CardHeader>
              <CardBody>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={slotChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd4" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5a4b41' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#5a4b41' }} />
                      <Tooltip formatter={formatTooltip} />
                      <Bar dataKey="doanhThuTrieu" fill="#b45309" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader>
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Bảng xoay PIVOT: Doanh thu Danh mục × Chi nhánh
                </h2>
                <p className="text-[11px] text-ink-muted font-mono">
                  SQL Server PIVOT (SUM(ThanhTien) FOR MaCN IN (...))
                </p>
              </div>
            </CardHeader>
            {pivot.rows.length === 0 ? (
              <EmptyState title="Không có dữ liệu PIVOT trong bộ lọc này" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Danh mục</th>
                      {pivot.branches.map((b) => (
                        <th key={b.MaCN} className="text-right px-4 py-3 font-semibold whitespace-nowrap">
                          {b.TenCN}
                        </th>
                      ))}
                      <th className="text-right px-4 py-3 font-semibold bg-brand-soft text-brand">
                        Tổng cộng
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {pivot.rows.map((row) => (
                      <tr key={row.MaDM} className="hover:bg-canvas/70">
                        <td className="px-4 py-3 font-semibold text-ink">{row.TenDM}</td>
                        {pivot.branches.map((b) => (
                          <td key={b.MaCN} className="px-4 py-3 text-right text-xs tabular-nums">
                            {formatVND(row.byBranch[b.MaCN] || 0)}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right font-bold text-brand bg-brand-soft/40 tabular-nums whitespace-nowrap">
                          {formatVND(row.TongCong)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className="xl:col-span-7 overflow-hidden">
              <CardHeader>
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    Top 3 món bán chạy theo từng chi nhánh
                  </h2>
                  <p className="text-[11px] text-ink-muted font-mono">
                    DENSE_RANK() OVER (PARTITION BY cn.MaCN ORDER BY SUM(SoLuong) DESC)
                  </p>
                </div>
              </CardHeader>
              {topDrinks.length === 0 ? (
                <EmptyState title="Chưa có dữ liệu xếp hạng" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-subtle text-ink-secondary uppercase tracking-wide">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-semibold">Chi nhánh</th>
                        <th className="text-center px-3 py-2.5 font-semibold">Hạng</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Đồ uống</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Tổng ly</th>
                        <th className="text-right px-4 py-2.5 font-semibold">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {topDrinks.map((row) => (
                        <tr key={`${row.MaCN}-${row.MaDU}`} className="hover:bg-canvas/70">
                          <td className="px-4 py-2.5 text-ink-secondary">{row.TenCN}</td>
                          <td className="px-3 py-2.5 text-center">
                            <Badge
                              className={
                                row.ThuHang === 1
                                  ? 'bg-accent-soft text-amber-900 border-amber-200 font-bold'
                                  : 'bg-subtle text-ink-secondary border-line'
                              }
                            >
                              #{row.ThuHang}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-ink">{row.TenDU}</div>
                            <div className="text-[11px] text-ink-muted">{row.TenDM}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {formatNumber(row.TongLyBanRa)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-brand tabular-nums whitespace-nowrap">
                            {formatVND(row.DoanhThuMon)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="xl:col-span-5 space-y-4">
              <Card className="overflow-hidden">
                <CardHeader>
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Topping ưa chuộng (OPENJSON)</h2>
                    <p className="text-[11px] text-ink-muted font-mono">
                      CROSS APPLY OPENJSON(TuyChonJSON, &apos;$.topping&apos;)
                    </p>
                  </div>
                </CardHeader>
                {toppings.length === 0 ? (
                  <EmptyState title="Chưa có dữ liệu topping" />
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-subtle text-ink-secondary uppercase tracking-wide">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-semibold">Topping</th>
                        <th className="text-right px-3 py-2.5 font-semibold">Lượt gọi</th>
                        <th className="text-right px-4 py-2.5 font-semibold">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {toppings.map((tp) => (
                        <tr key={tp.TenTopping} className="hover:bg-canvas/70">
                          <td className="px-4 py-2.5 font-semibold text-ink">{tp.TenTopping}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {formatNumber(tp.SoLuotGoiThem)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-brand tabular-nums">
                            {formatVND(tp.DoanhThuTopping)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>

              <Card className="overflow-hidden">
                <CardHeader>
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Tỷ lệ chọn Size (JSON_VALUE)</h2>
                    <p className="text-[11px] text-ink-muted font-mono">
                      JSON_VALUE(TuyChonJSON, &apos;$.size.ten&apos;)
                    </p>
                  </div>
                </CardHeader>
                <table className="w-full text-xs">
                  <thead className="bg-subtle text-ink-secondary uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Size</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Tổng số ly</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {sizes.map((sz) => (
                      <tr key={sz.KichCoLy} className="hover:bg-canvas/70">
                        <td className="px-4 py-2.5 font-semibold text-ink">Size {sz.KichCoLy}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatNumber(sz.TongSoLy)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          {formatVND(sz.TongDoanhThu)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
