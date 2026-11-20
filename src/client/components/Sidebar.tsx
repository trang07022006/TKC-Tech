import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Wrench,
  Package,
  ShieldCheck,
  Users,
  BarChart2,
  Settings,
  ExternalLink,
  LogOut,
  Search,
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
  const [showPublicSubmenu, setShowPublicSubmenu] = useState(false);

  const adminMenuItems = [
    { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'inventory', label: 'Kho hàng', icon: Package },
    { id: 'sales', label: 'Bán hàng', icon: ShoppingCart },
    { id: 'repairs', label: 'Sửa chữa', icon: Wrench },
    { id: 'warranties', label: 'Bảo hành', icon: ShieldCheck },
    { id: 'partners', label: 'Khách hàng', icon: Users },
    { id: 'finance', label: 'Thu chi & Báo cáo', icon: BarChart2 },
  ];

  const publicMenuItems = [
    { id: 'track-warranty', label: 'Tra cứu bảo hành', icon: Search },
    { id: 'track-repair', label: 'Theo dõi sửa chữa', icon: Search },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-[#0c131d] border-r border-slate-800/80 text-slate-300 min-h-screen p-4 shrink-0 justify-between select-none">
      {/* Top Part: Logo & Main Navigation */}
      <div className="space-y-4">
        {/* Brand Header */}
        <div className="flex items-center space-x-3 px-1 py-1">
          <div className="w-10 h-10 rounded-xl bg-[#065f46] text-white flex items-center justify-center font-black text-sm tracking-tight shadow-md shrink-0">
            TKC
          </div>
          <div className="overflow-hidden">
            <h1 className="text-sm font-black text-white tracking-tight leading-tight">TKC Tech</h1>
            <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
              Điện thoại • Sửa chữa • Bảo hành
            </p>
          </div>
        </div>

        {/* Store Management Section */}
        {isAdmin && (
          <div className="pt-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3 pb-2">
              QUẢN LÝ CỬA HÀNG
            </p>
            <nav className="space-y-1">
              {adminMenuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeScreen === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectScreen(item.id)}
                    className={`w-full flex items-center px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? 'bg-[#065f46] text-white shadow-xs'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 mr-3 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* Divider */}
        <div className="border-t border-slate-800/80 my-2" />

        {/* Customer Portal Link & Submenu */}
        <div>
          <button
            onClick={() => setShowPublicSubmenu(!showPublicSubmenu)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              activeScreen === 'track-warranty' || activeScreen === 'track-repair'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <div className="flex items-center">
              <ShieldCheck className="w-4 h-4 mr-3 text-slate-400" />
              <span>Cổng khách hàng</span>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {/* Submenu for public track routes */}
          {showPublicSubmenu && (
            <div className="pl-6 pt-1 space-y-1">
              {publicMenuItems.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onSelectScreen(p.id)}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    activeScreen === p.id
                      ? 'bg-emerald-950 text-emerald-300 font-bold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  • {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Part: Settings & User Profile */}
      <div className="space-y-3 pt-4 border-t border-slate-800/80">
        {/* Settings button */}
        <button
          onClick={() => onSelectScreen('settings')}
          className={`w-full flex items-center px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeScreen === 'settings'
              ? 'bg-[#065f46] text-white shadow-xs'
              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4 mr-3 shrink-0" />
          <span>Cài đặt</span>
        </button>

        {/* User Card */}
        {isAdmin && (
          <div className="bg-[#121c2a] rounded-xl p-2.5 flex items-center justify-between border border-slate-800">
            <div className="flex items-center space-x-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-emerald-900/60 text-emerald-300 font-bold text-xs flex items-center justify-center border border-emerald-700/60 shrink-0">
                QT
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-white truncate">
                  {currentUser?.full_name || 'Quản trị viên 1'}
                </p>
                <p className="text-[10px] text-slate-400 truncate">Quản trị viên</p>
              </div>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                title="Đăng xuất"
                className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer ml-1"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
