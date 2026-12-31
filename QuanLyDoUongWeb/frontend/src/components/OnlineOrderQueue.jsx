import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Code2,
  Copy,
  Eye,
  MapPin,
  Phone,
  RefreshCw,
  Snowflake,
  Store,
  Truck,
} from 'lucide-react';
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
  EmptyState,
  ErrorBanner,
  LoadingRows,
  Modal,
  Pagination,
} from './ui.jsx';

const TABS = [
  { id: '', label: 'Tất cả' },
  { id: 'Đến lấy', label: 'Đến lấy' },
  { id: 'Giao hàng', label: 'Giao hàng' },
  { id: 'Tại quầy', label: 'Tại quầy' },
];

const DELIVERY_BADGE = {
  'Giao hàng': 'bg-blue-50 text-blue-800 border-blue-200',
  'Đến lấy': 'bg-amber-50 text-amber-800 border-amber-200',
  'Tại quầy': 'bg-subtle text-ink-secondary border-line',
};

const STATUS_BADGE = {
  'Chờ xác nhận': 'bg-amber-100 text-amber-900 border-amber-300',
  'Đang pha chế': 'bg-blue-100 text-blue-900 border-blue-300',
  'Đang giao': 'bg-purple-100 text-purple-900 border-purple-300',
  'Hoàn thành': 'bg-matcha-soft text-matcha border-green-200',
  'Đã hủy': 'bg-danger-soft text-danger border-red-200',
};

function getNextStep(order) {
  if (order.TrangThaiHD === 'Chờ xác nhận') {
    return { status: 'Đang pha chế', label: 'Bắt đầu pha chế' };
  }
  if (order.TrangThaiHD === 'Đang pha chế') {
    return order.HinhThucNhanHang === 'Giao hàng'
      ? { status: 'Đang giao', label: 'Bắt đầu giao' }
      : { status: 'Hoàn thành', label: 'Hoàn thành' };
  }
  if (order.TrangThaiHD === 'Đang giao') {
    return { status: 'Hoàn thành', label: 'Hoàn thành giao' };
  }
  return null;
}

export function OnlineOrderQueue({ branchId }) {
  const [deliveryType, setDeliveryType] = useState('');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, totalItems: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  const loadQueue = useCallback(async (targetPage = page, dt = deliveryType) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.orders({
        page: targetPage,
        pageSize: 15,
        branchId: branchId || '',
        deliveryType: dt,
      });
      setOrders(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 15, totalItems: 0, totalPages: 1 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, deliveryType, branchId]);

  useEffect(() => {
    loadQueue(page, deliveryType);
  }, [page, deliveryType, branchId]);

  const handleAdvanceStatus = async (orderId, nextStatus) => {
    setUpdatingId(orderId);
    setError(null);
    setNotice('');
    try {
      const res = await api.updateOrderStatus(orderId, nextStatus);
      setNotice(res.message);
      setOrders((prev) =>
        prev.map((o) => (o.MaHD === orderId ? { ...o, TrangThaiHD: nextStatus } : o))
      );
    } catch (err) {
      setError(err);
    } finally {
      setUpdatingId(null);
    }
  };

  const copyPhone = async (phone, key) => {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Lọc hình thức nhận hàng">
          {TABS.map((t) => {
            const active = deliveryType === t.id;
            return (
              <button
                key={t.id || 'all'}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setDeliveryType(t.id);
                  setPage(1);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  active
                    ? 'bg-brand text-white border-brand'
                    : 'bg-surface text-ink-secondary border-line-strong hover:bg-subtle'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <Button variant="secondary" size="sm" onClick={() => loadQueue(page, deliveryType)}>
          <RefreshCw className="w-3.5 h-3.5" />
          Làm mới hàng đợi
        </Button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-matcha-soft border border-green-200 text-matcha text-xs font-medium flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="underline">
            Đóng
          </button>
        </div>
      )}

      {error && (
        <ErrorBanner
          title="Không thể xử lý yêu cầu"
          code={error.code}
          message={error.message}
          onRetry={() => loadQueue(page, deliveryType)}
        />
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingRows rows={6} />
        ) : orders.length === 0 ? (
          <EmptyState
            title="Chưa có đơn hàng nào trong nhóm này"
            description="Đơn online (Đến lấy / Giao hàng) và đơn Tại quầy sẽ hiển thị ngay tại đây."
          />
        ) : (
          <>
            <div className="divide-y divide-line">
              {orders.map((ord) => {
                const hasSeparateIce = Boolean(
                  ord.GhiChuDonHang && ord.GhiChuDonHang.toLowerCase().includes('tách đá riêng')
                );
                const contactPhone = ord.SDTNguoiNhan || ord.SdtKH;
                const nextStep = getNextStep(ord);
                const canCancel = ['Chờ xác nhận', 'Đang pha chế'].includes(ord.TrangThaiHD);
                return (
                  <div
                    key={ord.MaHD}
                    className={`p-4 hover:bg-canvas/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      hasSeparateIce ? 'border-l-4 border-l-cyan-600 bg-cyan-50/30' : ''
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-brand">#{ord.MaHD}</span>
                        <Badge className={STATUS_BADGE[ord.TrangThaiHD] || STATUS_BADGE['Hoàn thành']}>
                          {ord.TrangThaiHD}
                        </Badge>
                        <Badge className={DELIVERY_BADGE[ord.HinhThucNhanHang] || DELIVERY_BADGE['Tại quầy']}>
                          {ord.HinhThucNhanHang === 'Giao hàng' && <Truck className="w-3 h-3" />}
                          {ord.HinhThucNhanHang === 'Đến lấy' && <Store className="w-3 h-3" />}
                          {ord.HinhThucNhanHang}
                        </Badge>
                        {ord.ThoiGianHenLay ? (
                          <Badge className="bg-amber-100 text-amber-900 border-amber-300 font-mono">
                            <Clock className="w-3 h-3" />
                            Hẹn: {formatDateTime(ord.ThoiGianHenLay)}
                          </Badge>
                        ) : (
                          ord.HinhThucNhanHang !== 'Tại quầy' && (
                            <Badge className="bg-matcha-soft text-matcha border-green-200">
                              Làm ngay (~25–30p)
                            </Badge>
                          )
                        )}
                        {hasSeparateIce && (
                          <Badge className="bg-cyan-100 text-cyan-900 border-cyan-300 font-bold">
                            <Snowflake className="w-3 h-3" />
                            TÁCH ĐÁ RIÊNG
                          </Badge>
                        )}
                        <span className="text-[11px] text-ink-muted font-mono">
                          Lập: {formatDateTime(ord.ThoiGianLap)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                        <span>
                          <strong>{ord.TenKH || 'Khách vãng lai'}</strong> ({ord.TongSoLy} ly)
                        </span>
                        {contactPhone && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-ink">
                            <Phone className="w-3 h-3 text-ink-muted" />
                            {contactPhone}
                            <button
                              type="button"
                              onClick={() => copyPhone(contactPhone, `phone-${ord.MaHD}`)}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-subtle hover:bg-brand-soft hover:text-brand text-[10px] font-sans font-medium"
                              title="Sao chép SĐT"
                            >
                              {copiedKey === `phone-${ord.MaHD}` ? (
                                <>
                                  <Check className="w-3 h-3 text-matcha" />
                                  Đã copy
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy SĐT
                                </>
                              )}
                            </button>
                          </span>
                        )}
                        {ord.DiaChiGiaoHang && (
                          <span className="inline-flex items-center gap-1 text-ink">
                            <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                            <span className="truncate max-w-md">{ord.DiaChiGiaoHang}</span>
                          </span>
                        )}
                      </div>

                      {ord.GhiChuDonHang && (
                        <div className="text-xs text-ink-secondary bg-subtle/80 px-2.5 py-1 rounded-md inline-block">
                          Ghi chú: <strong className="text-ink">{ord.GhiChuDonHang}</strong>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 shrink-0">
                      <div className="text-right mr-2">
                        <div className="text-sm font-bold text-ink tabular-nums">
                          {formatVND(ord.TongTien)}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {ord.PhuongThucTT}
                          {ord.PhiGiaoHang > 0 && ` • Ship ${formatVND(ord.PhiGiaoHang)}`}
                        </div>
                      </div>
                      {nextStep && (
                        <Button
                          size="sm"
                          disabled={updatingId === ord.MaHD}
                          onClick={() => handleAdvanceStatus(ord.MaHD, nextStep.status)}
                        >
                          {nextStep.label}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {canCancel && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={updatingId === ord.MaHD}
                          onClick={() => handleAdvanceStatus(ord.MaHD, 'Đã hủy')}
                          className="text-danger hover:bg-danger-soft"
                        >
                          Hủy
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => openDetail(ord.MaHD)}>
                        <Eye className="w-3.5 h-3.5" />
                        Chi tiết
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              pageSize={pagination.pageSize}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Chi tiết đơn hàng #${selectedOrder?.MaHD ?? ''}`}
        subtitle={selectedOrder?.TenCN || ''}
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowRawJson((p) => !p)}>
              <Code2 className="w-3.5 h-3.5" />
              {showRawJson ? 'Ẩn JSON gốc' : 'Xem TuyChonJSON'}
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
                <div className="text-ink-muted">Trạng thái</div>
                <Badge className={`mt-0.5 ${STATUS_BADGE[selectedOrder.TrangThaiHD] || ''}`}>
                  {selectedOrder.TrangThaiHD}
                </Badge>
              </div>
              <div>
                <div className="text-ink-muted">Hình thức nhận</div>
                <div className="font-semibold text-ink mt-0.5">{selectedOrder.HinhThucNhanHang}</div>
              </div>
              <div>
                <div className="text-ink-muted">Giờ hẹn</div>
                <div className="font-semibold text-ink mt-0.5">
                  {selectedOrder.ThoiGianHenLay ? formatDateTime(selectedOrder.ThoiGianHenLay) : 'Làm ngay'}
                </div>
              </div>
              <div>
                <div className="text-ink-muted">Phí giao hàng</div>
                <div className="font-semibold text-ink mt-0.5 tabular-nums">
                  {formatVND(selectedOrder.PhiGiaoHang || 0)}
                </div>
              </div>
              {selectedOrder.DiaChiGiaoHang && (
                <div className="col-span-2 sm:col-span-4">
                  <div className="text-ink-muted">Địa chỉ & SĐT người nhận</div>
                  <div className="font-semibold text-ink mt-0.5">
                    {selectedOrder.DiaChiGiaoHang} • {selectedOrder.SDTNguoiNhan}
                  </div>
                </div>
              )}
              {selectedOrder.GhiChuDonHang && (
                <div className="col-span-2 sm:col-span-4">
                  <div className="text-ink-muted">Ghi chú đơn hàng</div>
                  <div className="font-semibold text-brand mt-0.5">{selectedOrder.GhiChuDonHang}</div>
                </div>
              )}
            </div>

            <div className="border border-line rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-subtle text-ink-secondary">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Đồ uống</th>
                    <th className="text-right px-3 py-2 font-semibold">SL</th>
                    <th className="text-right px-3 py-2 font-semibold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {selectedOrder.items.map((item) => {
                    const parsed = parseDrinkOptions(item);
                    return (
                      <tr key={item.MaCTHD} className="align-top">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-ink">{item.TenDU}</div>
                          <div className="text-[11px] text-ink-muted mt-0.5">
                            {formatOptionsSummary(parsed)}
                          </div>
                          {showRawJson && (
                            <pre className="mt-2 p-2 rounded bg-slate-900 text-slate-100 text-[10px] font-mono overflow-x-auto max-w-[380px]">
                              {JSON.stringify(parsed, null, 2)}
                            </pre>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{item.SoLuong}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                          {formatVND(item.ThanhTien)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="text-right pt-2 border-t border-line">
              <span className="text-xs text-ink-muted mr-2">Tổng cộng:</span>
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
