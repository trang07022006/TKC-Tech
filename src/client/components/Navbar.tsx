import React from 'react';
import { Search, WifiOff } from 'lucide-react';
import { ThemeLangSwitcher } from './ThemeLangSwitcher';
import { NotificationBell } from './NotificationBell';
import { usePreferences } from '../i18n/preferences';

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
  activeScreenTitle = 'Tổng quan',
  onNavigate,
}) => {
  const { t, tr } = usePreferences();
  const translatedScreen = t(activeScreenTitle);

  return (
    <header className="tkc-topbar sticky top-0 z-30 px-4 sm:px-6 py-3 bg-[#f7efe4]/72 backdrop-blur-xl border-b border-[#2c1a0e]/[0.07] transition-all">
      <div className="flex items-center justify-between gap-3 w-full">
        {/* Left: Apple-style Search Capsule with ⌘K */}
        <div className="flex items-center space-x-3 flex-1 max-w-md min-w-0">
          <div className="relative w-full group">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors group-hover:text-slate-600" />
            <input
              type="text"
              placeholder={tr(
                `Tìm theo ${activeScreenTitle.toLowerCase()}, SĐT, IMEI...`,
                `Search ${translatedScreen.toLowerCase()}, phone, IMEI...`,
                `搜尋${translatedScreen}、電話、IMEI...`
              )}
              className="w-full pl-10 pr-12 py-2 text-xs bg-slate-100/70 hover:bg-slate-100 focus:bg-white border border-transparent focus:border-slate-300 rounded-full outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 transition-all shadow-xs"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-0.5 pointer-events-none">
              <kbd className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white border border-slate-200/80 rounded-md shadow-2xs">
                ⌘K
              </kbd>
            </div>
          </div>
        </div>

        {/* Right: Language & Theme Switcher, System Status, Notifications & Profile Avatar */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ThemeLangSwitcher />

          {isOffline ? (
            <span className="hidden md:flex items-center bg-amber-500/10 text-amber-700 border border-amber-200/80 px-3 py-1 rounded-full text-xs font-semibold animate-pulse">
              <WifiOff className="w-3.5 h-3.5 mr-1.5" /> {t('Chế độ ngoại tuyến')}
            </span>
          ) : (
            <div className="hidden xl:flex items-center gap-2 px-3 py-1 bg-white border border-slate-200/80 rounded-full shadow-2xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-medium text-slate-700">{t('Hệ thống sẵn sàng')}</span>
            </div>
          )}

          {/* Notification Bell Popover */}
          <NotificationBell onNavigate={onNavigate} />

          {/* User Avatar */}
          <div
            onClick={() => onNavigate && onNavigate('settings')}
            className="flex items-center pl-0.5 cursor-pointer group"
            title={currentUser ? `${currentUser.full_name} (${currentUser.username})` : tr('Quản trị viên', 'Administrator', '管理員')}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200/80 shadow-xs group-hover:ring-2 group-hover:ring-blue-500/30 transition-all flex items-center justify-center bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-semibold text-xs">
              {currentUser?.username === 'admin2' ? 'QT2' : currentUser?.username === 'admin3' ? 'QT3' : 'QT1'}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
