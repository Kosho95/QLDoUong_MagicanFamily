import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Edit3, History, RefreshCw } from 'lucide-react';
import { api } from '../api.js';
import { formatVND } from '../utils/format.js';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  inputClass,
  LoadingRows,
  Modal,
  PageHeader,
} from '../components/ui.jsx';

export default function MenuHistoryPage() {
  const [drinks, setDrinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [editing, setEditing] = useState(null);
  const [priceInput, setPriceInput] = useState('');
  const [activeInput, setActiveInput] = useState(true);
  const [saving, setSaving] = useState(false);

  const [historyModal, setHistoryModal] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadDrinks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.drinks();
      setDrinks(res.data || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDrinks();
  }, [loadDrinks]);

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
      loadDrinks();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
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

  return (
    <div className="space-y-4">
      <PageHeader
        title="Quản lý Menu & Lịch sử giá Temporal"
        subtitle="dbo.DoUong là System-Versioned Temporal Table (UTC → hiển thị UTC+7). Đổi giá mới không làm sai DonGiaCoBan trong hóa đơn cũ."
        actions={
          <Button variant="secondary" size="sm" onClick={loadDrinks}>
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </Button>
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
                  <th className="text-right px-4 py-3 font-semibold">Giá cơ bản hiện hành</th>
                  <th className="text-left px-4 py-3 font-semibold">Hiệu lực từ (UTC+7)</th>
                  <th className="text-center px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="text-center px-4 py-3 font-semibold">Lần đổi giá</th>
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
                    <td className="px-4 py-3 text-center text-xs tabular-nums">
                      <Badge className="bg-subtle text-ink-secondary border-line">
                        {drink.SoLanDoiGia} phiên bản cũ
                      </Badge>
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
                    ver.isCurrent
                      ? 'bg-brand-soft border-brand-border'
                      : 'bg-canvas border-line'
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
