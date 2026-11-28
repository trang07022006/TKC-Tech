import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DICT_EN_CORE } from './dict_en';
import { DICT_EN_EXT } from './dict_en_ext';
import { DICT_ZH_TW_CORE } from './dict_zh_tw';
import { DICT_ZH_TW_EXT } from './dict_zh_tw_ext';
import { PATTERN_RULES } from './patterns';
import {
  CURRENCY_BY_LANG,
  CurrencyConfig,
  RATES_UPDATED_EVENT,
  formatCurrencyFromVnd,
  getCurrencyConfig,
  replaceVndStrings,
  setActiveExchangeRates,
} from './currency';
import { msUntilNextVietnamMidnight } from '../../domain/dates';

export type ThemeMode = 'light' | 'dark';
export type AppLanguage = 'vi' | 'en' | 'zh-TW';

export interface PreferencesContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  currency: CurrencyConfig;
  formatMoney: (vndAmount: number) => string;
  tr: (vi: string, en: string, zhTw: string) => string;
  t: (viKey: string) => string;
}

const THEME_KEY = 'tkc_theme';
const LANG_KEY = 'tkc_lang';

const DICT_EN: Record<string, string> = { ...DICT_EN_CORE, ...DICT_EN_EXT };
const DICT_ZH_TW: Record<string, string> = { ...DICT_ZH_TW_CORE, ...DICT_ZH_TW_EXT };

// Case-insensitive lookup tables built once at startup
const LOWER_EN = new Map<string, string>();
for (const [k, v] of Object.entries(DICT_EN)) LOWER_EN.set(k.toLowerCase(), v);

const LOWER_ZH_TW = new Map<string, string>();
for (const [k, v] of Object.entries(DICT_ZH_TW)) LOWER_ZH_TW.set(k.toLowerCase(), v);

const HAS_TRANSLATABLE_RE = /[\p{L}₫]/u;
const MAX_TRANSLATION_CACHE = 2000;
const translationCache = new Map<string, string>();

function clearTranslationCache() {
  translationCache.clear();
}

function lookupCore(core: string, lang: 'en' | 'zh-TW'): string | null {
  const exactDict = lang === 'en' ? DICT_EN : DICT_ZH_TW;
  if (exactDict[core]) return exactDict[core];

  const lowerMap = lang === 'en' ? LOWER_EN : LOWER_ZH_TW;
  const ci = lowerMap.get(core.toLowerCase());
  if (ci) {
    // Preserve ALL-CAPS styling in English table headers / badges (e.g. TRẠNG THÁI -> STATUS)
    if (lang === 'en' && core.length >= 2 && core === core.toUpperCase() && core !== core.toLowerCase()) {
      return ci.toUpperCase();
    }
    return ci;
  }

  for (const rule of PATTERN_RULES) {
    if (rule.regex.test(core)) {
      const replacement = lang === 'en' ? rule.en : rule.zhTw;
      return typeof replacement === 'function'
        ? core.replace(rule.regex, replacement as (...args: any[]) => string)
        : core.replace(rule.regex, replacement);
    }
  }
  return null;
}

function translateUnit(unit: string, lang: 'en' | 'zh-TW'): string {
  if (!unit) return unit;

  // 1. Direct / case-insensitive / pattern match
  const direct = lookupCore(unit, lang);
  if (direct) return replaceVndStrings(direct, lang);

  // 2. Greedy parenthetical suffix e.g. "Pin iPhone 11 Dung lượng cao (New) (NEW)" or "Quỹ tiền mặt tại quầy (25.000.000 ₫)"
  const parenMatch = unit.match(/^(.+)\s*\(([^()]+)\)$/);
  if (parenMatch) {
    const [, leftRaw, rightRaw] = parenMatch;
    const leftTrim = leftRaw.trim();
    const rightTrim = rightRaw.trim();
    const leftMapped = translateUnit(leftTrim, lang);
    const rightMapped = lookupCore(rightTrim, lang) ?? replaceVndStrings(rightTrim, lang);
    if (leftMapped !== leftTrim || rightMapped !== rightTrim) {
      return `${leftMapped} (${rightMapped})`;
    }
  }

  // 3. Strip common UI prefixes/suffixes ("+ ", "• ", "* ", ": ", "(", etc.) and retry
  const affixes = unit.match(/^([+•*\-–—→✓✗\s()[\]]*)(.+?)([:：.…!?)(\]\s]*)$/);
  if (affixes) {
    const [, pre, inner, suf] = affixes;
    if (inner && inner !== unit) {
      const innerMapped = lookupCore(inner.trim(), lang);
      if (innerMapped) {
        const normSuf = lang === 'zh-TW' ? suf.replace(/:/g, '：') : suf;
        return `${pre}${replaceVndStrings(innerMapped, lang)}${normSuf}`;
      }
    }
  }

  return replaceVndStrings(unit, lang);
}

export function translateString(viKey: string, lang: AppLanguage): string {
  if (lang === 'vi' || !viKey) return viKey;
  if (!HAS_TRANSLATABLE_RE.test(viKey)) return viKey;

  const cacheKey = `${lang}:${viKey}`;
  const cached = translationCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const storeResult = (result: string) => {
    if (translationCache.size >= MAX_TRANSLATION_CACHE) {
      const oldestKey = translationCache.keys().next().value;
      if (oldestKey !== undefined) translationCache.delete(oldestKey);
    }
    translationCache.set(cacheKey, result);
    return result;
  };

  const rawTrimmed = viKey.trim();
  if (!rawTrimmed) return viKey;

  const leadWs = viKey.slice(0, viKey.indexOf(rawTrimmed));
  const tailWs = viKey.slice(viKey.indexOf(rawTrimmed) + rawTrimmed.length);
  const trimmed = rawTrimmed.replace(/\s+/g, ' ');

  // 1. Direct full-string match first
  const fullDirect = lookupCore(trimmed, lang);
  if (fullDirect) return storeResult(`${leadWs}${replaceVndStrings(fullDirect, lang)}${tailWs}`);

  // 2. Compound bullet phrases separated by " • "
  if (trimmed.includes(' • ')) {
    const parts = trimmed.split(' • ');
    let changed = false;
    const mappedParts = parts.map((p) => {
      const m = translateUnit(p.trim(), lang);
      if (m !== p.trim()) changed = true;
      return m;
    });
    if (changed) return storeResult(`${leadWs}${mappedParts.join(' • ')}${tailWs}`);
  }

  // 3. Compound option / title segments separated by " - " (e.g. "<select><option>" rows)
  if (trimmed.includes(' - ')) {
    const parts = trimmed.split(' - ');
    let changed = false;
    const mappedParts = parts.map((p) => {
      const m = translateUnit(p.trim(), lang);
      if (m !== p.trim()) changed = true;
      return m;
    });
    if (changed) return storeResult(`${leadWs}${mappedParts.join(' - ')}${tailWs}`);
  }

  // 4. Single phrase with parentheticals / affixes
  const single = translateUnit(trimmed, lang);
  if (single !== trimmed) return storeResult(`${leadWs}${single}${tailWs}`);

  // 5. Standalone or inline VND amounts preserving original whitespace
  const currencyConverted = replaceVndStrings(viKey, lang);
  if (currencyConverted !== viKey) return storeResult(currencyConverted);

  return storeResult(viKey);
}

const defaultValue: PreferencesContextValue = {
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  lang: 'vi',
  setLang: () => {},
  currency: CURRENCY_BY_LANG.vi,
  formatMoney: (vndAmount) => formatCurrencyFromVnd(vndAmount, 'vi'),
  tr: (vi) => vi,
  t: (viKey) => viKey,
};

const PreferencesContext = createContext<PreferencesContextValue>(defaultValue);

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function readInitialLang(): AppLanguage {
  if (typeof window === 'undefined') return 'vi';
  const saved = window.localStorage.getItem(LANG_KEY);
  if (saved === 'vi' || saved === 'en' || saved === 'zh-TW') return saved;
  return 'vi';
}

// Lossless original-text memory so switching VI <-> EN <-> zh-TW never loses source strings
const originalTextMap = new WeakMap<Text, string>();
const lastWrittenTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Record<string, string>>();
const SKIP_TEXT_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA']);
const SKIP_ATTR_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE']);

function shouldSkipTextParent(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TEXT_TAGS.has(el.tagName)) return true;
  if (el.closest('[data-no-i18n], .print-only')) return true;
  return false;
}

function shouldSkipAttrElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_ATTR_TAGS.has(el.tagName)) return true;
  if (el.closest('[data-no-i18n], .print-only')) return true;
  return false;
}

let isApplyingDom = false;

function applyDomTranslations(root: ParentNode, lang: AppLanguage) {
  if (typeof document === 'undefined' || isApplyingDom) return;
  isApplyingDom = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    while (node) {
      const parent = node.parentElement;
      if (!shouldSkipTextParent(parent)) {
        const current = node.nodeValue ?? '';
        if (!originalTextMap.has(node)) {
          originalTextMap.set(node, current);
        } else {
          const lastWritten = lastWrittenTextMap.get(node);
          // If React updated this text node to new content since our last write, refresh baseline
          if (lastWritten !== undefined && current !== lastWritten) {
            originalTextMap.set(node, current);
          }
        }
        const base = originalTextMap.get(node) ?? current;
        const next = lang === 'vi' ? base : translateString(base, lang);
        if (node.nodeValue !== next) {
          node.nodeValue = next;
        }
        lastWrittenTextMap.set(node, next);
      }
      node = walker.nextNode() as Text | null;
    }

    if ('querySelectorAll' in root) {
      const elements = root.querySelectorAll('[placeholder], [title], [aria-label]');
      elements.forEach((el) => {
        if (shouldSkipAttrElement(el)) return;
        let saved = originalAttrMap.get(el);
        if (!saved) {
          saved = {};
          originalAttrMap.set(el, saved);
        }
        for (const attr of ['placeholder', 'title', 'aria-label'] as const) {
          const val = el.getAttribute(attr);
          if (!val) continue;
          if (!(attr in saved)) {
            saved[attr] = val;
          } else {
            const orig = saved[attr];
            if (val !== orig && val !== translateString(orig, 'en') && val !== translateString(orig, 'zh-TW')) {
              saved[attr] = val;
            }
          }
          const orig = saved[attr];
          const next = lang === 'vi' ? orig : translateString(orig, lang);
          if (val !== next) {
            el.setAttribute(attr, next);
          }
        }
      });
    }
  } finally {
    isApplyingDom = false;
  }
}

export const PreferencesProvider: React.FC<{
  children: React.ReactNode;
  initialTheme?: ThemeMode;
  initialLang?: AppLanguage;
}> = ({ children, initialTheme, initialLang }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => initialTheme ?? readInitialTheme());
  const [lang, setLangState] = useState<AppLanguage>(() => initialLang ?? readInitialLang());
  const [ratesVersion, setRatesVersion] = useState(0);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_KEY, next);
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  const setLang = (next: AppLanguage) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LANG_KEY, next);
    }
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    html.classList.toggle('dark', theme === 'dark');
    html.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    html.setAttribute('lang', lang === 'zh-TW' ? 'zh-Hant-TW' : lang);
    clearTranslationCache();

    const root = document.getElementById('root') || document.body;
    // Zero MutationObserver overhead when running in native Vietnamese!
    if (lang === 'vi') {
      applyDomTranslations(root, 'vi');
      return;
    }

    let rafId: number | null = null;
    const run = () => {
      rafId = null;
      applyDomTranslations(root, lang);
    };
    run();

    const observer = new MutationObserver(() => {
      if (isApplyingDom) return;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(run);
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [lang, ratesVersion]);

  // Fetch daily exchange rates from backend & auto-refresh right after 00:00 Vietnam midnight
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
    if (!window.location || !/^https?:$/i.test(window.location.protocol)) return;

    let cancelled = false;
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;

    const pullDailyRates = async () => {
      try {
        const res = await window.fetch('/api/v1/public/exchange-rates');
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data?.rates && !cancelled) {
          setActiveExchangeRates(data.rates, false);
          setRatesVersion((v) => v + 1);
        }
      } catch {
        // Keep cached/default rates when offline
      }
    };

    const scheduleMidnightRefresh = () => {
      const delay = msUntilNextVietnamMidnight(new Date(), 10);
      midnightTimer = setTimeout(async () => {
        await pullDailyRates();
        if (!cancelled) scheduleMidnightRefresh();
      }, delay);
    };

    const onRatesEvent = () => {
      if (!cancelled) setRatesVersion((v) => v + 1);
    };

    void pullDailyRates();
    scheduleMidnightRefresh();
    window.addEventListener(RATES_UPDATED_EVENT, onRatesEvent);

    return () => {
      cancelled = true;
      if (midnightTimer) clearTimeout(midnightTimer);
      window.removeEventListener(RATES_UPDATED_EVENT, onRatesEvent);
    };
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      lang,
      setLang,
      currency: getCurrencyConfig(lang),
      formatMoney: (vndAmount) => formatCurrencyFromVnd(vndAmount, lang),
      tr: (vi, en, zhTw) => (lang === 'en' ? en : lang === 'zh-TW' ? zhTw : vi),
      t: (viKey) => translateString(viKey, lang),
    }),
    [theme, lang, ratesVersion]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
