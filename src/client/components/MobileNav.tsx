import React, { useState } from 'react';
import { LayoutDashboard, ShoppingCart, Wrench, Package, MoreHorizontal, ShieldCheck, Users, BarChart3, Settings, Search, X, FileText } from 'lucide-react';
import { usePreferences } from '../i18n/preferences';
import { ThemeLangSwitcher } from './ThemeLangSwitcher';

interface MobileNavProps {
  activeScreen: string;
  onSelectScreen: (screenId: string) => void;
  isAdmin: boolean;
}

export const MobileNav: React.FC<MobileNavProps> = ({ activeScreen, onSelectScreen, isAdmin }) => {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const { t } = usePreferences();

  if (!isAdmin) {
    return (
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-2 py-1.5 flex justify-around shadow-lg z-50">
        <button
          onClick={() => onSelectScreen('track-warranty')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-xs font-medium min-h-[48px] cursor-pointer ${
            activeScreen === 'track-warranty' ? 'text-blue-600 font-bold' : 'text-slate-600'
          }`}
        >
          <ShieldCheck className="w-5 h-5 mb-1" />
          Tra bảo hành
        </button>
        <button
          onClick={() => onSelectScreen('track-repair')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-xs font-medium min-h-[48px] cursor-pointer ${
            activeScreen === 'track-repair' ? 'text-blue-600 font-bold' : 'text-slate-600'
          }`}
        >
          <Wrench className="w-5 h-5 mb-1" />
          Tiến độ sửa
        </button>
        <button
          onClick={() => onSelectScreen('chinh-sach')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-xs font-medium min-h-[48px] cursor-pointer ${
            activeScreen === 'chinh-sach' ? 'text-blue-600 font-bold' : 'text-slate-600'
          }`}
        >
          <FileText className="w-5 h-5 mb-1" />
          Chính sách
        </button>
        <button
          onClick={() => onSelectScreen('login')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-xs font-medium min-h-[48px] cursor-pointer ${
            activeScreen === 'login' ? 'text-blue-600 font-bold' : 'text-slate-600'
          }`}
        >
          <Settings className="w-5 h-5 mb-1" />
          Đăng nhập
        </button>
      </nav>
    );
  }

  const primaryItems = [
    { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'sales', label: 'Bán hàng', icon: ShoppingCart },
    { id: 'repairs', label: 'Sửa chữa', icon: Wrench },
    { id: 'inventory', label: 'Kho hàng', icon: Package },
  ];

  const secondaryItems = [
    { id: 'warranties', label: 'Bảo hành & Lượt xử lý', icon: ShieldCheck },
    { id: 'partners', label: 'Khách hàng & Đối tác', icon: Users },
    { id: 'finance', label: 'Thu chi & Báo cáo', icon: BarChart3 },
    { id: 'backup-recovery', label: 'Sao lưu & Dữ liệu', icon: ShieldCheck },
    { id: 'settings', label: 'Cài đặt & Nhật ký', icon: Settings },
    { id: 'track-warranty', label: 'Cổng tra bảo hành (Khách)', icon: Search },
    { id: 'track-repair', label: 'Cổng theo dõi sửa (Khách)', icon: Search },
    { id: 'chinh-sach', label: 'Chính sách bán & BH (Khách)', icon: FileText },
  ];

  return (
    <>
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-2 py-1.5 flex justify-around items-center shadow-lg z-40">
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectScreen(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-xs font-medium min-w-[60px] min-h-[48px] cursor-pointer ${
                isActive ? 'text-blue-600 font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5 mb-1" />
              <span>{t(item.label)}</span>
            </button>
          );
        })}

        {/* More Button */}
        <button
          onClick={() => setShowMoreMenu(true)}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-xs font-medium min-w-[60px] min-h-[48px] cursor-pointer ${
            secondaryItems.some((s) => s.id === activeScreen) ? 'text-blue-600 font-bold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MoreHorizontal className="w-5 h-5 mb-1" />
          <span>{t('Thêm')}</span>
        </button>
      </nav>

      {/* More Menu Modal */}
      {showMoreMenu && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex flex-col justify-end">
          <div className="bg-white rounded-t-2xl p-5 shadow-2xl max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 text-base">{t('Tất cả chức năng')}</h3>
              <div className="flex items-center gap-2">
                <ThemeLangSwitcher compact />
                <button
                  onClick={() => setShowMoreMenu(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 py-4">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeScreen === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelectScreen(item.id);
                      setShowMoreMenu(false);
                    }}
                    className={`flex items-center p-3 rounded-xl border text-left text-sm transition cursor-pointer ${
                      isActive
                        ? 'border-blue-500 bg-blue-50 text-blue-700 font-semibold'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-5 h-5 mr-2.5 text-blue-600 shrink-0" />
                    <span className="leading-tight">{t(item.label)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
