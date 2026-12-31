import React, { useState } from 'react';
import { BarChart3, History, Package, ReceiptText, ShieldCheck, Store, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { StaffShell } from '../components/StaffShell.jsx';
import { AccountManagementPanel } from '../components/AccountManagementPanel.jsx';
import { BranchManagementPanel } from '../components/BranchManagementPanel.jsx';
import ReportsPage from './ReportsPage.jsx';
import MenuHistoryPage from './MenuHistoryPage.jsx';
import InventoryPage from './InventoryPage.jsx';
import StockImportsPage from './StockImportsPage.jsx';
import OrdersPage from './OrdersPage.jsx';
import { PageHeader } from '../components/ui.jsx';

const ADMIN_NAV = [
  { id: 'reports', label: 'Báo cáo toàn chuỗi', desc: 'PIVOT • DENSE_RANK • OPENJSON', icon: BarChart3 },
  { id: 'menu', label: 'Menu, Topping & Giá', desc: 'Thêm món + Temporal UTC+7', icon: History },
  { id: 'branches', label: 'Quản lý chi nhánh', desc: 'Thêm / sửa / khóa mềm CN', icon: Store },
  { id: 'accounts', label: 'Quản lý tài khoản', desc: 'Admin • QuanLy • NV • KH', icon: ShieldCheck },
  { id: 'inventory', label: 'Tồn kho toàn chuỗi', desc: 'Tất cả chi nhánh', icon: Package },
  { id: 'imports', label: 'Nhập hàng kho', desc: 'PhieuNhapKho toàn chuỗi', icon: Truck },
  { id: 'orders', label: 'Lịch sử đơn hàng', desc: '12.000+ hóa đơn', icon: ReceiptText },
];

export default function AdminDashboardPage({ dbHealth }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('reports');

  return (
    <StaffShell
      title="Quản trị Hệ thống"
      subtitle="Admin • Toàn chuỗi"
      navItems={ADMIN_NAV}
      activeTab={tab}
      onSelectTab={setTab}
      dbHealth={dbHealth}
    >
      {tab === 'reports' && <ReportsPage />}
      {tab === 'menu' && <MenuHistoryPage />}
      {tab === 'branches' && (
        <div className="space-y-4">
          <PageHeader
            title="Quản lý chi nhánh toàn chuỗi"
            subtitle="Thêm chi nhánh mới tự khởi tạo TonKhoQuay; khóa chi nhánh tạm ngừng nhận đơn mới."
          />
          <BranchManagementPanel />
        </div>
      )}
      {tab === 'accounts' && (
        <div className="space-y-4">
          <PageHeader
            title="Quản lý toàn bộ tài khoản hệ thống"
            subtitle="Tạo tài khoản Admin / QuanLy / NhanVien và khóa/mở tài khoản trên toàn chuỗi."
          />
          <AccountManagementPanel currentUser={user} />
        </div>
      )}
      {tab === 'inventory' && <InventoryPage defaultBranchId="" />}
      {tab === 'imports' && (
        <StockImportsPage
          defaultBranchId={1}
          onNavigate={(t) => {
            if (t === 'inventory') setTab('inventory');
          }}
        />
      )}
      {tab === 'orders' && <OrdersPage />}
    </StaffShell>
  );
}
