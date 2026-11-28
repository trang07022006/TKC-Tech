import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { setCsrfToken, clearAuth, getCurrentUser, getToken, authApi } from './api';

// Screens (all lazy-loaded into isolated Vite chunks for minimal initial JS payload)
const PublicWarrantyTrackPage = React.lazy(() =>
  import('./pages/PublicWarrantyTrackPage').then((module) => ({ default: module.PublicWarrantyTrackPage }))
);
const PublicRepairTrackPage = React.lazy(() =>
  import('./pages/PublicRepairTrackPage').then((module) => ({ default: module.PublicRepairTrackPage }))
);
const PublicPolicyPage = React.lazy(() =>
  import('./pages/PublicPolicyPage').then((module) => ({ default: module.PublicPolicyPage }))
);
const LoginPage = React.lazy(() =>
  import('./pages/LoginPage').then((module) => ({ default: module.LoginPage }))
);
const DashboardPage = React.lazy(() => import('./pages/DashboardPage').then(module => ({ default: module.DashboardPage })));
const BackupRecoveryPage = React.lazy(() => import('./pages/BackupRecoveryPage').then(module => ({ default: module.BackupRecoveryPage })));
const InventoryPage = React.lazy(() => import('./pages/InventoryPage').then(module => ({ default: module.InventoryPage })));
const SalesPage = React.lazy(() => import('./pages/SalesPage').then(module => ({ default: module.SalesPage })));
const RepairsPage = React.lazy(() => import('./pages/RepairsPage').then(module => ({ default: module.RepairsPage })));
const WarrantiesPage = React.lazy(() => import('./pages/WarrantiesPage').then(module => ({ default: module.WarrantiesPage })));
const PartnersPage = React.lazy(() => import('./pages/PartnersPage').then(module => ({ default: module.PartnersPage })));
const FinanceReportsPage = React.lazy(() => import('./pages/FinanceReportsPage').then(module => ({ default: module.FinanceReportsPage })));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })));

export interface UserSession {
  id: number;
  username: string;
  full_name: string;
}

function resolvePublicScreenFromPath(pathname: string): 'chinh-sach' | 'track-repair' | 'track-warranty' | null {
  const path = pathname.toLowerCase();
  if (path === '/chinh-sach' || path.startsWith('/chinh-sach/')) return 'chinh-sach';
  if (path === '/sua-chua' || path.startsWith('/sua-chua/') || path.startsWith('/track/repair')) return 'track-repair';
  if (
    path === '/bao-hanh' ||
    path.startsWith('/bao-hanh/') ||
    path === '/tra-cuu-bao-hanh' ||
    path.startsWith('/tra-cuu-bao-hanh/') ||
    path === '/track' ||
    path.startsWith('/track/')
  ) {
    return 'track-warranty';
  }
  return null;
}

export const App: React.FC = () => {
  // Auth State — uses HttpOnly SameSite=Strict cookie + in-memory CSRF token (never stores raw session token in localStorage)
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => {
    return getCurrentUser();
  });

  // Navigation State — unauthenticated users land on login (or dedicated public customer portal if path matches)
  const [activeScreen, setActiveScreen] = useState<string>(() => {
    const publicScreen = resolvePublicScreenFromPath(window.location.pathname);
    if (publicScreen) return publicScreen;
    return getCurrentUser() || getToken() ? 'warranties' : 'login';
  });

  // Verify HttpOnly cookie session with backend on app startup
  useEffect(() => {
    // Scrub any legacy session token left in localStorage from older builds
    try {
      localStorage.removeItem('tkc_token');
    } catch {
      // Ignore
    }

    const isPublicPath = resolvePublicScreenFromPath(window.location.pathname) !== null;
    if (isPublicPath && !getCurrentUser()) {
      return;
    }

    let cancelled = false;
    authApi
      .me()
      .then((res) => {
        if (cancelled) return;
        if (res.user) {
          setCsrfToken(res.csrfToken || null);
          setCurrentUser(res.user);
          localStorage.setItem('tkc_user', JSON.stringify(res.user));
          setActiveScreen((prev) => (prev === 'login' ? 'warranties' : prev));
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearAuth();
        setCurrentUser(null);
        setActiveScreen((prev) =>
          prev === 'track-warranty' || prev === 'track-repair' || prev === 'chinh-sach'
            ? prev
            : 'login'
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

    const handlePopState = () => {
      const path = window.location.pathname;
      const publicScreen = resolvePublicScreenFromPath(path);
      if (publicScreen) {
        setActiveScreen(publicScreen);
      } else if (path === '/login') {
        setActiveScreen('login');
      } else {
        setActiveScreen(getCurrentUser() ? 'dashboard' : 'login');
      }
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    if (activeScreen === 'track-warranty') {
      document.title = 'Tra cứu bảo hành — TKC Tech';
    } else if (activeScreen === 'track-repair') {
      document.title = 'Theo dõi sửa chữa — TKC Tech';
    } else if (activeScreen === 'chinh-sach') {
      document.title = 'Chính sách bán hàng & bảo hành — TKC Tech';
    } else {
      document.title = 'TKC Tech - Điện thoại • Sửa chữa • Bảo hành';
    }
  }, [activeScreen]);

  const handleLoginSuccess = (user: UserSession, csrfToken: string) => {
    setCsrfToken(csrfToken || null);
    setCurrentUser(user);
    localStorage.removeItem('tkc_token');
    localStorage.setItem('tkc_user', JSON.stringify(user));
    setActiveScreen('warranties');
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if server is unreachable
    }
    setCurrentUser(null);
    clearAuth();
    setActiveScreen('login');
  };

  const handleSelectScreen = (screenId: string) => {
    // If not logged in and choosing admin screen, redirect to login
    const adminScreens = [
      'dashboard',
      'inventory',
      'sales',
      'repairs',
      'warranties',
      'partners',
      'finance',
      'backup-recovery',
      'settings',
    ];
    if (!currentUser && adminScreens.includes(screenId)) {
      setActiveScreen('login');
      window.history.pushState({}, '', '/login');
      return;
    }
    if (screenId === 'chinh-sach') {
      window.history.pushState({}, '', '/chinh-sach');
    } else if (screenId === 'track-warranty') {
      window.history.pushState({}, '', '/bao-hanh');
    } else if (screenId === 'track-repair') {
      window.history.pushState({}, '', '/track/repair');
    } else if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setActiveScreen(screenId);
  };

  const getScreenTitle = (screenId: string): string => {
    switch (screenId) {
      case 'dashboard':
        return 'Tổng quan';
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
      case 'backup-recovery':
        return 'Sao lưu & Dữ liệu';
      case 'settings':
        return 'Cài đặt';
      case 'chinh-sach':
        return 'Chính sách bán hàng & bảo hành';
      case 'track-warranty':
        return 'Tra cứu bảo hành';
      case 'track-repair':
        return 'Theo dõi sửa chữa';
      case 'login':
        return 'Đăng nhập';
      default:
        return 'Tổng quan';
    }
  };

  // Render main screen component
  const renderScreen = () => {
    switch (activeScreen) {
      case 'track-warranty':
        return <PublicWarrantyTrackPage onNavigate={handleSelectScreen} />;
      case 'track-repair':
        return <PublicRepairTrackPage onNavigate={handleSelectScreen} />;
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
      case 'backup-recovery':
        return <BackupRecoveryPage />;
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
    if (activeScreen === 'chinh-sach') {
      return (
        <div className="min-h-screen tkc-bg-travertine">
          <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
            <PublicPolicyPage onNavigate={handleSelectScreen} />
          </React.Suspense>
        </div>
      );
    }
    if (activeScreen === 'track-warranty') {
      return (
        <div className="min-h-screen tkc-bg-travertine">
          <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
            <PublicWarrantyTrackPage onNavigate={handleSelectScreen} />
          </React.Suspense>
        </div>
      );
    }
    if (activeScreen === 'track-repair') {
      return (
        <div className="min-h-screen tkc-bg-travertine">
          <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
            <PublicRepairTrackPage onNavigate={handleSelectScreen} />
          </React.Suspense>
        </div>
      );
    }
    return (
      <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
        <LoginPage
          onLoginSuccess={(user, token) => handleLoginSuccess(user, token)}
        />
      </React.Suspense>
    );
  }

  // Standalone customer views (always clean standalone layout, even if admin previews directly)
  if (activeScreen === 'chinh-sach') {
    return (
      <div className="min-h-screen tkc-bg-travertine">
        <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
          <PublicPolicyPage onNavigate={handleSelectScreen} isAdminViewing={true} />
        </React.Suspense>
      </div>
    );
  }
  if (activeScreen === 'track-warranty') {
    return (
      <div className="min-h-screen tkc-bg-travertine">
        <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
          <PublicWarrantyTrackPage onNavigate={handleSelectScreen} isAdminViewing={true} />
        </React.Suspense>
      </div>
    );
  }
  if (activeScreen === 'track-repair') {
    return (
      <div className="min-h-screen tkc-bg-travertine">
        <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
          <PublicRepairTrackPage onNavigate={handleSelectScreen} isAdminViewing={true} />
        </React.Suspense>
      </div>
    );
  }

  // If authenticated user deliberately visits 'login', show standalone LoginPage
  if (activeScreen === 'login') {
    return (
      <React.Suspense fallback={<p className="p-6 text-sm text-slate-500" role="status">Đang tải…</p>}>
        <LoginPage
          onLoginSuccess={(user, token) => handleLoginSuccess(user, token)}
        />
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4ebdd] flex text-slate-800 font-sans antialiased selection:bg-blue-600 selection:text-white">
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

      {/* Main Right Content Area: Top Navbar + Page Content with Full-Width Travertine Background */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen tkc-bg-travertine">
        <Navbar
          currentUser={currentUser}
          onLogout={handleLogout}
          isOffline={isOffline}
          activeScreenTitle={getScreenTitle(activeScreen)}
          onNavigate={handleSelectScreen}
        />

        <main className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 pb-24 md:pb-8 overflow-y-auto flex flex-col">
          <React.Suspense fallback={<p role="status">Đang tải màn hình…</p>}>{renderScreen()}</React.Suspense>
        </main>
      </div>

      {/* Bottom Mobile Navigation */}
      <MobileNav
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        isAdmin={true}
      />
    </div>
  );
};

export default App;
