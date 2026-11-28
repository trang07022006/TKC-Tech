import React from 'react';
import { usePreferences } from '../i18n/preferences';
import {
  LayoutGrid,
  ShoppingCart,
  Wrench,
  ShieldCheck,
  Package,
  Users,
  BarChart2,
  HardDrive,
  Settings,
  ExternalLink,
  LogOut,
  Box,
} from 'lucide-react';

interface SidebarProps {
  activeScreen: string;
  onSelectScreen: (screenId: string) => void;
  isAdmin?: boolean;
  currentUser?: { id: number; username: string; full_name: string } | null;
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onSelectScreen,
  currentUser,
  onLogout,
}) => {
  const { t, tr } = usePreferences();
  // Primary Store Navigation — 100% focused on TKC Tech store operations
  const storeNavItems = [
    { id: 'dashboard', label: 'Tổng quan', icon: LayoutGrid },
    { id: 'sales', label: 'Bán hàng', icon: ShoppingCart },
    { id: 'repairs', label: 'Sửa chữa', icon: Wrench },
    { id: 'warranties', label: 'Bảo hành', icon: ShieldCheck },
    { id: 'inventory', label: 'Kho hàng', icon: Package },
    { id: 'partners', label: 'Khách hàng', icon: Users },
    { id: 'finance', label: 'Thu chi & Báo cáo', icon: BarChart2 },
    { id: 'backup-recovery', label: 'Sao lưu & Dữ liệu', icon: HardDrive },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  const publicMenuItems = [
    { id: 'track-warranty', label: 'Tra cứu bảo hành' },
    { id: 'track-repair', label: 'Theo dõi sửa chữa' },
    { id: 'chinh-sach', label: 'Chính sách bán & BH' },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-white/85 backdrop-blur-xl border-r border-slate-200/70 min-h-screen p-5 shrink-0 justify-between select-none transition-all">
      {/* Top Section: Brand & Nav items */}
      <div className="space-y-6">
        {/* Brand Header with 3D Cube Icon */}
        <div
          onClick={() => onSelectScreen('dashboard')}
          className="flex items-center space-x-3 px-2 py-1 cursor-pointer group"
        >
          <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform duration-300">
            <Box className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold text-slate-900 tracking-tight leading-tight">
              TKC tech
            </span>
            <span className="text-[10px] text-slate-400 font-medium">{t('Cửa hàng điện thoại')}</span>
          </div>
        </div>

        {/* Store Business Operations Navigation */}
        <nav className="space-y-1">
          {storeNavItems.map((item) => {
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
                <Icon
                  className={`w-4 h-4 mr-3 shrink-0 ${
                    isActive ? 'text-slate-950 stroke-[2.5]' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{t(item.label)}</span>
                {/* Blue Dot Indicator on right edge for active item */}
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0071e3] ml-auto shrink-0 animate-pulse" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Customer Portal (Tra cứu SĐT khách hàng) */}
        <div className="pt-3 border-t border-slate-100">
          <div className="px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {t('Cổng Khách Hàng')}
          </div>
          <div className="mt-1 space-y-1">
            {publicMenuItems.map((p) => {
              const isActive = activeScreen === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectScreen(p.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{t(p.label)}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom User Session & Logout */}
      {currentUser && (
        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between p-2 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                {currentUser.username === 'admin2'
                  ? 'QT2'
                  : currentUser.username === 'admin3'
                  ? 'QT3'
                  : 'QT1'}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {currentUser.full_name || currentUser.username}
                </p>
                <p className="text-[10px] text-slate-400">{tr('Quản trị viên', 'Admin', '管理員')} ({currentUser.username})</p>
              </div>
            </div>
            {onLogout && (
              <button
                onClick={onLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                title={t('Đăng xuất')}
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
