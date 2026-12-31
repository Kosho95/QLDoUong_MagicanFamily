import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Edit3, History, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { formatNumber, formatVND } from '../utils/format.js';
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
  PageHeader,
} from '../components/ui.jsx';

export default function MenuHistoryPage() {
  const [drinks, setDrinks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [options, setOptions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Edit drink modal
  const [editing, setEditing] = useState(null);
  const [priceInput, setPriceInput] = useState('');
  const [activeInput, setActiveInput] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add drink modal
  const [showAddDrink, setShowAddDrink] = useState(false);
  const [newDrink, setNewDrink] = useState({
    maDM: '',
    tenDU: '',
    giaCoBan: '',
    trangThaiBan: true,
    recipe: [{ maNL: '', dinhLuongChuan: '', ghiChuPhaChe: '' }],
  });
  const [creatingDrink, setCreatingDrink] = useState(false);

  // Add option/topping modal
  const [showAddOption, setShowAddOption] = useState(false);
  const [newOption, setNewOption] = useState({
    loaiTuyChon: 'Topping',
    tenTuyChon: '',
    giaCongThem: '8000',
    dinhLuongTieuHao: '30',
    maNL: '',
  });
  const [creatingOption, setCreatingOption] = useState(false);

  // Temporal history modal
  const [historyModal, setHistoryModal] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [drRes, catRes, optRes, nlRes] = await Promise.all([
        api.drinks(),
        api.categories(),
        api.options(),
        api.ingredients(),
      ]);
      setDrinks(drRes.data || []);
      setCategories(catRes.data || []);
      setOptions(optRes.data || []);
      setIngredients(nlRes.data || []);
      if (catRes.data?.length && !newDrink.maDM) {
        setNewDrink((p) => ({ ...p, maDM: String(catRes.data[0].MaDM) }));
      }
      if (nlRes.data?.length && !newOption.maNL) {
        setNewOption((p) => ({ ...p, maNL: String(nlRes.data[0].MaNL) }));
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openEdit = (drink) => {
    setEditing(drink);
    setPriceInput(String(drink.GiaCoBan));
    setActiveInput(Boolean(drink.TrangThaiBan));
    setNotice(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateDrink(editing.MaDU, {
        giaCoBan: Number(priceInput),
        trangThaiBan: activeInput,
      });
      setNotice(res.message);
      setEditing(null);
      loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateDrink = async (e) => {
    e.preventDefault();
    setCreatingDrink(true);
    setError(null);
    setNotice(null);
    try {
      const recipe = newDrink.recipe
        .filter((r) => r.maNL && r.dinhLuongChuan)
        .map((r) => ({
          maNL: Number(r.maNL),
          dinhLuongChuan: Number(r.dinhLuongChuan),
          ghiChuPhaChe: r.ghiChuPhaChe,
        }));
      const res = await api.createDrink({
        maDM: Number(newDrink.maDM),
        tenDU: newDrink.tenDU,
        giaCoBan: Number(newDrink.giaCoBan),
        trangThaiBan: newDrink.trangThaiBan,
        recipe,
      });
      setNotice(res.message);
      setShowAddDrink(false);
      setNewDrink({
        maDM: categories[0] ? String(categories[0].MaDM) : '',
        tenDU: '',
        giaCoBan: '',
        trangThaiBan: true,
        recipe: [{ maNL: '', dinhLuongChuan: '', ghiChuPhaChe: '' }],
      });
      loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setCreatingDrink(false);
    }
  };

  const handleCreateOption = async (e) => {
    e.preventDefault();
    setCreatingOption(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.createOption({
        loaiTuyChon: newOption.loaiTuyChon,
        tenTuyChon: newOption.tenTuyChon,
        giaCongThem: Number(newOption.giaCongThem || 0),
        dinhLuongTieuHao: newOption.loaiTuyChon === 'Topping' ? Number(newOption.dinhLuongTieuHao || 0) : 0,
        maNL: newOption.loaiTuyChon === 'Topping' ? Number(newOption.maNL) : null,
      });
      setNotice(res.message);
      setShowAddOption(false);
      setNewOption({
        loaiTuyChon: 'Topping',
        tenTuyChon: '',
        giaCongThem: '8000',
        dinhLuongTieuHao: '30',
        maNL: ingredients[0] ? String(ingredients[0].MaNL) : '',
      });
      loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setCreatingOption(false);
    }
  };

  const updateRecipeRow = (idx, field, val) => {
    setNewDrink((prev) => ({
      ...prev,
      recipe: prev.recipe.map((r, i) => (i === idx ? { ...r, [field]: val } : r)),
    }));
  };

  const openHistory = async (drink) => {
    setHistoryModal({ drink, data: [], invoicePriceSnapshots: [] });
    setLoadingHistory(true);
    try {
      const res = await api.drinkHistory(drink.MaDU);
      setHistoryModal({
        drink,
        data: res.data || [],
        invoicePriceSnapshots: res.invoicePriceSnapshots || [],
      });
    } catch (err) {
      setError(err);
      setHistoryModal(null);
    } finally {
      setLoadingHistory(false);
    }
  };

  const toppings = options.filter((o) => o.LoaiTuyChon === 'Topping');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quản lý Menu, Topping & Lịch sử giá Temporal"
        subtitle="Admin thêm món (kèm công thức CongThucPhaChe) & tùy chọn/topping trực tiếp. Mọi lần đổi giá tự lưu vào DoUong_History."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={loadAll}>
              <RefreshCw className="w-3.5 h-3.5" />
              Làm mới
            </Button>
            <Button variant="subtle" size="sm" onClick={() => setShowAddOption(true)}>
              <Plus className="w-3.5 h-3.5" />
              Thêm tùy chọn / Topping
            </Button>
            <Button size="sm" onClick={() => setShowAddDrink(true)}>
              <Plus className="w-3.5 h-3.5" />
              Thêm đồ uống mới
            </Button>
          </>
        }
      />

      {error && (
        <ErrorBanner
          title="Có lỗi xảy ra"
          code={error.code}
          message={error.message}
          onDismiss={() => setError(null)}
        />
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-matcha-soft border border-green-200 text-matcha text-xs font-medium flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Đóng
          </button>
        </div>
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <h2 className="text-sm font-semibold text-ink">Danh sách đồ uống ({drinks.length})</h2>
        </CardHeader>
        {loading ? (
          <LoadingRows rows={8} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Mã</th>
                  <th className="text-left px-4 py-3 font-semibold">Tên đồ uống</th>
                  <th className="text-left px-4 py-3 font-semibold">Danh mục</th>
                  <th className="text-right px-4 py-3 font-semibold">Giá hiện hành</th>
                  <th className="text-center px-4 py-3 font-semibold">Nguyên liệu</th>
                  <th className="text-left px-4 py-3 font-semibold">Hiệu lực từ (UTC+7)</th>
                  <th className="text-center px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="text-right px-4 py-3 font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {drinks.map((drink) => (
                  <tr key={drink.MaDU} className="hover:bg-canvas/70">
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">#{drink.MaDU}</td>
                    <td className="px-4 py-3 font-semibold text-ink">{drink.TenDU}</td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{drink.TenDM}</td>
                    <td className="px-4 py-3 text-right font-semibold text-brand tabular-nums">
                      {formatVND(drink.GiaCoBan)}
                    </td>
                    <td className="px-4 py-3 text-center text-xs tabular-nums">
                      {drink.SoNguyenLieu} NL
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-ink-muted tabular-nums whitespace-nowrap">
                      {drink.ValidFromInfo?.vnDisplay || '—'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {drink.TrangThaiBan ? (
                        <Badge className="bg-matcha-soft text-matcha border-green-200">Đang bán</Badge>
                      ) : (
                        <Badge className="bg-subtle text-ink-muted border-line-strong">Ngưng bán</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(drink)}>
                          <Edit3 className="w-3.5 h-3.5" />
                          Sửa giá / TT
                        </Button>
                        <Button variant="subtle" size="sm" onClick={() => openHistory(drink)}>
                          <History className="w-3.5 h-3.5" />
                          Lịch sử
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

      {/* Bảng Topping hiện có */}
      <Card className="overflow-hidden">
        <CardHeader>
          <h2 className="text-sm font-semibold text-ink">
            Danh sách Topping & Định lượng trừ kho ({toppings.length})
          </h2>
          <Button variant="subtle" size="sm" onClick={() => setShowAddOption(true)}>
            <Plus className="w-3.5 h-3.5" />
            Thêm Topping
          </Button>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-subtle text-ink-secondary uppercase tracking-wide">
              <tr>
                <th className="text-left px-4 py-2.5 font-semibold">Mã TC</th>
                <th className="text-left px-4 py-2.5 font-semibold">Tên Topping</th>
                <th className="text-left px-4 py-2.5 font-semibold">Nguyên liệu liên kết (MaNL)</th>
                <th className="text-right px-4 py-2.5 font-semibold">Định lượng trừ/ly</th>
                <th className="text-right px-4 py-2.5 font-semibold">Giá cộng thêm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {toppings.map((tp) => (
                <tr key={tp.MaTC} className="hover:bg-canvas/70">
                  <td className="px-4 py-2.5 font-mono text-ink-muted">#{tp.MaTC}</td>
                  <td className="px-4 py-2.5 font-semibold text-ink">{tp.TenTuyChon}</td>
                  <td className="px-4 py-2.5 text-ink-secondary">
                    {tp.TenNL ? `#${tp.MaNL} — ${tp.TenNL}` : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatNumber(tp.DinhLuongTieuHao)} {tp.DonViTinh || 'g'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-brand tabular-nums">
                    +{formatVND(tp.GiaCongThem)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal thêm đồ uống mới kèm công thức */}
      <Modal
        open={showAddDrink}
        onClose={() => setShowAddDrink(false)}
        title="Thêm đồ uống mới"
        subtitle="Transaction chèn đồng thời dbo.DoUong và các dòng định lượng dbo.CongThucPhaChe"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateDrink} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Danh mục" htmlFor="nd-cat" required>
              <select
                id="nd-cat"
                required
                value={newDrink.maDM}
                onChange={(e) => setNewDrink((p) => ({ ...p, maDM: e.target.value }))}
                className={inputClass}
              >
                {categories.map((c) => (
                  <option key={c.MaDM} value={c.MaDM}>
                    {c.TenDM}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tên đồ uống" htmlFor="nd-name" required>
              <input
                id="nd-name"
                type="text"
                required
                maxLength={120}
                value={newDrink.tenDU}
                onChange={(e) => setNewDrink((p) => ({ ...p, tenDU: e.target.value }))}
                placeholder="VD: Trà Sen Vàng"
                className={inputClass}
              />
            </Field>
            <Field label="Giá cơ bản (VNĐ)" htmlFor="nd-price" required>
              <input
                id="nd-price"
                type="number"
                required
                min={0}
                step={1000}
                value={newDrink.giaCoBan}
                onChange={(e) => setNewDrink((p) => ({ ...p, giaCoBan: e.target.value }))}
                placeholder="45000"
                className={inputClass}
              />
            </Field>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-ink-muted">
                Công thức pha chế (Size M) — tùy chọn nhưng khuyên điền để Trigger trừ kho
              </span>
              <Button
                variant="subtle"
                size="sm"
                onClick={() =>
                  setNewDrink((p) => ({
                    ...p,
                    recipe: [...p.recipe, { maNL: '', dinhLuongChuan: '', ghiChuPhaChe: '' }],
                  }))
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm nguyên liệu
              </Button>
            </div>
            {newDrink.recipe.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-5">
                  <select
                    value={row.maNL}
                    onChange={(e) => updateRecipeRow(idx, 'maNL', e.target.value)}
                    className={inputClass}
                  >
                    <option value="">-- Chọn nguyên liệu --</option>
                    {ingredients.map((nl) => (
                      <option key={nl.MaNL} value={nl.MaNL}>
                        #{nl.MaNL} — {nl.TenNL} ({nl.DonViTinh})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    placeholder="Định lượng"
                    value={row.dinhLuongChuan}
                    onChange={(e) => updateRecipeRow(idx, 'dinhLuongChuan', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="text"
                    placeholder="Ghi chú"
                    value={row.ghiChuPhaChe}
                    onChange={(e) => updateRecipeRow(idx, 'ghiChuPhaChe', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="col-span-1 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      setNewDrink((p) => ({
                        ...p,
                        recipe: p.recipe.length > 1 ? p.recipe.filter((_, i) => i !== idx) : p.recipe,
                      }))
                    }
                    className="p-1.5 text-ink-muted hover:text-danger"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-line">
            <Button variant="secondary" onClick={() => setShowAddDrink(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={creatingDrink}>
              {creatingDrink ? 'Đang lưu...' : 'Tạo đồ uống'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal thêm tùy chọn / Topping */}
      <Modal
        open={showAddOption}
        onClose={() => setShowAddOption(false)}
        title="Thêm tùy chọn / Topping mới"
        subtitle="Nếu là Topping, bắt buộc gắn MaNL để Trigger TRG_ChiTietHoaDon_TruTonKho tự trừ kho."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateOption} className="space-y-3.5">
          <Field label="Loại tùy chọn" htmlFor="no-type" required>
            <select
              id="no-type"
              value={newOption.loaiTuyChon}
              onChange={(e) => setNewOption((p) => ({ ...p, loaiTuyChon: e.target.value }))}
              className={inputClass}
            >
              <option value="Topping">Topping</option>
              <option value="Size">Size</option>
              <option value="Đường">Đường</option>
              <option value="Đá">Đá</option>
            </select>
          </Field>
          <Field label="Tên tùy chọn / Topping" htmlFor="no-name" required>
            <input
              id="no-name"
              type="text"
              required
              maxLength={80}
              value={newOption.tenTuyChon}
              onChange={(e) => setNewOption((p) => ({ ...p, tenTuyChon: e.target.value }))}
              placeholder="VD: Thạch củ năng"
              className={inputClass}
            />
          </Field>
          <Field label="Giá cộng thêm (VNĐ)" htmlFor="no-price" required>
            <input
              id="no-price"
              type="number"
              required
              min={0}
              step={1000}
              value={newOption.giaCongThem}
              onChange={(e) => setNewOption((p) => ({ ...p, giaCongThem: e.target.value }))}
              className={inputClass}
            />
          </Field>
          {newOption.loaiTuyChon === 'Topping' && (
            <>
              <Field label="Nguyên liệu kho liên kết (MaNL)" htmlFor="no-nl" required>
                <select
                  id="no-nl"
                  required
                  value={newOption.maNL}
                  onChange={(e) => setNewOption((p) => ({ ...p, maNL: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">-- Chọn nguyên liệu --</option>
                  {ingredients.map((nl) => (
                    <option key={nl.MaNL} value={nl.MaNL}>
                      #{nl.MaNL} — {nl.TenNL} ({nl.DonViTinh})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Định lượng tiêu hao mỗi ly" htmlFor="no-qty" required>
                <input
                  id="no-qty"
                  type="number"
                  required
                  min={0}
                  step="any"
                  value={newOption.dinhLuongTieuHao}
                  onChange={(e) => setNewOption((p) => ({ ...p, dinhLuongTieuHao: e.target.value }))}
                  className={inputClass}
                />
              </Field>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowAddOption(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={creatingOption}>
              {creatingOption ? 'Đang lưu...' : 'Thêm tùy chọn'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Cập nhật: ${editing?.TenDU ?? ''}`}
        subtitle="Mọi thay đổi được SQL Server tự ghi nhận vào dbo.DoUong_History"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field
            label="Giá cơ bản mới (VNĐ)"
            htmlFor="edit-price"
            required
            hint={`Giá hiện tại: ${editing ? formatVND(editing.GiaCoBan) : ''}`}
          >
            <input
              id="edit-price"
              type="number"
              min={0}
              step={1000}
              required
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              className={inputClass}
            />
          </Field>
          <label className="flex items-center gap-2.5 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={activeInput}
              onChange={(e) => setActiveInput(e.target.checked)}
              className="accent-[#7c3a1d] w-4 h-4"
            />
            Đang mở bán tại POS (<code className="font-mono text-xs">TrangThaiBan = 1</code>)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang cập nhật...' : 'Lưu thay đổi'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Temporal History Modal */}
      <Modal
        open={Boolean(historyModal)}
        onClose={() => setHistoryModal(null)}
        title={`Dòng thời gian giá: ${historyModal?.drink?.TenDU ?? ''}`}
        subtitle="Truy vấn trực tiếp bằng FOR SYSTEM_TIME ALL (quy đổi UTC → giờ Việt Nam UTC+7)"
        maxWidth="max-w-3xl"
      >
        {loadingHistory ? (
          <LoadingRows rows={4} />
        ) : (
          <div className="space-y-5">
            <div className="space-y-2.5">
              {historyModal?.data?.map((ver, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    ver.isCurrent ? 'bg-brand-soft border-brand-border' : 'bg-canvas border-line'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-bold text-ink tabular-nums">
                        {formatVND(ver.GiaCoBan)}
                      </span>
                      {ver.isCurrent ? (
                        <Badge className="bg-brand text-white border-brand">Giá hiện hành</Badge>
                      ) : (
                        <Badge className="bg-surface text-ink-secondary border-line-strong">
                          Phiên bản lịch sử
                        </Badge>
                      )}
                      {!ver.TrangThaiBan && (
                        <Badge className="bg-danger-soft text-danger border-red-200">
                          Tạm ngưng bán
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-ink-secondary font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-ink-muted" />
                      <span>
                        {ver.validFrom?.vnDisplay} → {ver.validTo?.vnDisplay}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-ink-muted sm:text-right">
                    <div>UTC từ: {ver.validFrom?.utcIso?.slice(0, 19).replace('T', ' ')}</div>
                    {!ver.isCurrent && (
                      <div>UTC đến: {ver.validTo?.utcIso?.slice(0, 19).replace('T', ' ')}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {historyModal?.invoicePriceSnapshots?.length > 0 && (
              <div className="p-4 rounded-xl bg-subtle/60 border border-line">
                <h4 className="text-xs font-semibold text-ink mb-2">
                  Đối chiếu giá snapshot đã lưu trong ChiTietHoaDon (chứng minh hóa đơn cũ không bị đổi giá)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {historyModal.invoicePriceSnapshots.map((s) => (
                    <div
                      key={s.DonGiaCoBan}
                      className="px-3 py-2 rounded-lg bg-surface border border-line text-xs tabular-nums"
                    >
                      <div className="font-bold text-ink">{formatVND(s.DonGiaCoBan)}</div>
                      <div className="text-ink-muted text-[11px]">
                        {s.SoDongHoaDon.toLocaleString('vi-VN')} dòng HĐ •{' '}
                        {s.TongLy.toLocaleString('vi-VN')} ly
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
