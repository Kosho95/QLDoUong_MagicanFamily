import React, { useCallback, useEffect, useState } from 'react';
import { Code2, Eye, RefreshCw, Search } from 'lucide-react';
import { api } from '../api.js';
import {
  formatDateTime,
  formatOptionsSummary,
  formatVND,
  parseDrinkOptions,
} from '../utils/format.js';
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

export default function OrdersPage() {
  const [branches, setBranches] = useState([]);
  const [filters, setFilters] = useState({
    branchId: '',
    orderId: '',
    phone: '',
    fromDate: '',
    toDate: '',
  });
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize, totalItems: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    api.branches().then((res) => setBranches(res.data || [])).catch(() => {});
  }, []);

  const loadOrders = useCallback(async (targetPage = page, activeFilters = filters) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.orders({
        page: targetPage,
        pageSize,
        branchId: activeFilters.branchId,
        orderId: activeFilters.orderId,
        phone: activeFilters.phone,
        fromDate: activeFilters.fromDate,
        toDate: activeFilters.toDate,
      });
      setOrders(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize, totalItems: 0, totalPages: 1 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    loadOrders(page, filters);
  }, [page]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadOrders(1, filters);
  };

  const handleReset = () => {
    const empty = { branchId: '', orderId: '', phone: '', fromDate: '', toDate: '' };
    setFilters(empty);
    setPage(1);
    loadOrders(1, empty);
  };

  const openDetail = async (orderId) => {
    setLoadingDetail(true);
    setShowRawJson(false);
    setSelectedOrder({ MaHD: orderId });
    try {
      const res = await api.orderDetail(orderId);
      setSelectedOrder(res.data);
    } catch (err) {
      setError(err);
      setSelectedOrder(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lịch sử đơn hàng"
        subtitle="Phân trang phía server trên dbo.HoaDon — chỉ đọc để bảo toàn toàn vẹn tồn kho."
        actions={
          <Button variant="secondary" size="sm" onClick={() => loadOrders(page, filters)}>
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </Button>
        }
      />

      {error && (
        <ErrorBanner
          title="Lỗi tải danh sách hóa đơn"
          code={error.code}
          message={error.message}
          onRetry={() => loadOrders(page, filters)}
        />
      )}

      <Card>
        <CardBody className="py-3.5">
          <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <Field label="Chi nhánh" htmlFor="ord-branch">
              <select
                id="ord-branch"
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
            <Field label="Mã hóa đơn" htmlFor="ord-id">
              <input
                id="ord-id"
                type="number"
                min={1}
                placeholder="VD: 12001"
                value={filters.orderId}
                onChange={(e) => setFilters((p) => ({ ...p, orderId: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="SĐT khách hàng" htmlFor="ord-phone">
              <input
                id="ord-phone"
                type="text"
                placeholder="098..."
                value={filters.phone}
                onChange={(e) => setFilters((p) => ({ ...p, phone: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Từ ngày" htmlFor="ord-from">
              <input
                id="ord-from"
                type="date"
                value={filters.fromDate}
                onChange={(e) => setFilters((p) => ({ ...p, fromDate: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Đến ngày" htmlFor="ord-to">
              <input
                id="ord-to"
                type="date"
                value={filters.toDate}
                onChange={(e) => setFilters((p) => ({ ...p, toDate: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                <Search className="w-3.5 h-3.5" />
                Lọc
              </Button>
              <Button variant="secondary" onClick={handleReset}>
                Đặt lại
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingRows rows={8} />
        ) : orders.length === 0 ? (
          <EmptyState
            title="Không có hóa đơn phù hợp"
            description="Thử mở rộng khoảng ngày hoặc xóa bộ lọc tìm kiếm."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Mã HĐ</th>
                    <th className="text-left px-4 py-3 font-semibold">Thời gian lập</th>
                    <th className="text-left px-4 py-3 font-semibold">Chi nhánh</th>
                    <th className="text-left px-4 py-3 font-semibold">Nhân viên</th>
                    <th className="text-left px-4 py-3 font-semibold">Khách hàng</th>
                    <th className="text-right px-4 py-3 font-semibold">Số ly</th>
                    <th className="text-left px-4 py-3 font-semibold">PTTT</th>
                    <th className="text-right px-4 py-3 font-semibold">Tổng tiền</th>
                    <th className="text-center px-4 py-3 font-semibold">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.map((order) => (
                    <tr
                      key={order.MaHD}
                      onClick={() => openDetail(order.MaHD)}
                      className="hover:bg-canvas/80 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-brand tabular-nums">
                        #{order.MaHD}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                        {formatDateTime(order.ThoiGianLap)}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink max-w-[180px] truncate">{order.TenCN}</td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">{order.TenNV}</td>
                      <td className="px-4 py-3 text-xs">
                        {order.TenKH ? (
                          <div>
                            <div className="font-medium text-ink">{order.TenKH}</div>
                            <div className="text-ink-muted tabular-nums">{order.SdtKH || '—'}</div>
                          </div>
                        ) : (
                          <span className="text-ink-muted italic">Khách vãng lai</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-medium tabular-nums">
                        {order.TongSoLy}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <Badge className="bg-subtle text-ink-secondary border-line">
                          {order.PhuongThucTT}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {formatVND(order.TongTien)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(order.MaHD);
                          }}
                          aria-label={`Xem chi tiết hóa đơn ${order.MaHD}`}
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
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Chi tiết hóa đơn #${selectedOrder?.MaHD ?? ''}`}
        subtitle={
          selectedOrder?.ThoiGianLap
            ? `${formatDateTime(selectedOrder.ThoiGianLap)} • ${selectedOrder.TenCN || ''}`
            : 'Đang tải...'
        }
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowRawJson((p) => !p)}>
              <Code2 className="w-3.5 h-3.5" />
              {showRawJson ? 'Ẩn JSON gốc' : 'Xem JSON gốc'}
            </Button>
            <Button onClick={() => setSelectedOrder(null)}>Đóng</Button>
          </>
        }
      >
        {loadingDetail || !selectedOrder?.items ? (
          <LoadingRows rows={4} />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-canvas p-3.5 rounded-xl border border-line">
              <div>
                <div className="text-ink-muted">Nhân viên</div>
                <div className="font-semibold text-ink mt-0.5">{selectedOrder.TenNV}</div>
              </div>
              <div>
                <div className="text-ink-muted">Khách hàng</div>
                <div className="font-semibold text-ink mt-0.5">
                  {selectedOrder.TenKH ? `${selectedOrder.TenKH}` : 'Khách vãng lai (NULL)'}
                </div>
              </div>
              <div>
                <div className="text-ink-muted">Phương thức TT</div>
                <div className="font-semibold text-ink mt-0.5">{selectedOrder.PhuongThucTT}</div>
              </div>
              <div>
                <div className="text-ink-muted">Trạng thái</div>
                <Badge className="bg-matcha-soft text-matcha border-green-200 mt-0.5">
                  {selectedOrder.TrangThaiHD}
                </Badge>
              </div>
            </div>

            <div className="border border-line rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-subtle text-ink-secondary">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Đồ uống & Tùy chọn JSON</th>
                    <th className="text-right px-3 py-2 font-semibold">SL</th>
                    <th className="text-right px-3 py-2 font-semibold">Đơn giá (snapshot)</th>
                    <th className="text-right px-3 py-2 font-semibold">Tiền tùy chọn</th>
                    <th className="text-right px-3 py-2 font-semibold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {selectedOrder.items.map((item) => {
                    const parsed = parseDrinkOptions(item);
                    return (
                      <tr key={item.MaCTHD} className="align-top">
                        <td className="px-3 py-3">
                          <div className="font-semibold text-ink">
                            {item.TenDU}{' '}
                            <span className="font-normal text-ink-muted">({item.TenDM})</span>
                          </div>
                          <div className="text-[11px] text-ink-secondary mt-1">
                            {formatOptionsSummary(parsed)}
                          </div>
                          {parsed && !showRawJson && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {parsed.size && (
                                <Badge className="bg-surface text-ink-secondary border-line-strong">
                                  Size {parsed.size.ten} (+{formatVND(parsed.size.gia || 0)})
                                </Badge>
                              )}
                              {parsed.duong && (
                                <Badge className="bg-surface text-ink-secondary border-line-strong">
                                  Đường {parsed.duong.ten}
                                </Badge>
                              )}
                              {parsed.da && (
                                <Badge className="bg-surface text-ink-secondary border-line-strong">
                                  {parsed.da.ten}
                                </Badge>
                              )}
                              {Array.isArray(parsed.topping) &&
                                parsed.topping.map((tp, i) => (
                                  <Badge key={i} className="bg-accent-soft text-amber-900 border-amber-200">
                                    {tp.ten} (+{formatVND(tp.gia || 0)})
                                  </Badge>
                                ))}
                            </div>
                          )}
                          {showRawJson && (
                            <pre className="mt-2 p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-w-[420px]">
                              {item.TuyChonJSON
                                ? JSON.stringify(parsed ?? item.TuyChonJSON, null, 2)
                                : 'NULL'}
                            </pre>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{item.SoLuong}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatVND(item.DonGiaCoBan)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatVND(item.TienTuyChon)}</td>
                        <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums">
                          {formatVND(item.ThanhTien)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-line">
              <span className="text-xs text-ink-muted">Tổng thanh toán (PERSISTED sum):</span>
              <span className="text-xl font-bold text-brand tabular-nums">
                {formatVND(selectedOrder.TongTien)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
