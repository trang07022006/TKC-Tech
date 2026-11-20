import React, { useState } from 'react';
import {
  LayoutGrid,
  GitFork,
  QrCode,
  Server,
  HardDrive,
  ShieldCheck,
  Settings,
  Package,
  ShoppingCart,
  Wrench,
  Shield,
  Users,
  BarChart2,
  ExternalLink,
  LogOut,
  ChevronRight,
  ChevronDown,
  Box,
} from 'lucide-react';

interface SidebarProps {
  activeScreen: string;
  onSelectScreen: (screenId: string) => void;
  isAdmin: boolean;
  currentUser?: { id: number; username: string; full_name: string } | null;
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onSelectScreen,
  isAdmin,
  currentUser,
  onLogout,
}) => {
  const [showStoreOps, setShowStoreOps] = useState<boolean>(() => {
    // Keep open if currently viewing a store ops screen
    const storeScreens = ['inventory', 'sales', 'repairs', 'warranties', 'partners', 'finance'];
    return storeScreens.includes(activeScreen);
  });

  const [showPublicPortal, setShowPublicPortal] = useState<boolean>(() => {
    return activeScreen === 'track-warranty' || activeScreen === 'track-repair';
  });

  // Primary Platform Nav Items (exact match to user's screenshots)
  const platformNavItems = [
    { id: 'dashboard', label: 'Overview', icon: LayoutGrid },
    { id: 'workflows', label: 'Workflows', icon: GitFork },
    { id: 'qr-studio', label: 'QR Studio', icon: QrCode },
    { id: 'infrastructure', label: 'Infrastructure', icon: Server },
    { id: 'backup-recovery', label: 'Backup & Recovery', icon: HardDrive },
    { id: 'privacy-api', label: 'Privacy & API', icon: ShieldCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  // Core Store Business Operations (Nghiệp vụ cửa hàng)
  const storeOpsItems = [
    { id: 'sales', label: 'Bán hàng', icon: ShoppingCart },
    { id: 'repairs', label: 'Sửa chữa', icon: Wrench },
    { id: 'warranties', label: 'Bảo hành', icon: Shield },
    { id: 'inventory', label: 'Kho hàng', icon: Package },
    { id: 'partners', label: 'Khách hàng', icon: Users },
    { id: 'finance', label: 'Thu chi & Báo cáo', icon: BarChart2 },
  ];

  const publicMenuItems = [
    { id: 'track-warranty', label: 'Tra cứu bảo hành' },
    { id: 'track-repair', label: 'Theo dõi sửa chữa' },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200/80 min-h-screen p-5 shrink-0 justify-between select-none transition-all">
      {/* Top Section: Logo & Nav items */}
      <div className="space-y-6">
        {/* Brand Header with 3D Cube Icon */}
        <div
          onClick={() => onSelectScreen('dashboard')}
          className="flex items-center space-x-3 px-2 py-1 cursor-pointer group"
        >
          {/* Black Cube Logo from Screenshot */}
          <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform duration-300">
            <Box className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold text-slate-900 tracking-tight leading-tight">
              TKC tech
            </span>
          </div>
        </div>

        {/* Platform Navigation (from screenshots) */}
        <nav className="space-y-1">
          {platformNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectScreen(item.id)}
                className={`w-full flex items-center px-3.5 py-2.5 rounded-2xl text-xs font-medium transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-slate-100/90 text-slate-950 font-semibold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 mr-3 shrink-0 ${isActive ? 'text-slate-900' : 'text-slate-500'}`} />
                <span>{item.label}</span>
                {/* Blue Dot Indicator on right edge for active item */}
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0071e3] ml-auto shrink-0 animate-pulse"></span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Store Business Operations Collapsible Section */}
        {isAdmin && (
          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={() => setShowStoreOps(!showStoreOps)}
              className="w-full flex items-center justify-between px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700 transition cursor-pointer"
            >
              <span>Nghiệp vụ Cửa hàng</span>
              {showStoreOps ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {showStoreOps && (
              <div className="mt-1 space-y-1 transition-all">
                {storeOpsItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeScreen === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelectScreen(item.id)}
                      className={`w-full flex items-center px-3.5 py-2 rounded-xl text-xs font-medium transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'bg-slate-100/90 text-slate-950 font-semibold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 mr-3 shrink-0 ${isActive ? 'text-slate-900' : 'text-slate-400'}`} />
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0071e3] ml-auto shrink-0"></span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Customer Portal (Tra cứu SĐT khách hàng) */}
        <div className="pt-2 border-t border-slate-100">
          <button
            onClick={() => setShowPublicPortal(!showPublicPortal)}
            className="w-full flex items-center justify-between px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700 transition cursor-pointer"
          >
            <span>Cổng Khách Hàng</span>
            {showPublicPortal ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          {showPublicPortal && (
            <div className="mt-1 space-y-1 pl-2">
              {publicMenuItems.map((p) => {
                const isActive = activeScreen === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectScreen(p.id)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span>{p.label}</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom User Session & Logout */}
      {currentUser && (
        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between p-2 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                {currentUser.username.slice(0, 2).toUpperCase()}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {currentUser.full_name || currentUser.username}
                </p>
                <p className="text-[10px] text-slate-400">Quản trị viên</p>
              </div>
            </div>
            {onLogout && (
              <button
                onClick={onLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                title="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
