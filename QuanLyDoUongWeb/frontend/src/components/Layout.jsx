import React, { useState } from 'react';
import {
  BarChart3,
  Coffee,
  Database,
  History,
  Menu,
  Package,
  ReceiptText,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'pos', label: 'Bán hàng (POS)', desc: 'Đặt nước & tính tiền', icon: ShoppingBag },
  { id: 'orders', label: 'Lịch sử đơn hàng', desc: 'Đối chiếu Hóa đơn & JSON', icon: ReceiptText },
  { id: 'inventory', label: 'Tồn kho quầy', desc: 'Theo dõi trừ kho real-time', icon: Package },
  { id: 'imports', label: 'Nhập hàng kho', desc: 'Phiếu nhập & Trigger cộng', icon: Truck },
  { id: 'menu', label: 'Menu & Lịch sử giá', desc: 'Temporal Table UTC+7', icon: History },
  { id: 'customers', label: 'Khách hàng', desc: 'Tích điểm & Hạng TV', icon: Users },
  { id: 'reports', label: 'Báo cáo nhanh', desc: 'PIVOT • DENSE_RANK • JSON', icon: BarChart3 },
];

export function Layout({ activePage, onNavigate, dbHealth, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isConnected = dbHealth?.status === 'ok';

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center shrink-0">
            <Coffee className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-ink truncate leading-tight">Quầy Pha Chế</div>
            <div className="text-[11px] text-ink-muted font-mono truncate">QuanLyDoUongDB</div>
          </div>
        </div>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg text-ink-muted hover:bg-subtle"
          onClick={() => setMobileOpen(false)}
          aria-label="Đóng menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Điều hướng chính">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                active
                  ? 'bg-brand-soft text-brand border border-brand-border'
                  : 'text-ink-secondary hover:bg-subtle border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : 'text-ink-muted'}`} />
              <div className="min-w-0">
                <div className={`text-sm leading-tight truncate ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </div>
                <div className="text-[11px] text-ink-muted truncate mt-0.5">{item.desc}</div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-line">
        <div
          className={`p-3 rounded-xl border text-xs ${
            isConnected
              ? 'bg-matcha-soft border-green-200 text-matcha'
              : 'bg-danger-soft border-red-200 text-danger'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>{isConnected ? 'SQL Server đã kết nối' : 'Chưa kết nối SQL Server'}</span>
          </div>
          {isConnected ? (
            <div className="mt-1 text-[11px] text-green-800 font-mono tabular-nums space-y-0.5">
              <div>{dbHealth.database.databaseName}</div>
              <div>
                {Number(dbHealth.database.totalOrders).toLocaleString('vi-VN')} HĐ •{' '}
                {Number(dbHealth.database.totalDrinks)} món
              </div>
            </div>
          ) : (
            <div className="mt-1 text-[11px] text-red-800 leading-snug">
              Kiểm tra file <code className="font-mono">backend/.env</code> và chạy backend server.
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface border-r border-line z-30">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-surface h-full shadow-pop z-50">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-20 h-14 bg-surface border-b border-line px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-lg text-ink hover:bg-subtle"
            aria-label="Mở menu điều hướng"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold text-ink">Quản Lý Đồ Uống</span>
          <span
            className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-green-600' : 'bg-red-600'}`}
            title={isConnected ? 'Đã kết nối DB' : 'Mất kết nối DB'}
          />
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
