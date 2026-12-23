import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AdminLayout } from '@/layouts/AdminLayout';
import { ProtectedRoute } from './ProtectedRoute';

// Auth Pages (Owner / Admin / Staff only)
import { OwnerLoginPage } from '@/pages/auth/OwnerLoginPage';
import { CustomerRegisterPage } from '@/pages/auth/CustomerRegisterPage';
import { TenantRegistrationPage } from '@/pages/auth/TenantRegistrationPage';

// Admin Pages
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminRestaurantsPage } from '@/pages/admin/AdminRestaurantsPage';
import { AdminBranchesPage } from '@/pages/admin/AdminBranchesPage';
import { AdminMenuPage } from '@/pages/admin/AdminMenuPage';
import { AdminOrdersPage } from '@/pages/admin/AdminOrdersPage';
import { AdminBillsPage } from '@/pages/admin/AdminBillsPage';
import { AdminTaxPage } from '@/pages/admin/AdminTaxPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminRolesPage } from '@/pages/admin/AdminRolesPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';
import { AdminLoyaltyRemindersPage } from '@/pages/admin/AdminLoyaltyRemindersPage';
import { AdminTablesPage } from '@/pages/admin/AdminTablesPage';

const LegacyInvitationRedirect: React.FC = () => {
  const { search } = useLocation();
  return <Navigate to={`/accept-invitation${search}`} replace />;
};

const RegisterEntry: React.FC = () => {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (params.has('invitation') || params.has('token')) {
    return <Navigate to={`/accept-invitation${search}`} replace />;
  }
  return <TenantRegistrationPage />;
};

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Root redirects to Admin Portal (ProtectedRoute sends unauthenticated users to /login) */}
      <Route path="/" element={<Navigate to="/admin" replace />} />

      {/* Standalone Auth (Restaurant Owner / Admin / Staff) */}
      <Route path="/login" element={<OwnerLoginPage />} />
      <Route path="/register" element={<RegisterEntry />} />
      <Route path="/register/owner" element={<TenantRegistrationPage />} />
      <Route path="/register/organization" element={<TenantRegistrationPage />} />
      <Route path="/register/tenant" element={<TenantRegistrationPage />} />
      <Route path="/accept-invitation" element={<CustomerRegisterPage />} />
      <Route path="/register/customer" element={<LegacyInvitationRedirect />} />

      {/* Tenant Admin Portal (Protected) */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute requiredPortal="admin">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="restaurants" element={<AdminRestaurantsPage />} />
        <Route path="branches" element={<AdminBranchesPage />} />
        <Route path="menus" element={<AdminMenuPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="bills" element={<AdminBillsPage />} />
        <Route path="taxes" element={<AdminTaxPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="roles" element={<AdminRolesPage />} />
        <Route path="customers" element={<AdminUsersPage />} />
        <Route path="loyalty-reminders" element={<AdminLoyaltyRemindersPage />} />
        <Route path="tables" element={<AdminTablesPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>

      {/* Wildcard / Fallback */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};
