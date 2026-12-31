import React, { useState } from 'react';
import { ListOrdered, Package, ShoppingBag, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { StaffShell } from '../components/StaffShell.jsx';
import { OnlineOrderQueue } from '../components/OnlineOrderQueue.jsx';
import PosPage from './PosPage.jsx';
import InventoryPage from './InventoryPage.jsx';
import CustomersPage from './CustomersPage.jsx';
import { PageHeader } from '../components/ui.jsx';

const POS_NAV = [
  { id: 'pos', label: 'Bán hàng tại quầy', desc: 'Lập đơn Tại quầy', icon: ShoppingBag },
  { id: 'queue', label: 'Hàng đợi đơn online', desc: 'Đến lấy • Giao hàng • Tách đá', icon: ListOrdered },
  { id: 'inventory', label: 'Tồn kho quầy', desc: 'Đọc real-time chi nhánh', icon: Package },
  { id: 'customers', label: 'Khách hàng', desc: 'Tra cứu & tạo thành viên', icon: Users },
];

export default function PosWorkspacePage({ dbHealth, onOrderCreated }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('pos');
  const branchId = user?.maCN || 1;

  return (
    <StaffShell
      title="Quầy Pha Chế (POS)"
      subtitle={user?.tenCN || `Chi nhánh #${branchId}`}
      navItems={POS_NAV}
      activeTab={tab}
      onSelectTab={setTab}
      dbHealth={dbHealth}
    >
      {tab === 'pos' && (
        <PosPage
          defaultBranchId={branchId}
          onOrderCreated={onOrderCreated}
          onNavigate={(target) => {
            if (target === 'inventory') setTab('inventory');
          }}
        />
      )}
      {tab === 'queue' && (
        <div className="space-y-4">
          <PageHeader
            title="Hàng đợi đơn hàng chi nhánh"
            subtitle="Phân loại Tất cả / Đến lấy / Giao hàng / Tại quầy — nổi bật tag Tách đá riêng cho Barista."
          />
          <OnlineOrderQueue branchId={user?.vaiTro === 'Admin' ? '' : branchId} />
        </div>
      )}
      {tab === 'inventory' && <InventoryPage defaultBranchId={branchId} />}
      {tab === 'customers' && <CustomersPage />}
    </StaffShell>
  );
}
