import React from 'react';
import { Moon, Sun, Globe } from 'lucide-react';
import { AppLanguage, usePreferences } from '../i18n/preferences';
import { getActiveExchangeRates } from '../i18n/currency';

interface ThemeLangSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const ThemeLangSwitcher: React.FC<ThemeLangSwitcherProps> = ({
  compact = false,
  className = '',
}) => {
  const { theme, toggleTheme, lang, setLang, tr } = usePreferences();
  const isDark = theme === 'dark';
  const rates = getActiveExchangeRates();
  const usdStr = Math.round(rates.usdVnd).toLocaleString('vi-VN');
  const twdStr = Math.round(rates.twdVnd).toLocaleString('vi-VN');

  const languages: Array<{ code: AppLanguage; short: string; label: string }> = [
    { code: 'vi', short: 'VI', label: 'Tiếng Việt (VND ₫)' },
    { code: 'en', short: 'EN', label: `English (1 USD ≈ ${usdStr} ₫)` },
    { code: 'zh-TW', short: '繁體', label: `繁體中文 - 台灣 (1 NT$ ≈ ${twdStr} ₫)` },
  ];

  const themeLabel = isDark
    ? tr('Chuyển sang giao diện sáng', 'Switch to light mode', '切換為淺色模式')
    : tr('Chuyển sang giao diện tối', 'Switch to dark mode', '切換為深色模式');

  return (
    <div
      data-no-i18n
      className={`inline-flex items-center gap-1.5 select-none ${className}`}
    >
      {/* Language Segmented Switcher: VI | EN | 繁體 */}
      <div
        role="group"
        aria-label={tr('Chọn ngôn ngữ', 'Select language', '選擇語言')}
        className="inline-flex items-center rounded-full border border-slate-200/90 bg-white/90 p-0.5 shadow-2xs backdrop-blur-md"
      >
        <Globe aria-hidden="true" className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400 hidden sm:block" />
        {languages.map((item) => {
          const active = lang === item.code;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => setLang(item.code)}
              title={item.label}
              aria-pressed={active}
              className={`px-2 py-1 rounded-full text-[11px] font-bold leading-none transition-all cursor-pointer min-h-[28px] flex items-center justify-center ${
                active
                  ? 'bg-[#143324] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              {item.short}
            </button>
          );
        })}
      </div>

      {/* Light / Dark Mode Toggle Button */}
      <button
        type="button"
        onClick={toggleTheme}
        title={themeLabel}
        aria-label={themeLabel}
        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 shadow-2xs backdrop-blur-md transition-all cursor-pointer min-h-[32px]"
      >
        {isDark ? (
          <Sun aria-hidden="true" className="h-3.5 w-3.5 text-amber-400 shrink-0" />
        ) : (
          <Moon aria-hidden="true" className="h-3.5 w-3.5 text-slate-600 shrink-0" />
        )}
        {!compact && (
          <span className="hidden lg:inline">
            {isDark ? tr('Sáng', 'Light', '淺色') : tr('Tối', 'Dark', '深色')}
          </span>
        )}
      </button>
    </div>
  );
};
