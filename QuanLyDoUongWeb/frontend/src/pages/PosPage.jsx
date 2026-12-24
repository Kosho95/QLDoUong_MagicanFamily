import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../api.js';
import {
  formatDateTime,
  formatOptionsSummary,
  formatVND,
  parseDrinkOptions,
  TIER_BADGE_MAP,
} from '../utils/format.js';
import { DrinkOptionModal } from '../components/DrinkOptionModal.jsx';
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
  PageHeader,
} from '../components/ui.jsx';

const PAYMENT_METHODS = ['Tiền mặt', 'Chuyển khoản', 'Ví điện tử', 'Thẻ'];

export default function PosPage({ defaultBranchId = 1, onBranchChange, onOrderCreated, onNavigate }) {
  const [branches, setBranches] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [categories, setCategories] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [optionsGrouped, setOptionsGrouped] = useState({ Size: [], 'Đường': [], 'Đá': [], Topping: [] });

  const [branchId, setBranchId] = useState(defaultBranchId);
  const [employeeId, setEmployeeId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [drinkSearch, setDrinkSearch] = useState('');

  // Customer selection
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ hoTen: '', soDienThoai: '' });
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  // Cart & modals
  const [activeDrink, setActiveDrink] = useState(null);
  const [cart, setCart] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [checkoutError, setCheckoutError] = useState(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [brRes, catRes, drRes, optRes] = await Promise.all([
        api.branches(),
        api.categories(),
        api.drinks({ activeOnly: 1 }),
        api.options(),
      ]);
      const brList = (brRes.data || []).filter((b) => b.TrangThai);
      setBranches(brList);
      setCategories(catRes.data || []);
      setDrinks(drRes.data || []);
      setOptionsGrouped(optRes.grouped || {});

      const initialBranch = brList.some((b) => b.MaCN === branchId)
        ? branchId
        : brList[0]?.MaCN || 1;
      setBranchId(initialBranch);
      onBranchChange?.(initialBranch);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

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

  useEffect(() => {
    const q = customerSearch.trim();
    if (!q) {
      setCustomerResults([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .customers({ search: q, pageSize: 6 })
        .then((res) => setCustomerResults(res.data || []))
        .catch(() => setCustomerResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [customerSearch]);

  const filteredDrinks = useMemo(() => {
    return drinks.filter((d) => {
      if (selectedCategory && Number(d.MaDM) !== Number(selectedCategory)) return false;
      if (drinkSearch.trim() && !d.TenDU.toLowerCase().includes(drinkSearch.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [drinks, selectedCategory, drinkSearch]);

  const cartTotalPreview = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPricePreview * item.quantity, 0),
    [cart]
  );

  const handleAddToCart = (newItem) => {
    setCheckoutError(null);
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.key === newItem.key);
      if (idx === -1) return [...prev, newItem];
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: next[idx].quantity + newItem.quantity };
      return next;
    });
  };

  const updateCartQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleSetCartQty = (key, rawVal) => {
    const qty = Math.max(1, Number.parseInt(rawVal, 10) || 1);
    setCart((prev) => prev.map((item) => (item.key === key ? { ...item, quantity: qty } : item)));
  };

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    setCreatingCustomer(true);
    setCheckoutError(null);
    try {
      const res = await api.createCustomer(newCustomer);
      setSelectedCustomer(res.data);
      setCustomerSearch('');
      setCustomerResults([]);
      setNewCustomer({ hoTen: '', soDienThoai: '' });
      setShowQuickCustomer(false);
    } catch (err) {
      setCheckoutError(err);
    } finally {
      setCreatingCustomer(false);
    }
  };

  const handleCheckout = async () => {
    if (!cart.length) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const payload = {
        branchId: Number(branchId),
        employeeId: Number(employeeId),
        customerId: selectedCustomer ? Number(selectedCustomer.MaKH) : null,
        paymentMethod,
        // Chỉ gửi ID món, số lượng và tên tùy chọn — Backend tự tra giá chuẩn từ SQL Server
        items: cart.map((item) => ({
          drinkId: item.drinkId,
          quantity: item.quantity,
          options: item.options,
        })),
      };
      const res = await api.createOrder(payload);
      setReceipt(res);
      setShowRawJson(false);
      setCart([]);
      if (selectedCustomer && res.data?.DiemHienTai !== null && res.data?.DiemHienTai !== undefined) {
        setSelectedCustomer((prev) =>
          prev ? { ...prev, DiemTichLuy: res.data.DiemHienTai } : prev
        );
      }
      onOrderCreated?.();
    } catch (err) {
      setCheckoutError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bán hàng tại quầy (POS)"
        subtitle="Gọi trực tiếp Stored Procedure SP_TaoDonBanHang — giá & tồn kho được kiểm soát tại SQL Server."
        actions={
          <Button variant="secondary" size="sm" onClick={() => onNavigate?.('inventory')}>
            <Package className="w-3.5 h-3.5" />
            Xem tồn kho quầy
          </Button>
        }
      />

      {error && (
        <ErrorBanner
          title="Không tải được dữ liệu thực đơn"
          code={error.code}
          message={error.message}
          onRetry={loadInitial}
        />
      )}

      {/* Thanh chọn ngữ cảnh đơn hàng */}
      <Card>
        <CardBody className="py-3.5">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            <Field label="Chi nhánh lập đơn" htmlFor="pos-branch">
              <select
                id="pos-branch"
                value={branchId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setBranchId(id);
                  onBranchChange?.(id);
                }}
                className={inputClass}
              >
                {branches.map((b) => (
                  <option key={b.MaCN} value={b.MaCN}>
                    #{b.MaCN} — {b.TenCN}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Nhân viên (lọc đúng theo chi nhánh)" htmlFor="pos-emp">
              <select
                id="pos-emp"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className={inputClass}
              >
                {employees.map((e) => (
                  <option key={e.MaNV} value={e.MaNV}>
                    {e.HoTen} ({e.ViTri} • {e.CaLamViec})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Khách hàng thành viên" htmlFor="pos-customer">
              {selectedCustomer ? (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-brand-soft border border-brand-border text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">
                      {selectedCustomer.HoTen}{' '}
                      <span className="font-mono text-ink-muted">#{selectedCustomer.MaKH}</span>
                    </div>
                    <div className="text-ink-muted tabular-nums">
                      {selectedCustomer.SoDienThoai || 'Chưa có SĐT'} • {selectedCustomer.DiemTichLuy} điểm
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="text-brand hover:underline font-medium shrink-0"
                  >
                    Đổi
                  </button>
                </div>
              ) : (
                <div className="relative flex gap-1.5">
                  <input
                    id="pos-customer"
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Khách vãng lai (NULL) — tìm SĐT/tên..."
                    className={inputClass}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowQuickCustomer(true)}
                    title="Thêm nhanh khách hàng mới"
                    aria-label="Thêm nhanh khách hàng mới"
                    className="px-2.5 shrink-0"
                  >
                    <UserPlus className="w-4 h-4" />
                  </Button>
                  {customerResults.length > 0 && (
                    <div className="absolute left-0 right-10 top-full mt-1 z-20 bg-surface border border-line-strong rounded-xl shadow-pop overflow-hidden">
                      {customerResults.map((c) => (
                        <button
                          key={c.MaKH}
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(c);
                            setCustomerSearch('');
                            setCustomerResults([]);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-subtle flex items-center justify-between gap-2 border-b border-line last:border-b-0"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-ink truncate">{c.HoTen}</div>
                            <div className="text-ink-muted tabular-nums">{c.SoDienThoai || '—'}</div>
                          </div>
                          <Badge className={TIER_BADGE_MAP[c.HangThanhVien] || TIER_BADGE_MAP['Thường']}>
                            {c.DiemTichLuy} đ
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Field>

            <Field label="Phương thức thanh toán" htmlFor="pos-payment">
              <select
                id="pos-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </CardBody>
      </Card>

      {/* Main split: Menu grid + Cart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  selectedCategory === ''
                    ? 'bg-brand text-white border-brand'
                    : 'bg-surface text-ink-secondary border-line-strong hover:bg-subtle'
                }`}
              >
                Tất cả ({drinks.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.MaDM}
                  type="button"
                  onClick={() => setSelectedCategory(String(cat.MaDM))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    String(selectedCategory) === String(cat.MaDM)
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface text-ink-secondary border-line-strong hover:bg-subtle'
                  }`}
                >
                  {cat.TenDM}
                </button>
              ))}
            </div>
            <div className="relative sm:w-56">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={drinkSearch}
                onChange={(e) => setDrinkSearch(e.target.value)}
                placeholder="Tìm tên đồ uống..."
                className={`${inputClass} pl-8 py-1.5 text-xs`}
                aria-label="Tìm tên đồ uống"
              />
            </div>
          </div>

          {loading ? (
            <Card>
              <LoadingRows rows={6} />
            </Card>
          ) : filteredDrinks.length === 0 ? (
            <Card>
              <EmptyState title="Không tìm thấy đồ uống đang bán" description="Thử đổi danh mục hoặc từ khóa tìm kiếm." />
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredDrinks.map((drink) => (
                <button
                  key={drink.MaDU}
                  type="button"
                  onClick={() => setActiveDrink(drink)}
                  className="text-left bg-surface border border-line hover:border-brand hover:shadow-card rounded-xl p-4 transition-all flex flex-col justify-between gap-3 group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-subtle text-ink-secondary">
                        {drink.TenDM}
                      </span>
                      <span className="text-[11px] font-mono text-ink-muted">#{drink.MaDU}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-ink mt-2.5 group-hover:text-brand transition-colors">
                      {drink.TenDU}
                    </h3>
                    <p className="text-[11px] text-ink-muted mt-1">
                      {drink.SoNguyenLieu} nguyên liệu định lượng
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-line">
                    <span className="text-base font-bold text-brand tabular-nums">
                      {formatVND(drink.GiaCoBan)}
                    </span>
                    <span className="text-xs font-medium text-brand bg-brand-soft px-2.5 py-1 rounded-lg group-hover:bg-brand group-hover:text-white transition-colors">
                      Chọn tùy chọn
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cart sidebar */}
        <div className="xl:col-span-4 xl:sticky xl:top-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-brand" />
                <h2 className="text-sm font-semibold text-ink">Giỏ hàng hiện tại</h2>
              </div>
              <Badge className="bg-subtle text-ink-secondary border-line tabular-nums">
                {cart.reduce((s, i) => s + i.quantity, 0)} ly
              </Badge>
            </CardHeader>

            {checkoutError && (
              <div className="p-4 pb-0">
                <ErrorBanner
                  title={
                    checkoutError.details?.rolledBack
                      ? 'Giao dịch đã được ROLLBACK bởi SQL Server'
                      : 'Đặt hàng thất bại'
                  }
                  code={checkoutError.code}
                  message={checkoutError.message}
                  onDismiss={() => setCheckoutError(null)}
                />
              </div>
            )}

            <CardBody className="space-y-3">
              {cart.length === 0 ? (
                <div className="py-8 text-center text-xs text-ink-muted">
                  Chưa có ly nước nào. Bấm vào đồ uống bên trái để chọn Size, Đường, Đá và Topping.
                </div>
              ) : (
                <ul className="divide-y divide-line -my-2">
                  {cart.map((item) => (
                    <li key={item.key} className="py-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink leading-snug">
                            {item.tenDU}
                          </div>
                          <div className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                            Size {item.options.size} • Đường {item.options.duong} • {item.options.da}
                            {item.options.topping.length > 0 &&
                              ` • + ${item.options.topping.join(', ')}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((x) => x.key !== item.key))}
                          aria-label={`Xóa ${item.tenDU}`}
                          className="p-1 text-ink-muted hover:text-danger rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center border border-line-strong rounded-md bg-canvas">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, -1)}
                            className="p-1 hover:bg-subtle"
                            aria-label="Giảm 1"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={999999}
                            value={item.quantity}
                            onChange={(e) => handleSetCartQty(item.key, e.target.value)}
                            className="w-14 text-center text-xs font-semibold bg-transparent tabular-nums focus:outline-none"
                            aria-label="Số lượng"
                          />
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, 1)}
                            className="p-1 hover:bg-subtle"
                            aria-label="Tăng 1"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-ink tabular-nums">
                          {formatVND(item.unitPricePreview * item.quantity)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-3 border-t border-line space-y-2">
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span>Điểm thưởng dự kiến (10.000đ = 1đ)</span>
                  <span className="font-mono font-medium text-ink tabular-nums">
                    {selectedCustomer ? `+${Math.floor(cartTotalPreview / 10000)} điểm` : 'Khách vãng lai'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">Tạm tính (xem trước)</span>
                  <span className="text-lg font-bold text-brand tabular-nums">
                    {formatVND(cartTotalPreview)}
                  </span>
                </div>
                <Button
                  className="w-full"
                  size="lg"
                  disabled={!cart.length || !employeeId || submitting}
                  onClick={handleCheckout}
                >
                  {submitting ? 'Đang gọi SP_TaoDonBanHang...' : 'Thanh toán & Lưu vào SQL Server'}
                </Button>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCart([]);
                      setCheckoutError(null);
                    }}
                    className="w-full text-xs text-ink-muted hover:text-danger py-1"
                  >
                    Xóa toàn bộ giỏ hàng
                  </button>
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <DrinkOptionModal
        drink={activeDrink}
        optionsGrouped={optionsGrouped}
        onClose={() => setActiveDrink(null)}
        onAdd={handleAddToCart}
      />

      <Modal
        open={showQuickCustomer}
        onClose={() => setShowQuickCustomer(false)}
        title="Thêm nhanh khách hàng thành viên"
        subtitle="Lưu trực tiếp vào bảng dbo.KhachHang (mặc định 0 điểm, hạng Thường)"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleQuickCreateCustomer} className="space-y-4">
          <Field label="Họ và tên" htmlFor="qc-name" required>
            <input
              id="qc-name"
              type="text"
              required
              maxLength={100}
              value={newCustomer.hoTen}
              onChange={(e) => setNewCustomer((p) => ({ ...p, hoTen: e.target.value }))}
              placeholder="Ví dụ: Nguyễn Văn An"
              className={inputClass}
            />
          </Field>
          <Field label="Số điện thoại" htmlFor="qc-phone">
            <input
              id="qc-phone"
              type="tel"
              maxLength={15}
              value={newCustomer.soDienThoai}
              onChange={(e) => setNewCustomer((p) => ({ ...p, soDienThoai: e.target.value }))}
              placeholder="09xxxxxxxx"
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowQuickCustomer(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={creatingCustomer}>
              {creatingCustomer ? 'Đang lưu...' : 'Tạo & Chọn khách'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title={`Biên lai hóa đơn #${receipt?.data?.MaHD ?? ''}`}
        subtitle="Dữ liệu được đọc lại trực tiếp từ dbo.HoaDon & dbo.ChiTietHoaDon sau khi Transaction COMMIT"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowRawJson((prev) => !prev)}>
              <Code2 className="w-3.5 h-3.5" />
              {showRawJson ? 'Ẩn JSON gốc' : 'Xem TuyChonJSON gốc'}
            </Button>
            <Button
              variant="subtle"
              size="sm"
              onClick={() => {
                setReceipt(null);
                onNavigate?.('inventory');
              }}
            >
              <Package className="w-3.5 h-3.5" />
              Đối chiếu tồn kho ngay
            </Button>
            <Button onClick={() => setReceipt(null)}>Đóng</Button>
          </>
        }
      >
        {receipt?.data && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-matcha-soft border border-green-200 text-matcha flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-semibold text-sm">{receipt.message}</div>
                <div className="text-green-800 mt-0.5">
                  Mã hóa đơn mới: <strong className="font-mono">#{receipt.data.MaHD}</strong> •{' '}
                  {formatDateTime(receipt.data.ThoiGianLap)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-canvas p-3.5 rounded-xl border border-line">
              <div>
                <div className="text-ink-muted">Chi nhánh</div>
                <div className="font-semibold text-ink mt-0.5">{receipt.data.TenCN}</div>
              </div>
              <div>
                <div className="text-ink-muted">Nhân viên</div>
                <div className="font-semibold text-ink mt-0.5">{receipt.data.TenNV}</div>
              </div>
              <div>
                <div className="text-ink-muted">Khách hàng</div>
                <div className="font-semibold text-ink mt-0.5">
                  {receipt.data.TenKH ? `${receipt.data.TenKH}` : 'Khách vãng lai'}
                </div>
              </div>
              <div>
                <div className="text-ink-muted">Thanh toán</div>
                <div className="font-semibold text-ink mt-0.5">{receipt.data.PhuongThucTT}</div>
              </div>
            </div>

            <div className="border border-line rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-subtle text-ink-secondary">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Món / Tùy chọn</th>
                    <th className="text-right px-3 py-2 font-semibold">SL</th>
                    <th className="text-right px-3 py-2 font-semibold">Đơn giá gốc</th>
                    <th className="text-right px-3 py-2 font-semibold">Phụ thu</th>
                    <th className="text-right px-3 py-2 font-semibold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {receipt.data.items.map((item) => {
                    const parsed = parseDrinkOptions(item);
                    return (
                      <tr key={item.MaCTHD} className="align-top">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-ink">{item.TenDU}</div>
                          <div className="text-[11px] text-ink-muted mt-0.5">
                            {formatOptionsSummary(parsed)}
                          </div>
                          {showRawJson && (
                            <pre className="mt-2 p-2 rounded bg-slate-900 text-slate-100 text-[10px] font-mono overflow-x-auto max-w-[340px]">
                              {JSON.stringify(parsed, null, 2)}
                            </pre>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{item.SoLuong}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatVND(item.DonGiaCoBan)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatVND(item.TienTuyChon)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                          {formatVND(item.ThanhTien)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-line">
              <div className="text-xs text-ink-secondary">
                {receipt.data.MaKH ? (
                  <span>
                    Điểm tích lũy khách hàng:{' '}
                    <strong className="font-mono text-matcha">+{receipt.data.pointsEarned} điểm</strong>{' '}
                    → Tổng hiện tại: <strong className="tabular-nums">{receipt.data.DiemHienTai} điểm</strong>
                  </span>
                ) : (
                  <span>Đơn khách vãng lai (MaKH = NULL)</span>
                )}
              </div>
              <div className="text-right">
                <span className="text-xs text-ink-muted mr-2">Tổng tiền lưu DB:</span>
                <span className="text-xl font-bold text-brand tabular-nums">
                  {formatVND(receipt.data.TongTien)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
