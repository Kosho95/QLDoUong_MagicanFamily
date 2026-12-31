import React, { useEffect, useState } from 'react';
import { BarChart3, Package, ReceiptText, Truck, Users } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatVND } from '../utils/format.js';
import { StaffShell } from '../components/StaffShell.jsx';
import { AccountManagementPanel } from '../components/AccountManagementPanel.jsx';
import StockImportsPage from './StockImportsPage.jsx';
import InventoryPage from './InventoryPage.jsx';
import ReportsPage from './ReportsPage.jsx';
import OrdersPage from './OrdersPage.jsx';
import { Badge, Card, CardHeader, LoadingRows, PageHeader } from '../components/ui.jsx';

const MANAGER_NAV = [
  { id: 'staff', label: 'Nhân viên & Tài khoản', desc: 'Tạo/khóa tài khoản CN', icon: Users },
  { id: 'imports', label: 'Nhập kho chi nhánh', desc: 'PhieuNhapKho & Trigger', icon: Truck },
  { id: 'inventory', label: 'Tồn kho quầy', desc: 'Cảnh báo nguyên liệu', icon: Package },
  { id: 'reports', label: 'Báo cáo chi nhánh', desc: 'Doanh thu & Top món', icon: BarChart3 },
  { id: 'orders', label: 'Lịch sử đơn hàng', desc: 'Đơn hàng chi nhánh', icon: ReceiptText },
];

export default function ManagerDashboardPage({ dbHealth }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('staff');
  const [staffList, setStaffList] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const branchId = user?.maCN || 1;

  useEffect(() => {
    if (tab !== 'staff') return;
    setLoadingStaff(true);
    api
      .employees(user?.vaiTro === 'QuanLy' ? { branchId: user.maCN } : {})
      .then((res) => setStaffList(res.data || []))
      .catch(() => setStaffList([]))
      .finally(() => setLoadingStaff(false));
  }, [tab, user]);

  return (
    <StaffShell
      title="Quản lý Chi nhánh"
      subtitle={user?.tenCN || `Chi nhánh #${branchId}`}
      navItems={MANAGER_NAV}
      activeTab={tab}
      onSelectTab={setTab}
      dbHealth={dbHealth}
    >
      {tab === 'staff' && (
        <div className="space-y-5">
          <PageHeader
            title={`Nhân sự & Tài khoản — ${user?.tenCN || `Chi nhánh #${branchId}`}`}
            subtitle="Phạm vi bảo mật: Quản lý chỉ xem và thao tác dữ liệu thuộc chi nhánh của mình."
          />

          <AccountManagementPanel currentUser={user} />

          <Card className="overflow-hidden">
            <CardHeader>
              <h2 className="text-sm font-semibold text-ink">
                Danh sách nhân viên tại chi nhánh ({staffList.length})
              </h2>
            </CardHeader>
            {loadingStaff ? (
              <LoadingRows rows={4} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-subtle text-ink-secondary text-xs uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Mã NV</th>
                      <th className="text-left px-4 py-3 font-semibold">Họ tên</th>
                      <th className="text-left px-4 py-3 font-semibold">Vị trí</th>
                      <th className="text-left px-4 py-3 font-semibold">Ca làm việc</th>
                      <th className="text-right px-4 py-3 font-semibold">Lương cơ bản</th>
                      <th className="text-left px-4 py-3 font-semibold">Tài khoản</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {staffList.map((nv) => (
                      <tr key={nv.MaNV} className="hover:bg-canvas/70">
                        <td className="px-4 py-3 font-mono text-xs text-ink-muted">#{nv.MaNV}</td>
                        <td className="px-4 py-3 font-semibold text-ink">{nv.HoTen}</td>
                        <td className="px-4 py-3 text-xs">{nv.ViTri}</td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">{nv.CaLamViec}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {formatVND(nv.LuongCoBan)}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {nv.TenDangNhap ? (
                            <Badge className="bg-brand-soft text-brand border-brand-border font-mono">
                              @{nv.TenDangNhap} ({nv.VaiTroTK})
                            </Badge>
                          ) : (
                            <span className="text-ink-muted italic">Chưa cấp TK</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'imports' && (
        <StockImportsPage
          defaultBranchId={branchId}
          onNavigate={(t) => {
            if (t === 'inventory') setTab('inventory');
          }}
        />
      )}
      {tab === 'inventory' && <InventoryPage defaultBranchId={branchId} />}
      {tab === 'reports' && <ReportsPage />}
      {tab === 'orders' && <OrdersPage defaultBranchId={branchId} />}
    </StaffShell>
  );
}
