import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { Layout } from './components/Layout.jsx';
import PosPage from './pages/PosPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import StockImportsPage from './pages/StockImportsPage.jsx';
import MenuHistoryPage from './pages/MenuHistoryPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';

export default function App() {
  const [activePage, setActivePage] = useState('pos');
  const [dbHealth, setDbHealth] = useState(null);
  const [lastBranchId, setLastBranchId] = useState(1);

  const checkHealth = useCallback(async () => {
    try {
      const res = await api.health();
      setDbHealth(res);
    } catch (err) {
      setDbHealth({ status: 'error', message: err.message });
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const handleOrderCreated = useCallback(() => {
    checkHealth();
  }, [checkHealth]);

  const renderPage = () => {
    switch (activePage) {
      case 'pos':
        return (
          <PosPage
            defaultBranchId={lastBranchId}
            onBranchChange={setLastBranchId}
            onOrderCreated={handleOrderCreated}
            onNavigate={setActivePage}
          />
        );
      case 'orders':
        return <OrdersPage defaultBranchId={lastBranchId} />;
      case 'inventory':
        return <InventoryPage defaultBranchId={lastBranchId} />;
      case 'imports':
        return <StockImportsPage defaultBranchId={lastBranchId} onNavigate={setActivePage} />;
      case 'menu':
        return <MenuHistoryPage />;
      case 'customers':
        return <CustomersPage />;
      case 'reports':
        return <ReportsPage />;
      default:
        return null;
    }
  };

  return (
    <Layout activePage={activePage} onNavigate={setActivePage} dbHealth={dbHealth}>
      {renderPage()}
    </Layout>
  );
}
