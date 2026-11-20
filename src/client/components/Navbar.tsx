import React from 'react';
import { Home, Search, Bell, WifiOff } from 'lucide-react';

interface NavbarProps {
  currentUser: { id: number; username: string; full_name: string } | null;
  onLogout: () => void;
  isOffline: boolean;
  activeScreenTitle?: string;
  onNavigate?: (screenId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  isOffline,
  activeScreenTitle = 'Bảo hành',
  onNavigate,
}) => {
  return (
    <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30 px-4 md:px-6 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-4">
        {/* Left: Breadcrumbs */}
        <div className="flex items-center space-x-2 text-xs">
          <button
            onClick={() => onNavigate && onNavigate('dashboard')}
            className="text-slate-400 hover:text-slate-700 transition cursor-pointer flex items-center"
            title="Về trang tổng quan"
          >
            <Home className="w-4 h-4" />
          </button>
          <span className="text-slate-500 font-medium">Quản lý</span>
          <span className="text-slate-300">/</span>
          <span className="text-slate-900 font-bold">{activeScreenTitle}</span>
        </div>

        {/* Right: Search, Notifications, Avatar */}
        <div className="flex items-center space-x-3">
          {isOffline && (
            <span className="flex items-center bg-amber-500/10 text-amber-600 border border-amber-200 px-2.5 py-1 rounded-full text-xs font-semibold animate-pulse">
              <WifiOff className="w-3.5 h-3.5 mr-1" /> Ngoại tuyến
            </span>
          )}

          {/* Quick Search Bar */}
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Tìm kiếm nhanh..."
              className="w-56 md:w-64 pl-8 pr-3 py-1.5 text-xs bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 transition"
            />
          </div>

          {/* Notification Bell */}
          <button
            className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            title="Thông báo"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white"></span>
          </button>

          {/* User Avatar Circle */}
          <div
            className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center border border-emerald-300 shadow-xs cursor-pointer"
            title={currentUser ? `${currentUser.full_name} (${currentUser.username})` : 'Quản trị viên'}
          >
            {currentUser?.username === 'admin2' ? 'Q2' : currentUser?.username === 'admin3' ? 'Q3' : 'QT'}
          </div>
        </div>
      </div>
    </header>
  );
};
