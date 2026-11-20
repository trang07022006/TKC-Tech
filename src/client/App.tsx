import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { PrintInvoice } from './components/PrintInvoice';
import { setToken, clearAuth, getCurrentUser, getToken, authApi } from './api';

// Screens
import { PublicWarrantyTrackPage } from './pages/PublicWarrantyTrackPage';
import { PublicRepairTrackPage } from './pages/PublicRepairTrackPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { QRStudioPage } from './pages/QRStudioPage';
import { InfrastructurePage } from './pages/InfrastructurePage';
import { BackupRecoveryPage } from './pages/BackupRecoveryPage';
import { PrivacyAndApiPage } from './pages/PrivacyAndApiPage';
import { InventoryPage } from './pages/InventoryPage';
import { SalesPage } from './pages/SalesPage';
import { RepairsPage } from './pages/RepairsPage';
import { WarrantiesPage } from './pages/WarrantiesPage';
import { PartnersPage } from './pages/PartnersPage';
import { FinanceReportsPage } from './pages/FinanceReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export interface UserSession {
  id: number;
  username: string;
  full_name: string;
}

export const App: React.FC = () => {
  // Auth State — never defaults to a fake admin or bundled session token (F01)
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => {
    const token = getToken();
    return token ? getCurrentUser() : null;
  });

  const [, setAuthToken] = useState<string | null>(() => getToken());

  // Navigation State — unauthenticated users land on login (or public tracking if path matches)
  const [activeScreen, setActiveScreen] = useState<string>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/track/repair')) return 'track-repair';
    if (path.startsWith('/track')) return 'track-warranty';
    return getToken() ? 'warranties' : 'login';
  });

  // Verify stored session with backend on app startup
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCurrentUser(null);
      return;
    }
    let cancelled = false;
    authApi
      .me()
      .then((res) => {
        if (cancelled) return;
        if (res.user) {
          setCurrentUser(res.user);
          localStorage.setItem('tkc_user', JSON.stringify(res.user));
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearAuth();
        setCurrentUser(null);
        setAuthToken(null);
        setActiveScreen((prev) =>
          prev === 'track-warranty' || prev === 'track-repair' ? prev : 'login'
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Offline Detection
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Print Invoice Modal State
  const [printOrder, setPrintOrder] = useState<any | null>(null);

  const handleLoginSuccess = (user: UserSession, token: string) => {
    setCurrentUser(user);
    setAuthToken(token);
    localStorage.setItem('tkc_user', JSON.stringify(user));
    setToken(token);
    setActiveScreen('warranties');
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if server is unreachable
    }
    setCurrentUser(null);
    setAuthToken(null);
    clearAuth();
    setActiveScreen('login');
  };

  const handleSelectScreen = (screenId: string) => {
    // If not logged in and choosing admin screen, redirect to login
    const adminScreens = [
      'dashboard',
      'workflows',
      'qr-studio',
      'infrastructure',
      'backup-recovery',
      'privacy-api',
      'inventory',
      'sales',
      'repairs',
      'warranties',
      'partners',
      'finance',
      'settings',
    ];
    if (!currentUser && adminScreens.includes(screenId)) {
      setActiveScreen('login');
      return;
    }
    setActiveScreen(screenId);
  };

  const getScreenTitle = (screenId: string): string => {
    switch (screenId) {
      case 'dashboard':
        return 'Overview';
      case 'workflows':
        return 'Workflows';
      case 'qr-studio':
        return 'QR Studio';
      case 'infrastructure':
        return 'Infrastructure';
      case 'backup-recovery':
        return 'Backup & Recovery';
      case 'privacy-api':
        return 'Privacy & API';
      case 'inventory':
        return 'Kho hàng';
      case 'sales':
        return 'Bán hàng';
      case 'repairs':
        return 'Sửa chữa';
      case 'warranties':
        return 'Bảo hành';
      case 'partners':
        return 'Khách hàng';
      case 'finance':
        return 'Thu chi & Báo cáo';
      case 'settings':
        return 'Cài đặt';
      case 'track-warranty':
        return 'Tra cứu bảo hành';
      case 'track-repair':
        return 'Theo dõi sửa chữa';
      case 'login':
        return 'Đăng nhập';
      default:
        return 'Overview';
    }
  };

  // Render main screen component
  const renderScreen = () => {
    switch (activeScreen) {
      case 'track-warranty':
        return <PublicWarrantyTrackPage />;
      case 'track-repair':
        return <PublicRepairTrackPage />;
      case 'login':
        return (
          <LoginPage
            onLoginSuccess={(user, token) => handleLoginSuccess(user, token)}
          />
        );
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={(screen) => handleSelectScreen(screen)}
          />
        );
      case 'workflows':
        return <WorkflowsPage />;
      case 'qr-studio':
        return <QRStudioPage />;
      case 'infrastructure':
        return <InfrastructurePage />;
      case 'backup-recovery':
        return <BackupRecoveryPage />;
      case 'privacy-api':
        return <PrivacyAndApiPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'sales':
        return <SalesPage />;
      case 'repairs':
        return <RepairsPage />;
      case 'warranties':
        return <WarrantiesPage />;
      case 'partners':
        return <PartnersPage />;
      case 'finance':
        return <FinanceReportsPage />;
      case 'settings':
        return <SettingsPage currentUsername={currentUser?.username} />;
      default:
        return (
          <DashboardPage
            onNavigate={(screen) => handleSelectScreen(screen)}
          />
        );
    }
  };

  // Standalone Views for unauthenticated visitors (No Sidebar, No Admin Top Navbar)
  if (!currentUser) {
    if (activeScreen === 'track-warranty') {
      return (
        <div className="min-h-screen bg-[#f5f5f7]">
          <PublicWarrantyTrackPage />
        </div>
      );
    }
    if (activeScreen === 'track-repair') {
      return (
        <div className="min-h-screen bg-[#f5f5f7]">
          <PublicRepairTrackPage />
        </div>
      );
    }
    return (
      <LoginPage
        onLoginSuccess={(user, token) => handleLoginSuccess(user, token)}
      />
    );
  }

  // If authenticated user deliberately visits 'login', show standalone LoginPage
  if (activeScreen === 'login') {
    return (
      <LoginPage
        onLoginSuccess={(user, token) => handleLoginSuccess(user, token)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f5f7] flex text-slate-800 font-sans antialiased selection:bg-blue-600 selection:text-white">
      {/* Offline Warning Banner */}
      {isOffline && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-amber-500 text-slate-900 px-4 py-1.5 text-xs font-bold text-center flex items-center justify-center space-x-2 shadow">
          <span>⚠️ Thiết bị đang mất kết nối mạng. Hệ thống chuyển sang chế độ ngoại tuyến an toàn.</span>
        </div>
      )}

      {/* Desktop Sidebar on the left (full height) */}
      <Sidebar
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        isAdmin={true}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main Right Area: Top Navbar + Page Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <Navbar
          currentUser={currentUser}
          onLogout={handleLogout}
          isOffline={isOffline}
          activeScreenTitle={getScreenTitle(activeScreen)}
          onNavigate={handleSelectScreen}
        />

        <main className="flex-1 p-4 md:p-6 lg:p-7 pb-24 md:pb-8 overflow-y-auto">
          {renderScreen()}
        </main>
      </div>

      {/* Bottom Mobile Navigation */}
      <MobileNav
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        isAdmin={true}
      />

      {/* Printable Invoice Modal (if active) */}
      {printOrder && (
        <PrintInvoice
          order={printOrder}
          onClose={() => setPrintOrder(null)}
        />
      )}
    </div>
  );
};

export default App;
