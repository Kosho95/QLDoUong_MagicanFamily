import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Coffee,
  Database,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ChangePasswordModal } from './ChangePasswordModal.jsx';
import { Badge, Button } from './ui.jsx';

export function StaffShell({
  title,
  subtitle,
  navItems,
  activeTab,
  onSelectTab,
  dbHealth,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showChangePwd, setShowChangePwd] = useState(false);

  const isConnected = dbHealth?.status === 'ok';

  const handleLogout = async () => {
    await logout();
    navigate('/staff/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center shrink-0">
            <Coffee className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-ink truncate leading-tight">{title}</div>
            <div className="text-[11px] text-ink-muted truncate">{subtitle}</div>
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

      {/* User card */}
      <div className="px-4 py-3 border-b border-line bg-canvas/60">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink truncate">{user?.hoTen}</span>
          <Badge className="bg-brand-soft text-brand border-brand-border shrink-0">
            {user?.vaiTro}
          </Badge>
        </div>
        <div className="text-[11px] text-ink-muted mt-0.5 truncate">
          @{user?.tenDangNhap} {user?.tenCN ? `• ${user.tenCN}` : '• Toàn chuỗi'}
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Điều hướng quản trị">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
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
                {item.desc && (
                  <div className="text-[11px] text-ink-muted truncate mt-0.5">{item.desc}</div>
                )}
              </div>
            </button>
          );
        })}

        {/* Quick cross-links */}
        <div className="pt-3 mt-3 border-t border-line space-y-1">
          {user?.vaiTro === 'Admin' && (
            <>
              <Link
                to="/admin"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Trang Admin (/admin)
              </Link>
              <Link
                to="/manager"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <Store className="w-3.5 h-3.5" />
                Trang Quản lý (/manager)
              </Link>
            </>
          )}
          {(user?.vaiTro === 'Admin' || user?.vaiTro === 'QuanLy') && (
            <Link
              to="/pos"
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <Coffee className="w-3.5 h-3.5" />
              Màn hình Quầy (/pos)
            </Link>
          )}
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-ink-muted hover:bg-subtle hover:text-ink"
          >
            Trang đặt nước (/)
          </Link>
        </div>
      </nav>

      <div className="p-3 border-t border-line space-y-2">
        <div
          className={`p-2.5 rounded-xl border text-xs ${
            isConnected
              ? 'bg-matcha-soft border-green-200 text-matcha'
              : 'bg-danger-soft border-red-200 text-danger'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>{isConnected ? 'SQL Server Live' : 'Mất kết nối DB'}</span>
          </div>
          {isConnected && (
            <div className="text-[11px] font-mono text-green-800 mt-0.5 tabular-nums">
              {Number(dbHealth.database.totalOrders).toLocaleString('vi-VN')} HĐ
            </div>
          )}
        </div>
        <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setShowChangePwd(true)}>
          <KeyRound className="w-3.5 h-3.5" />
          Đổi mật khẩu
        </Button>
        <Button variant="secondary" size="sm" className="w-full" onClick={handleLogout}>
          <LogOut className="w-3.5 h-3.5" />
          Đăng xuất
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface border-r border-line z-30">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-surface h-full shadow-pop z-50">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-20 h-14 bg-surface border-b border-line px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-lg text-ink hover:bg-subtle"
            aria-label="Mở menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold text-ink">{title}</span>
          <Badge className="bg-brand-soft text-brand border-brand-border">{user?.vaiTro}</Badge>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
      <ChangePasswordModal open={showChangePwd} onClose={() => setShowChangePwd(false)} />
    </div>
  );
}
