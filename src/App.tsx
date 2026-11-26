import React from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { GuruDashboard } from './pages/guru/GuruDashboard';
import { SiswaDashboard } from './pages/siswa/SiswaDashboard';
import { OfflineIndicator } from './components/PWAInstallButton';

const AppRouter: React.FC = () => {
  const { loading, profile } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-blue-700 dark:border-slate-800 dark:border-t-blue-500" />
          <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
            Memuat UjianAman...
          </p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <LoginPage />;
  }

  if (profile.role === 'admin') {
    return <AdminDashboard />;
  }
  if (profile.role === 'guru') {
    return <GuruDashboard />;
  }
  return <SiswaDashboard />;
};

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
      <OfflineIndicator />
    </AuthProvider>
  );
}
