import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api.js';
import { AuthProvider, getHomePathForRole, useAuth } from './context/AuthContext.jsx';
import CustomerOrderPage from './pages/CustomerOrderPage.jsx';
import CustomerLoginPage from './pages/CustomerLoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import StaffLoginPage from './pages/StaffLoginPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import PosWorkspacePage from './pages/PosWorkspacePage.jsx';
import ManagerDashboardPage from './pages/ManagerDashboardPage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';

function ProtectedRoute({ allowedRoles, redirectTo = '/staff/login', children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-sm text-ink-muted">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.vaiTro)) {
    return <Navigate to={getHomePathForRole(user.vaiTro)} replace />;
  }

  return children;
}

function AppRoutes() {
  const [dbHealth, setDbHealth] = useState(null);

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

  return (
    <Routes>
      {/* Cổng Khách hàng */}
      <Route path="/" element={<CustomerOrderPage />} />
      <Route path="/login" element={<CustomerLoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Cổng Nội bộ */}
      <Route path="/staff/login" element={<StaffLoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      <Route
        path="/pos"
        element={
          <ProtectedRoute allowedRoles={['NhanVien', 'QuanLy', 'Admin']}>
            <PosWorkspacePage dbHealth={dbHealth} onOrderCreated={checkHealth} />
          </ProtectedRoute>
        }
      />

      <Route
        path="/manager"
        element={
          <ProtectedRoute allowedRoles={['QuanLy', 'Admin']}>
            <ManagerDashboardPage dbHealth={dbHealth} />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['Admin']}>
            <AdminDashboardPage dbHealth={dbHealth} />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
