import React, { useEffect, useMemo, useState } from 'react';
import { Beaker, Minus, Plus } from 'lucide-react';
import { api } from '../api.js';
import { formatNumber, formatVND } from '../utils/format.js';
import { Button, Modal } from './ui.jsx';

const SIZE_FACTOR = { S: 0.8, M: 1.0, L: 1.3 };

export function DrinkOptionModal({ drink, optionsGrouped, onClose, onAdd }) {
  const sizes = optionsGrouped?.Size || [];
  const sugars = optionsGrouped?.['Đường'] || [];
  const ices = optionsGrouped?.['Đá'] || [];
  const toppings = optionsGrouped?.Topping || [];

  const [size, setSize] = useState('M');
  const [sugar, setSugar] = useState('70%');
  const [ice, setIce] = useState('Bình thường');
  const [selectedToppings, setSelectedToppings] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [recipe, setRecipe] = useState([]);
  const [loadingRecipe, setLoadingRecipe] = useState(false);

  useEffect(() => {
    if (!drink) return;
    setSize(sizes.find((s) => s.TenTuyChon === 'M')?.TenTuyChon || sizes[0]?.TenTuyChon || 'M');
    setSugar(sugars.find((s) => s.TenTuyChon === '70%')?.TenTuyChon || sugars[0]?.TenTuyChon || '100%');
    setIce(ices.find((s) => s.TenTuyChon === 'Bình thường')?.TenTuyChon || ices[0]?.TenTuyChon || 'Bình thường');
    setSelectedToppings([]);
    setQuantity(1);

    setLoadingRecipe(true);
    api
      .drinkRecipe(drink.MaDU)
      .then((res) => setRecipe(res.data || []))
      .catch(() => setRecipe([]))
      .finally(() => setLoadingRecipe(false));
  }, [drink?.MaDU]);

  const previewUnitPrice = useMemo(() => {
    if (!drink) return 0;
    const sizeObj = sizes.find((s) => s.TenTuyChon === size);
    const toppingSum = selectedToppings.reduce((sum, tpName) => {
      const tp = toppings.find((t) => t.TenTuyChon === tpName);
      return sum + (tp ? Number(tp.GiaCongThem) : 0);
    }, 0);
    return Number(drink.GiaCoBan) + Number(sizeObj?.GiaCongThem || 0) + toppingSum;
  }, [drink, size, selectedToppings, sizes, toppings]);

  const sizeFactor = SIZE_FACTOR[size] || 1.0;

  const toggleTopping = (name) => {
    setSelectedToppings((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  if (!drink) return null;

  const handleConfirm = () => {
    const sizeObj = sizes.find((s) => s.TenTuyChon === size);
    const toppingObjs = selectedToppings
      .map((name) => toppings.find((t) => t.TenTuyChon === name))
      .filter(Boolean);

    // Chỉ gửi tên tùy chọn (Backend tự tra lại giá chuẩn từ DB để chống gian lận giá)
    onAdd({
      key: `${drink.MaDU}|${size}|${sugar}|${ice}|${[...selectedToppings].sort().join(',')}`,
      drinkId: drink.MaDU,
      tenDU: drink.TenDU,
      giaCoBanPreview: Number(drink.GiaCoBan),
      unitPricePreview: previewUnitPrice,
      quantity,
      options: {
        size,
        duong: sugar,
        da: ice,
        topping: toppingObjs.map((t) => t.TenTuyChon),
      },
      sizeGiaPreview: Number(sizeObj?.GiaCongThem || 0),
    });
    onClose();
  };

  return (
    <Modal
      open={Boolean(drink)}
      onClose={onClose}
      title={drink.TenDU}
      subtitle={`${drink.TenDM} • Giá cơ bản ${formatVND(drink.GiaCoBan)} (xem trước — Backend luôn lấy giá gốc từ DB)`}
      maxWidth="max-w-2xl"
      footer={
        <>
          <div className="mr-auto flex items-center gap-2">
            <span className="text-xs text-ink-muted">Số lượng</span>
            <div className="flex items-center border border-line-strong rounded-lg bg-surface">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Giảm số lượng"
                className="p-1.5 hover:bg-subtle rounded-l-lg"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={999999}
                value={quantity}
                onChange={(e) => {
                  const val = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                  setQuantity(val);
                }}
                className="w-16 text-center text-sm font-semibold tabular-nums focus:outline-none"
                aria-label="Số lượng ly"
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Tăng số lượng"
                className="p-1.5 hover:bg-subtle rounded-r-lg"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={handleConfirm}>
            Thêm vào giỏ • <span className="tabular-nums">{formatVND(previewUnitPrice * quantity)}</span>
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Size */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted mb-2">
            Kích cỡ (Size) — ảnh hưởng hệ số trừ nguyên liệu
          </h4>
          <div className="grid grid-cols-3 gap-2">
            {sizes.map((s) => {
              const active = size === s.TenTuyChon;
              const factor = SIZE_FACTOR[s.TenTuyChon] ?? 1.0;
              return (
                <button
                  key={s.MaTC}
                  type="button"
                  onClick={() => setSize(s.TenTuyChon)}
                  className={`px-3 py-2.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-brand-soft border-brand text-brand'
                      : 'bg-surface border-line hover:border-line-strong text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">Size {s.TenTuyChon}</span>
                    <span className="text-[11px] font-mono opacity-80">×{factor}</span>
                  </div>
                  <div className="text-xs mt-0.5 tabular-nums opacity-85">
                    {Number(s.GiaCongThem) > 0 ? `+${formatVND(s.GiaCongThem)}` : 'Không phụ thu'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Đường & Đá */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted mb-2">
              Mức đường
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {sugars.map((s) => (
                <button
                  key={s.MaTC}
                  type="button"
                  onClick={() => setSugar(s.TenTuyChon)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    sugar === s.TenTuyChon
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface text-ink-secondary border-line-strong hover:bg-subtle'
                  }`}
                >
                  {s.TenTuyChon}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted mb-2">
              Mức đá
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {ices.map((s) => (
                <button
                  key={s.MaTC}
                  type="button"
                  onClick={() => setIce(s.TenTuyChon)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    ice === s.TenTuyChon
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface text-ink-secondary border-line-strong hover:bg-subtle'
                  }`}
                >
                  {s.TenTuyChon}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Topping */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted mb-2">
            Topping thêm (trừ nguyên liệu trực tiếp theo MaNL)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {toppings.map((t) => {
              const checked = selectedToppings.includes(t.TenTuyChon);
              return (
                <label
                  key={t.MaTC}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                    checked
                      ? 'bg-brand-soft border-brand text-brand'
                      : 'bg-surface border-line hover:bg-subtle text-ink'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTopping(t.TenTuyChon)}
                    className="mt-0.5 accent-[#7c3a1d]"
                  />
                  <div className="min-w-0 text-xs">
                    <div className="font-semibold truncate">{t.TenTuyChon}</div>
                    <div className="tabular-nums opacity-80 mt-0.5">
                      +{formatVND(t.GiaCongThem)}
                      {Number(t.DinhLuongTieuHao) > 0 &&
                        ` • ${formatNumber(t.DinhLuongTieuHao)}${t.DonViTinh || ''}`}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Công thức pha chế tham khảo */}
        <div className="p-3.5 rounded-xl bg-canvas border border-line">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary mb-2">
            <Beaker className="w-3.5 h-3.5 text-brand" />
            <span>
              Định lượng tiêu hao ước tính cho {quantity} ly Size {size} (×{sizeFactor})
            </span>
          </div>
          {loadingRecipe ? (
            <p className="text-xs text-ink-muted">Đang tải công thức từ CongThucPhaChe...</p>
          ) : recipe.length === 0 ? (
            <p className="text-xs text-ink-muted">Chưa có công thức pha chế cho món này.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {recipe.map((r) => (
                <span
                  key={r.MaNL}
                  className="text-xs px-2.5 py-1 rounded-md bg-surface border border-line text-ink-secondary tabular-nums"
                >
                  {r.TenNL}:{' '}
                  <strong className="text-ink">
                    {formatNumber(Number(r.DinhLuongChuan) * sizeFactor * quantity)} {r.DonViTinh}
                  </strong>
                </span>
              ))}
              {selectedToppings.map((name) => {
                const t = toppings.find((x) => x.TenTuyChon === name);
                if (!t || !Number(t.DinhLuongTieuHao)) return null;
                return (
                  <span
                    key={`tp-${t.MaTC}`}
                    className="text-xs px-2.5 py-1 rounded-md bg-accent-soft border border-amber-200 text-amber-900 tabular-nums"
                  >
                    {t.TenTuyChon}:{' '}
                    <strong>
                      {formatNumber(Number(t.DinhLuongTieuHao) * quantity)} {t.DonViTinh || 'g'}
                    </strong>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
