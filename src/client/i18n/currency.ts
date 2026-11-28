import type { AppLanguage } from './preferences';

export type CurrencyCode = 'VND' | 'USD' | 'TWD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  /** VND per 1 unit of display currency */
  vndPerUnit: number;
}

export interface ActiveExchangeRates {
  usdVnd: number;
  twdVnd: number;
  vnDate: string;
  updatedAt: string;
  source: string;
}

const FX_STORAGE_KEY = 'tkc_fx_rates_v1';
export const RATES_UPDATED_EVENT = 'tkc-rates-updated';

const DEFAULT_RATES: ActiveExchangeRates = {
  usdVnd: 25000,
  twdVnd: 800,
  vnDate: '',
  updatedAt: '',
  source: 'DEFAULT',
};

function readInitialRates(): ActiveExchangeRates {
  if (typeof window === 'undefined') return { ...DEFAULT_RATES };
  try {
    const raw = window.localStorage.getItem(FX_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RATES };
    const parsed = JSON.parse(raw);
    const usd = Number(parsed?.usdVnd);
    const twd = Number(parsed?.twdVnd);
    if (usd >= 10000 && usd <= 100000 && twd >= 100 && twd <= 5000) {
      return {
        usdVnd: usd,
        twdVnd: twd,
        vnDate: String(parsed?.vnDate || ''),
        updatedAt: String(parsed?.updatedAt || ''),
        source: String(parsed?.source || 'DEFAULT'),
      };
    }
  } catch {
    // Ignore malformed cache
  }
  return { ...DEFAULT_RATES };
}

let activeRates: ActiveExchangeRates = readInitialRates();

export function getActiveExchangeRates(): ActiveExchangeRates {
  return { ...activeRates };
}

export function setActiveExchangeRates(next: Partial<ActiveExchangeRates>, emitEvent = false): ActiveExchangeRates {
  const usd = Number(next.usdVnd ?? activeRates.usdVnd);
  const twd = Number(next.twdVnd ?? activeRates.twdVnd);
  activeRates = {
    usdVnd: usd >= 10000 && usd <= 100000 ? usd : activeRates.usdVnd,
    twdVnd: twd >= 100 && twd <= 5000 ? twd : activeRates.twdVnd,
    vnDate: next.vnDate ?? activeRates.vnDate,
    updatedAt: next.updatedAt ?? activeRates.updatedAt,
    source: next.source ?? activeRates.source,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(activeRates));
    } catch {
      // Ignore storage quota errors
    }
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent(RATES_UPDATED_EVENT, { detail: activeRates }));
    }
  }
  return { ...activeRates };
}

export function getCurrencyConfig(lang: AppLanguage): CurrencyConfig {
  if (lang === 'en') {
    return { code: 'USD', symbol: '$', vndPerUnit: activeRates.usdVnd };
  }
  if (lang === 'zh-TW') {
    return { code: 'TWD', symbol: 'NT$', vndPerUnit: activeRates.twdVnd };
  }
  return { code: 'VND', symbol: '₫', vndPerUnit: 1 };
}

export const CURRENCY_BY_LANG: Record<AppLanguage, CurrencyConfig> = {
  vi: { code: 'VND', symbol: '₫', vndPerUnit: 1 },
  en: { code: 'USD', symbol: '$', vndPerUnit: DEFAULT_RATES.usdVnd },
  'zh-TW': { code: 'TWD', symbol: 'NT$', vndPerUnit: DEFAULT_RATES.twdVnd },
};

const viFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const intGroupFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

const decGroupFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrencyFromVnd(
  vndAmount: number,
  lang: AppLanguage,
  ratesOverride?: { usdVnd: number; twdVnd: number }
): string {
  const safeVnd = Number.isFinite(vndAmount) ? vndAmount : 0;

  if (lang === 'vi') {
    return viFormatter.format(Math.round(safeVnd));
  }

  const sign = safeVnd < 0 ? '-' : '';
  const absVnd = Math.abs(safeVnd);
  const usdRate = ratesOverride?.usdVnd ?? activeRates.usdVnd;
  const twdRate = ratesOverride?.twdVnd ?? activeRates.twdVnd;

  if (lang === 'en') {
    if (absVnd === 0) return '$0';
    const usd = absVnd / usdRate;
    const rounded = Math.round(usd * 100) / 100;
    if (rounded === 0) return `${sign}$0.01`;
    const numStr = Number.isInteger(rounded)
      ? intGroupFormatter.format(rounded)
      : decGroupFormatter.format(rounded);
    return `${sign}$${numStr}`;
  }

  // lang === 'zh-TW' -> New Taiwan Dollar (NT$)
  if (absVnd === 0) return 'NT$0';
  const twd = absVnd / twdRate;
  if (twd < 1) {
    const dec = Math.max(0.01, Math.round(twd * 100) / 100);
    return `${sign}NT$${decGroupFormatter.format(dec)}`;
  }
  return `${sign}NT$${intGroupFormatter.format(Math.round(twd))}`;
}

// Matches formatted VND amounts such as "0 ₫", "20.000.000 ₫", "+500.000 ₫", "-200.000 ₫", "0 đ", "100.000 VNĐ"
const VND_TEXT_RE = /([+-])?(\d{1,3}(?:[.,]\d{3})+|\d+)[\s\u00a0]*(?:₫|VNĐ|VND|đ(?![\p{L}\p{N}_]))/giu;
const QUICK_CURRENCY_CHECK_RE = /[₫đĐVv]/;

export function replaceVndStrings(text: string, lang: AppLanguage): string {
  if (lang === 'vi' || !text || !QUICK_CURRENCY_CHECK_RE.test(text)) {
    return text;
  }

  return text.replace(VND_TEXT_RE, (_full, signPrefix: string | undefined, rawDigits: string) => {
    const cleanDigits = rawDigits.replace(/[.,]/g, '');
    const numeric = Number(cleanDigits);
    if (!Number.isFinite(numeric)) return _full;

    if (signPrefix === '-') {
      return formatCurrencyFromVnd(-numeric, lang);
    }
    const formatted = formatCurrencyFromVnd(numeric, lang);
    return signPrefix === '+' ? `+${formatted}` : formatted;
  });
}
