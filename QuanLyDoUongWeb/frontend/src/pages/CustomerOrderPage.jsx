import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Code2,
  Coffee,
  History,
  KeyRound,
  LogIn,
  LogOut,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Snowflake,
  Sparkles,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import { api } from '../api.js';
import { getHomePathForRole, useAuth } from '../context/AuthContext.jsx';
import { ChangePasswordModal } from '../components/ChangePasswordModal.jsx';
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
} from '../components/ui.jsx';

const PAYMENT_METHODS = ['Tiền mặt', 'Chuyển khoản', 'Ví điện tử', 'Thẻ'];
const QUICK_NOTE_TAGS = ['Tách đá riêng', 'Không lấy ống hút', 'Gọi trước khi giao'];

function previewShippingFee(hinhThuc, subtotal) {
  if (hinhThuc !== 'Giao hàng' || subtotal <= 0) return 0;
  if (subtotal >= 200000) return 0;
  if (subtotal >= 100000) return 10000;
  return 20000;
}

function defaultScheduleDateTime() {
  const d = new Date();
  const hh = Math.min(21, Math.max(7, d.getHours() + 1));
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hh)}:00`;
}

export default function CustomerOrderPage() {
  const { user, logout, refreshMe } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('order'); // 'order' | 'my-orders'
  const [branches, setBranches] = useState([]);
  const [categories, setCategories] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [optionsGrouped, setOptionsGrouped] = useState({});

  const [selectedCategory, setSelectedCategory] = useState('');
  const [drinkSearch, setDrinkSearch] = useState('');
  const [activeDrink, setActiveDrink] = useState(null);
  const [cart, setCart] = useState([]);

  // Delivery & Checkout state
  const [hinhThucNhanHang, setHinhThucNhanHang] = useState('Giao hàng');
  const [branchId, setBranchId] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('Chuyển khoản');
  const [scheduleMode, setScheduleMode] = useState('now'); // 'now' | 'scheduled'
  const [thoiGianHenLay, setThoiGianHenLay] = useState(defaultScheduleDateTime);
  const [diaChiGiaoHang, setDiaChiGiaoHang] = useState('');
  const [sdtNguoiNhan, setSdtNguoiNhan] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [freeNote, setFreeNote] = useState('');
  const [loadingLastAddr, setLoadingLastAddr] = useState(false);
  const [lastAddrHint, setLastAddrHint] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [checkoutError, setCheckoutError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [showRawJson, setShowRawJson] = useState(false);

  // My orders & password modal
  const [myOrders, setMyOrders] = useState([]);
  const [loadingMyOrders, setLoadingMyOrders] = useState(false);
  const [showChangePwd, setShowChangePwd] = useState(false);

  const getTierProgress = (points = 0) => {
    const p = Number(points) || 0;
    if (p >= 1000) return { current: 'Kim Cương', next: null, remaining: 0, pct: 100 };
    if (p >= 500) return { current: 'Vàng', next: 'Kim Cương', remaining: 1000 - p, pct: Math.round(((p - 500) / 500) * 100) };
    if (p >= 200) return { current: 'Bạc', next: 'Vàng', remaining: 500 - p, pct: Math.round(((p - 200) / 300) * 100) };
    return { current: 'Thường', next: 'Bạc', remaining: 200 - p, pct: Math.round((p / 200) * 100) };
  };

  const renderOrderStepper = (ord) => {
    if (ord.TrangThaiHD === 'Đã hủy') {
      return <Badge className="bg-danger-soft text-danger border-red-200">Đơn đã hủy</Badge>;
    }
    const steps =
      ord.HinhThucNhanHang === 'Giao hàng'
        ? ['Chờ xác nhận', 'Đang pha chế', 'Đang giao', 'Hoàn thành']
        : ['Chờ xác nhận', 'Đang pha chế', 'Hoàn thành'];
    const curIdx = Math.max(0, steps.indexOf(ord.TrangThaiHD));
    return (
      <div className="flex items-center gap-1.5 flex-wrap mt-2">
        {steps.map((st, idx) => {
          const done = idx < curIdx;
          const active = idx === curIdx;
          return (
            <React.Fragment key={st}>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  active
                    ? 'bg-brand text-white border-brand'
                    : done
                    ? 'bg-matcha-soft text-matcha border-green-200'
                    : 'bg-subtle text-ink-muted border-line'
                }`}
              >
                {done ? `✓ ${st}` : st}
              </span>
              {idx < steps.length - 1 && (
                <span className={`w-4 h-0.5 ${done ? 'bg-green-500' : 'bg-line-strong'}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  const loadMenu = useCallback(async () => {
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
      if (brList.length) setBranchId(brList[0].MaCN);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    if (user?.soDienThoai && !sdtNguoiNhan) {
      setSdtNguoiNhan(user.soDienThoai);
    }
  }, [user?.soDienThoai]);

  const loadMyOrders = useCallback(async () => {
    if (!user || user.vaiTro !== 'KhachHang') return;
    setLoadingMyOrders(true);
    try {
      const res = await api.orders({ page: 1, pageSize: 20 });
      setMyOrders(res.data || []);
    } catch {
      setMyOrders([]);
    } finally {
      setLoadingMyOrders(false);
    }
  }, [user]);

  useEffect(() => {
    if (tab === 'my-orders') loadMyOrders();
  }, [tab, loadMyOrders]);

  const filteredDrinks = useMemo(() => {
    return drinks.filter((d) => {
      if (selectedCategory && Number(d.MaDM) !== Number(selectedCategory)) return false;
      if (drinkSearch.trim() && !d.TenDU.toLowerCase().includes(drinkSearch.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [drinks, selectedCategory, drinkSearch]);

  const drinkSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPricePreview * item.quantity, 0),
    [cart]
  );

  const shipFeePreview = previewShippingFee(hinhThucNhanHang, drinkSubtotal);
  const grandTotalPreview = drinkSubtotal + shipFeePreview;
  const freeshipRemaining = Math.max(0, 200000 - drinkSubtotal);
  const freeshipProgress = Math.min(100, Math.round((drinkSubtotal / 200000) * 100));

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

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleUseLastAddress = async () => {
    setLoadingLastAddr(true);
    setLastAddrHint('');
    setCheckoutError(null);
    try {
      const res = await api.lastDeliveryAddress();
      if (!res.data) {
        setLastAddrHint('Bạn chưa có đơn Giao hàng nào trước đây.');
      } else {
        setDiaChiGiaoHang(res.data.DiaChiGiaoHang || '');
        setSdtNguoiNhan(res.data.SDTNguoiNhan || '');
        if (res.data.MaCN) setBranchId(Number(res.data.MaCN));
        setLastAddrHint(`Đã điền từ đơn #${res.data.MaHD} (${formatDateTime(res.data.ThoiGianLap)}).`);
      }
    } catch (err) {
      setCheckoutError(err);
    } finally {
      setLoadingLastAddr(false);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!cart.length) return;
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.vaiTro !== 'KhachHang') {
      setCheckoutError({
        code: 'STAFF_ACCOUNT',
        message: 'Tài khoản nội bộ vui lòng sử dụng màn hình /pos để lập đơn.',
      });
      return;
    }

    setSubmitting(true);
    setCheckoutError(null);
    try {
      const combinedNotes = [...selectedTags, freeNote.trim()].filter(Boolean).join(' • ');
      const payload = {
        branchId: Number(branchId),
        paymentMethod,
        hinhThucNhanHang,
        diaChiGiaoHang: hinhThucNhanHang === 'Giao hàng' ? diaChiGiaoHang : null,
        sdtNguoiNhan: hinhThucNhanHang === 'Giao hàng' ? sdtNguoiNhan : null,
        ghiChuDonHang: combinedNotes || null,
        thoiGianHenLay: scheduleMode === 'scheduled' ? thoiGianHenLay : null,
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
      setSelectedTags([]);
      setFreeNote('');
      await refreshMe();
    } catch (err) {
      setCheckoutError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-surface border-b border-line">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-ink leading-tight">Quầy Pha Chế Online</div>
              <div className="text-[11px] text-ink-muted">Đặt nước • Đến lấy • Giao hàng tận nơi</div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {user ? (
              <>
                {user.vaiTro === 'KhachHang' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setTab('order')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        tab === 'order' ? 'bg-brand-soft text-brand' : 'text-ink-secondary hover:bg-subtle'
                      }`}
                    >
                      Đặt nước
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('my-orders')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                        tab === 'my-orders' ? 'bg-brand-soft text-brand' : 'text-ink-secondary hover:bg-subtle'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      Đơn của tôi
                    </button>
                    <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-canvas border border-line text-xs">
                      <Award className="w-3.5 h-3.5 text-brand" />
                      <span className="font-semibold text-ink">{user.hoTen}</span>
                      <Badge className={TIER_BADGE_MAP[user.hangThanhVien] || TIER_BADGE_MAP['Thường']}>
                        {user.diemTichLuy ?? 0} điểm • {user.hangThanhVien || 'Thường'}
                      </Badge>
                    </div>
                  </>
                ) : (
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => navigate(getHomePathForRole(user.vaiTro))}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Vào trang {user.vaiTro}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setShowChangePwd(true)} title="Đổi mật khẩu">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Đổi MK</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={logout}>
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </Button>
              </>
            ) : (
              <>
                <Link to="/staff/login">
                  <Button variant="ghost" size="sm">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Nội bộ
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary" size="sm">
                    Đăng ký
                  </Button>
                </Link>
                <Link to="/login">
                  <Button size="sm">
                    <LogIn className="w-3.5 h-3.5" />
                    Đăng nhập
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6">
        {error && (
          <div className="mb-4">
            <ErrorBanner title="Không tải được thực đơn" code={error.code} message={error.message} onRetry={loadMenu} />
          </div>
        )}

        {tab === 'my-orders' && user?.vaiTro === 'KhachHang' ? (
          <Card className="overflow-hidden">
            <CardHeader>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-bold text-ink">Lịch sử đơn hàng của {user.hoTen}</h2>
                <p className="text-xs text-ink-muted">
                  Tích lũy hiện tại: <strong>{user.diemTichLuy ?? 0} điểm</strong> • Hạng{' '}
                  <strong>{user.hangThanhVien || 'Thường'}</strong>
                </p>
                {(() => {
                  const prog = getTierProgress(user.diemTichLuy);
                  return (
                    <div className="mt-2 max-w-md space-y-1">
                      <div className="flex justify-between text-[11px] text-ink-secondary">
                        {prog.next ? (
                          <span>
                            Còn <strong className="text-brand">{prog.remaining} điểm</strong> để lên hạng{' '}
                            <strong>{prog.next}</strong>
                          </span>
                        ) : (
                          <span className="text-matcha font-semibold">Bạn đã đạt hạng cao nhất (Kim Cương)!</span>
                        )}
                        <span className="font-mono">{prog.pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-subtle overflow-hidden">
                        <div className="h-full bg-brand transition-all" style={{ width: `${prog.pct}%` }} />
                      </div>
                    </div>
                  );
                })()}
              </div>
              <Button variant="secondary" size="sm" onClick={loadMyOrders}>
                Làm mới
              </Button>
            </CardHeader>
            {loadingMyOrders ? (
              <LoadingRows rows={5} />
            ) : myOrders.length === 0 ? (
              <EmptyState title="Bạn chưa có đơn hàng nào" description="Hãy chọn vài ly đồ uống yêu thích ngay nhé!" />
            ) : (
              <div className="divide-y divide-line">
                {myOrders.map((ord) => (
                  <div key={ord.MaHD} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-brand">#{ord.MaHD}</span>
                        <Badge className="bg-subtle text-ink-secondary border-line">{ord.HinhThucNhanHang}</Badge>
                        {ord.ThoiGianHenLay && (
                          <Badge className="bg-amber-50 text-amber-900 border-amber-200 font-mono">
                            Hẹn: {formatDateTime(ord.ThoiGianHenLay)}
                          </Badge>
                        )}
                        <span className="text-xs text-ink-muted">{formatDateTime(ord.ThoiGianLap)}</span>
                      </div>
                      <div className="text-xs text-ink-secondary">
                        {ord.TenCN} • {ord.TongSoLy} ly • {ord.PhuongThucTT}
                        {ord.DiaChiGiaoHang && ` • Giao tới: ${ord.DiaChiGiaoHang}`}
                      </div>
                      {ord.GhiChuDonHang && (
                        <div className="text-xs text-ink-muted">Ghi chú: {ord.GhiChuDonHang}</div>
                      )}
                      {renderOrderStepper(ord)}
                    </div>
                    <div className="text-right">
                      <div className="text-base font-bold text-ink tabular-nums">{formatVND(ord.TongTien)}</div>
                      {ord.PhiGiaoHang > 0 && (
                        <div className="text-[11px] text-ink-muted">Gồm phí ship {formatVND(ord.PhiGiaoHang)}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Menu bên trái */}
            <div className="xl:col-span-7 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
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
                    placeholder="Tìm đồ uống..."
                    className={`${inputClass} pl-8 py-1.5 text-xs`}
                  />
                </div>
              </div>

              {loading ? (
                <Card>
                  <LoadingRows rows={6} />
                </Card>
              ) : filteredDrinks.length === 0 ? (
                <Card>
                  <EmptyState title="Không tìm thấy món phù hợp" />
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
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-subtle text-ink-secondary">
                          {drink.TenDM}
                        </span>
                        <h3 className="text-sm font-semibold text-ink mt-2 group-hover:text-brand">
                          {drink.TenDU}
                        </h3>
                      </div>
                      <div className="flex items-center justify-between pt-2.5 border-t border-line">
                        <span className="text-base font-bold text-brand tabular-nums">
                          {formatVND(drink.GiaCoBan)}
                        </span>
                        <span className="text-xs font-medium text-brand bg-brand-soft px-2.5 py-1 rounded-lg group-hover:bg-brand group-hover:text-white">
                          Chọn ly
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Giỏ hàng & Checkout đa hình thức nhận */}
            <div className="xl:col-span-5 xl:sticky xl:top-20">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-brand" />
                    <h2 className="text-sm font-semibold text-ink">Giỏ hàng & Nhận hàng</h2>
                  </div>
                  <Badge className="bg-subtle text-ink-secondary border-line tabular-nums">
                    {cart.reduce((s, i) => s + i.quantity, 0)} ly
                  </Badge>
                </CardHeader>

                <CardBody>
                  <form onSubmit={handleCheckout} className="space-y-4">
                    {checkoutError && (
                      <ErrorBanner
                        title={
                          checkoutError.details?.rolledBack
                            ? 'Giao dịch đã ROLLBACK bởi SQL Server'
                            : 'Không thể đặt hàng'
                        }
                        code={checkoutError.code}
                        message={checkoutError.message}
                        onDismiss={() => setCheckoutError(null)}
                      />
                    )}

                    {/* Hình thức nhận hàng */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setHinhThucNhanHang('Giao hàng')}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          hinhThucNhanHang === 'Giao hàng'
                            ? 'bg-brand-soft border-brand text-brand'
                            : 'bg-surface border-line text-ink hover:bg-subtle'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Truck className="w-4 h-4" />
                          Giao hàng từ xa
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">Freeship từ 200.000đ</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setHinhThucNhanHang('Đến lấy')}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          hinhThucNhanHang === 'Đến lấy'
                            ? 'bg-brand-soft border-brand text-brand'
                            : 'bg-surface border-line text-ink hover:bg-subtle'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Store className="w-4 h-4" />
                          Đến nơi nhận
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">Miễn phí giao hàng (0đ)</div>
                      </button>
                    </div>

                    {/* Thanh tiến trình Freeship */}
                    {hinhThucNhanHang === 'Giao hàng' && (
                      <div className="p-3 rounded-xl bg-canvas border border-line space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          {freeshipRemaining > 0 ? (
                            <span className="text-ink-secondary">
                              Mua thêm <strong className="text-brand tabular-nums">{formatVND(freeshipRemaining)}</strong> để được{' '}
                              <strong className="text-matcha">Freeship</strong>
                              {drinkSubtotal < 100000 && ' (100k giảm còn 10k)'}
                            </span>
                          ) : (
                            <span className="text-matcha font-semibold">
                              Đơn hàng đã đạt Freeship (0đ phí giao hàng)!
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-ink-muted">{freeshipProgress}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-subtle overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              freeshipRemaining === 0 ? 'bg-green-600' : 'bg-brand'
                            }`}
                            style={{ width: `${freeshipProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Danh sách món trong giỏ */}
                    {cart.length === 0 ? (
                      <div className="py-5 text-center text-xs text-ink-muted border border-dashed border-line-strong rounded-xl">
                        Chưa có món nào trong giỏ. Chọn ly nước bên trái để bắt đầu.
                      </div>
                    ) : (
                      <ul className="divide-y divide-line border border-line rounded-xl px-3">
                        {cart.map((item) => (
                          <li key={item.key} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-ink truncate">{item.tenDU}</div>
                              <div className="text-[11px] text-ink-muted truncate">
                                Size {item.options.size} • Đường {item.options.duong} • {item.options.da}
                                {item.options.topping.length > 0 && ` • +${item.options.topping.join(', ')}`}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center border border-line-strong rounded bg-canvas">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.key, -1)}
                                  className="p-1 hover:bg-subtle"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2 text-xs font-semibold tabular-nums">{item.quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.key, 1)}
                                  className="p-1 hover:bg-subtle"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <span className="text-xs font-semibold tabular-nums w-20 text-right">
                                {formatVND(item.unitPricePreview * item.quantity)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setCart((p) => p.filter((x) => x.key !== item.key))}
                                className="text-ink-muted hover:text-danger"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Chi nhánh & Thanh toán */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field label="Chi nhánh pha chế" htmlFor="co-branch" required>
                        <select
                          id="co-branch"
                          value={branchId}
                          onChange={(e) => setBranchId(Number(e.target.value))}
                          className={inputClass}
                        >
                          {branches.map((b) => (
                            <option key={b.MaCN} value={b.MaCN}>
                              {b.TenCN}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Thanh toán" htmlFor="co-pay" required>
                        <select
                          id="co-pay"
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

                    {/* Thời gian giao/nhận */}
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-ink-secondary">Thời gian nhận hàng</div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setScheduleMode('now')}
                          className={`px-3 py-2 text-xs font-medium rounded-lg border ${
                            scheduleMode === 'now'
                              ? 'bg-brand text-white border-brand'
                              : 'bg-surface text-ink-secondary border-line-strong'
                          }`}
                        >
                          Giao / làm ngay (~25–30p)
                        </button>
                        <button
                          type="button"
                          onClick={() => setScheduleMode('scheduled')}
                          className={`px-3 py-2 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1 ${
                            scheduleMode === 'scheduled'
                              ? 'bg-brand text-white border-brand'
                              : 'bg-surface text-ink-secondary border-line-strong'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          Hẹn giờ (07:00–22:00)
                        </button>
                      </div>
                      {scheduleMode === 'scheduled' && (
                        <input
                          type="datetime-local"
                          required
                          value={thoiGianHenLay}
                          onChange={(e) => setThoiGianHenLay(e.target.value)}
                          className={inputClass}
                          aria-label="Chọn giờ hẹn giao hoặc nhận"
                        />
                      )}
                    </div>

                    {/* Thông tin giao hàng */}
                    {hinhThucNhanHang === 'Giao hàng' && (
                      <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-brand" />
                            Thông tin giao hàng
                          </span>
                          {user?.vaiTro === 'KhachHang' && (
                            <Button
                              variant="subtle"
                              size="sm"
                              disabled={loadingLastAddr}
                              onClick={handleUseLastAddress}
                            >
                              {loadingLastAddr ? 'Đang lấy...' : 'Dùng địa chỉ đơn trước'}
                            </Button>
                          )}
                        </div>
                        {lastAddrHint && (
                          <div className="text-[11px] text-matcha font-medium">{lastAddrHint}</div>
                        )}
                        <Field label="Địa chỉ giao hàng" htmlFor="co-addr" required>
                          <input
                            id="co-addr"
                            type="text"
                            required
                            maxLength={255}
                            value={diaChiGiaoHang}
                            onChange={(e) => setDiaChiGiaoHang(e.target.value)}
                            placeholder="Số nhà, tên đường, phường/quận..."
                            className={inputClass}
                          />
                        </Field>
                        <Field label="Số điện thoại người nhận" htmlFor="co-phone" required>
                          <input
                            id="co-phone"
                            type="tel"
                            required
                            maxLength={15}
                            value={sdtNguoiNhan}
                            onChange={(e) => setSdtNguoiNhan(e.target.value)}
                            placeholder="09xxxxxxxx"
                            className={inputClass}
                          />
                        </Field>
                      </div>
                    )}

                    {/* Tag ghi chú nhanh & ghi chú tự do */}
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-ink-secondary">
                        Ghi chú cho quầy pha chế & giao hàng
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_NOTE_TAGS.map((tag) => {
                          const active = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleTag(tag)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-lg border inline-flex items-center gap-1 transition-colors ${
                                active
                                  ? tag === 'Tách đá riêng'
                                    ? 'bg-cyan-100 text-cyan-900 border-cyan-400 font-semibold'
                                    : 'bg-brand-soft text-brand border-brand'
                                  : 'bg-surface text-ink-secondary border-line-strong hover:bg-subtle'
                              }`}
                            >
                              {tag === 'Tách đá riêng' && <Snowflake className="w-3 h-3" />}
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        maxLength={150}
                        value={freeNote}
                        onChange={(e) => setFreeNote(e.target.value)}
                        placeholder="Ghi chú thêm (vd: gọi cổng sau, ít ngọt hơn...)"
                        className={inputClass}
                      />
                    </div>

                    {/* Tổng tiền */}
                    <div className="pt-3 border-t border-line space-y-1.5 text-xs">
                      <div className="flex justify-between text-ink-secondary">
                        <span>Tiền đồ uống</span>
                        <span className="tabular-nums">{formatVND(drinkSubtotal)}</span>
                      </div>
                      <div className="flex justify-between text-ink-secondary">
                        <span>Phí giao hàng (Backend tự tính chuẩn)</span>
                        <span className="tabular-nums">{formatVND(shipFeePreview)}</span>
                      </div>
                      <div className="flex justify-between text-base font-bold text-ink pt-1">
                        <span>Tổng thanh toán</span>
                        <span className="text-brand tabular-nums">{formatVND(grandTotalPreview)}</span>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      className="w-full"
                      disabled={!cart.length || submitting}
                    >
                      {!user
                        ? 'Đăng nhập để đặt hàng'
                        : submitting
                        ? 'Đang xử lý giao dịch SQL Server...'
                        : `Đặt hàng (${hinhThucNhanHang})`}
                    </Button>
                  </form>
                </CardBody>
              </Card>
            </div>
          </div>
        )}
      </main>

      <DrinkOptionModal
        drink={activeDrink}
        optionsGrouped={optionsGrouped}
        onClose={() => setActiveDrink(null)}
        onAdd={handleAddToCart}
      />

      {/* Biên lai sau khi đặt thành công */}
      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title={`Đặt hàng thành công — Đơn #${receipt?.data?.MaHD ?? ''}`}
        subtitle="Biên lai đọc trực tiếp từ SQL Server sau khi SP_TaoDonBanHang COMMIT"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowRawJson((p) => !p)}>
              <Code2 className="w-3.5 h-3.5" />
              {showRawJson ? 'Ẩn JSON' : 'Xem TuyChonJSON'}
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
                  Hình thức: <strong>{receipt.data.HinhThucNhanHang}</strong> •{' '}
                  {receipt.data.TenCN}
                  {receipt.data.ThoiGianHenLay && ` • Hẹn: ${formatDateTime(receipt.data.ThoiGianHenLay)}`}
                </div>
              </div>
            </div>

            {receipt.data.DiaChiGiaoHang && (
              <div className="p-3 rounded-xl bg-canvas border border-line text-xs">
                <span className="text-ink-muted">Giao tới: </span>
                <strong className="text-ink">
                  {receipt.data.DiaChiGiaoHang} ({receipt.data.SDTNguoiNhan})
                </strong>
              </div>
            )}

            {receipt.data.GhiChuDonHang && (
              <div className="p-3 rounded-xl bg-canvas border border-line text-xs">
                <span className="text-ink-muted">Ghi chú: </span>
                <strong className="text-brand">{receipt.data.GhiChuDonHang}</strong>
              </div>
            )}

            <div className="border border-line rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-subtle text-ink-secondary">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Món</th>
                    <th className="text-right px-3 py-2 font-semibold">SL</th>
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
                          <div className="text-[11px] text-ink-muted">{formatOptionsSummary(parsed)}</div>
                          {showRawJson && (
                            <pre className="mt-2 p-2 rounded bg-slate-900 text-slate-100 text-[10px] font-mono overflow-x-auto max-w-[360px]">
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

            {receipt.data.tierUpgraded && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex items-center gap-2.5 text-xs">
                <Sparkles className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <strong className="text-sm">Chúc mừng bạn đã lên hạng {receipt.data.tierAfter}!</strong>
                  <div>
                    Từ hạng <strong>{receipt.data.tierBefore}</strong> →{' '}
                    <strong>{receipt.data.tierAfter}</strong> (tổng {receipt.data.DiemHienTai} điểm tích lũy).
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-line text-xs">
              <div>
                Điểm thưởng: <strong className="text-matcha">+{receipt.data.pointsEarned} điểm</strong>{' '}
                (Tổng: <strong>{receipt.data.DiemHienTai} điểm</strong> • Hạng{' '}
                <strong>{receipt.data.tierAfter || receipt.data.HangThanhVien}</strong>)
              </div>
              <div className="text-right">
                <div className="text-ink-muted">Phí ship: {formatVND(receipt.data.PhiGiaoHang || 0)}</div>
                <div className="text-xl font-bold text-brand tabular-nums">
                  {formatVND(receipt.data.TongTien)}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <ChangePasswordModal open={showChangePwd} onClose={() => setShowChangePwd(false)} />
    </div>
  );
}
