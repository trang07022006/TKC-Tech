import React from 'react';
import { usePreferences } from '../i18n/preferences';

interface TravertineHeroHeaderProps {
  /** Optional top-right utility controls (e.g. ThemeLangSwitcher, nav links) */
  topRight?: React.ReactNode;
  /** Main page title displayed below the brand lockup on the open travertine right area */
  title: React.ReactNode;
  /** Optional concise subtitle below the title */
  subtitle?: React.ReactNode;
  /** Interactive controls (e.g. lookup switcher pills, CTA buttons, quick actions) */
  actions?: React.ReactNode;
  /** Compact variant for admin dashboard top band */
  compact?: boolean;
}

/**
 * Editorial asymmetric hero over the full-bleed travertine iPhone background (`public/images/tkc-page-bg.jpg`).
 * - Desktop: leaves the left column open so the Natural Titanium iPhone & camera module shine unobstructed,
 *   while placing `TKC Tech`, `iPhone • Sửa chữa • Bảo hành`, page title, and actions in the sunlit stone area on the right.
 * - Mobile (390px): positions `TKC Tech` cleanly on the upper-right beside the left camera framing, then places
 *   title and primary actions immediately below with zero overlap so customers can read and search right away.
 */
export const TravertineHeroHeader: React.FC<TravertineHeroHeaderProps> = ({
  topRight,
  title,
  subtitle,
  actions,
  compact = false,
}) => {
  const { tr } = usePreferences();

  return (
    <div className="w-full relative z-10">
      {topRight && (
        <div className="flex items-center justify-end gap-2 pt-3 sm:pt-4 mb-2 sm:mb-4">
          {topRight}
        </div>
      )}

      <div
        className={`grid grid-cols-1 md:grid-cols-12 items-center ${
          compact ? 'gap-3 md:gap-6 py-2 md:py-5' : 'gap-4 md:gap-8 pt-2 pb-6 md:pt-8 md:pb-10'
        }`}
      >
        {/* Desktop left breathing zone keeping the background iPhone cameras clearly visible */}
        <div className="hidden md:block md:col-span-5" aria-hidden="true" />

        {/* Right travertine editorial column */}
        <div className="md:col-span-7 flex flex-col">
          {/* Brand Lockup — on mobile offset cleanly right of the left iPhone camera */}
          <div className="pl-[42%] sm:pl-[38%] md:pl-0 min-h-[88px] sm:min-h-[104px] md:min-h-0 flex flex-col justify-center">
            <div
              className={`tkc-brand-title font-bold leading-[1.02] ${
                compact
                  ? 'text-[30px] sm:text-[38px] lg:text-[46px]'
                  : 'text-[32px] sm:text-[44px] lg:text-[58px]'
              }`}
            >
              TKC Tech
            </div>
            <p
              className={`tkc-brand-tagline font-medium tracking-[0.02em] mt-1.5 ${
                compact ? 'text-xs sm:text-sm lg:text-base' : 'text-[12px] sm:text-[15px] lg:text-[18px]'
              }`}
            >
              {tr('iPhone • Sửa chữa • Bảo hành', 'iPhone • Repair • Warranty', 'iPhone • 維修 • 保固')}
            </p>
          </div>

          {/* Page Title, Subtitle & Actions (full width on mobile so controls stay super easy to read & tap) */}
          <div className={`${compact ? 'mt-4 md:mt-4' : 'mt-5 md:mt-6'} space-y-2.5`}>
            <h1
              className={`tkc-hero-heading font-bold tracking-tight leading-tight ${
                compact ? 'text-lg sm:text-xl lg:text-2xl' : 'text-xl sm:text-2xl lg:text-[28px]'
              }`}
            >
              {title}
            </h1>
            {subtitle && (
              <p className="tkc-hero-subtext text-xs sm:text-sm leading-relaxed max-w-xl font-medium">
                {subtitle}
              </p>
            )}
            {actions && <div className="pt-1.5">{actions}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
