import { type AppDatabase, sqlStmt } from '../db/app_database';
import { readEnvString, type RuntimeEnv } from '../runtime_env';
import { getVietnamNowISO, getVietnamTodayStr, msUntilNextVietnamMidnight } from '../../domain/dates';
import {
  validateGoogleSheetsCsvUrl,
  fetchGoogleSheetCsvSafely,
} from '../utils/safe_google_sheets_fetch';
import {
  encryptField,
  decryptFieldWithFallback,
  isEncryptedField,
  resolveAppEncryptionKey,
} from '../security/field_crypto';

const API_KEY_FIELD_AAD = 'store_settings:google_sheets_api_key:1';

export { validateGoogleSheetsCsvUrl };

export type ExchangeRateSource =
  | 'GOOGLE_SHEETS_API'
  | 'GOOGLE_SHEETS_CSV'
  | 'OPEN_ER_FALLBACK'
  | 'DEFAULT';

export interface PublicExchangeRates {
  usdVnd: number;
  twdVnd: number;
  vnDate: string;
  updatedAt: string;
  source: ExchangeRateSource;
}

export interface AdminExchangeRateSettings extends PublicExchangeRates {
  hasApiKey: boolean;
  maskedApiKey: string;
  spreadsheetId: string;
  sheetRange: string;
  csvUrl: string;
  usingEnvKey: boolean;
}

export interface UpdateExchangeRateConfigInput {
  apiKey?: string;
  clearApiKey?: boolean;
  spreadsheetId?: string;
  sheetRange?: string;
  csvUrl?: string;
}

const DEFAULT_USD_VND = 25000;
const DEFAULT_TWD_VND = 800;

const EXTRA_COLUMNS: Array<[string, string]> = [
  ['fx_usd_vnd', 'REAL NOT NULL DEFAULT 25000'],
  ['fx_twd_vnd', 'REAL NOT NULL DEFAULT 800'],
  ['fx_vn_date', "TEXT NOT NULL DEFAULT ''"],
  ['fx_updated_at', "TEXT NOT NULL DEFAULT ''"],
  ['fx_source', "TEXT NOT NULL DEFAULT 'DEFAULT'"],
  ['google_sheets_api_key', "TEXT NOT NULL DEFAULT ''"],
  ['google_sheets_id', "TEXT NOT NULL DEFAULT ''"],
  ['google_sheets_range', "TEXT NOT NULL DEFAULT 'A1:B2'"],
  ['google_sheets_csv_url', "TEXT NOT NULL DEFAULT ''"],
];

export function extractSpreadsheetId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const extracted = match ? match[1] : trimmed;
  if (!/^[a-zA-Z0-9-_]{5,128}$/.test(extracted)) {
    throw new Error('INVALID_SPREADSHEET_ID: Mã Google Sheet ID không hợp lệ.');
  }
  return extracted;
}

function parseFlexibleNumber(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!s || s.startsWith('#')) return null;
  const cleaned = s.replace(/[^\d.,-]/g, '');
  if (!cleaned) return null;

  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized =
      cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    normalized =
      parts.length === 2 && parts[1].length !== 3 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function isValidUsdVnd(n: number | null): n is number {
  return n !== null && n >= 10000 && n <= 100000;
}

function isValidTwdVnd(n: number | null): n is number {
  return n !== null && n >= 100 && n <= 5000;
}

export function parseSheetCellsToRates(rows: unknown[][]): { usdVnd: number; twdVnd: number } {
  let usdVnd: number | null = null;
  let twdVnd: number | null = null;
  const unlabeledNumbers: number[] = [];

  for (const row of rows) {
    if (!Array.isArray(row) || row.length === 0) continue;
    const rowText = row.map((c) => String(c ?? '').toUpperCase()).join(' ');
    const rowNums = row.map(parseFlexibleNumber).filter((n): n is number => n !== null && n > 0);
    if (rowNums.length === 0) continue;

    if (/\bUSD\b|USDVND/.test(rowText) && !/\bTWD\b|TWDVND/.test(rowText)) {
      const candidate = rowNums.find(isValidUsdVnd);
      if (candidate) usdVnd = candidate;
    } else if (/\bTWD\b|\bNTD\b|NT\$|TWDVND/.test(rowText)) {
      const candidate = rowNums.find(isValidTwdVnd);
      if (candidate) twdVnd = candidate;
    } else {
      unlabeledNumbers.push(...rowNums);
    }
  }

  if (usdVnd === null) usdVnd = unlabeledNumbers.find(isValidUsdVnd) ?? null;
  if (twdVnd === null) twdVnd = unlabeledNumbers.find(isValidTwdVnd) ?? null;

  if (!isValidUsdVnd(usdVnd) || !isValidTwdVnd(twdVnd)) {
    throw new Error(
      'INVALID_SHEET_RATES: Không đọc được tỷ giá hợp lệ từ Google Sheet (cần USD/VND và TWD/VND từ hàm GOOGLEFINANCE).'
    );
  }

  return {
    usdVnd: Math.round(usdVnd * 100) / 100,
    twdVnd: Math.round(twdVnd * 100) / 100,
  };
}

export function parseCsvToCells(csvText: string): string[][] {
  return csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if ((ch === ',' || ch === '\t' || ch === ';') && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
}

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

export class ExchangeRateService {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private syncingPromise: Promise<PublicExchangeRates> | null = null;

  constructor(
    private readonly db: AppDatabase,
    private readonly fetchFn: typeof fetch = globalThis.fetch,
    private readonly env?: RuntimeEnv
  ) {
    this.ensureColumnsLocal();
  }

  private ensureColumnsLocal(): void {
    if (this.db.isRemoteD1 || typeof this.db.getRawDb !== 'function') return;
    const raw = this.db.getRawDb();
    const existing = new Set(
      (raw.prepare('PRAGMA table_info(store_settings)').all() as Array<{ name: string }>).map((c) => c.name)
    );
    for (const [col, def] of EXTRA_COLUMNS) {
      if (!existing.has(col)) {
        try {
          raw.exec(`ALTER TABLE store_settings ADD COLUMN ${col} ${def};`);
        } catch {
          // Ignore if concurrently added
        }
      }
    }
  }

  private async ensureSettingsRow(): Promise<void> {
    const row = await this.db.prepare('SELECT id FROM store_settings WHERE id = 1').first();
    if (!row) {
      await this.db
        .prepare("INSERT OR IGNORE INTO store_settings (id, store_name, phone, address) VALUES (1, 'TKC Tech', '', '')")
        .run();
    }
  }

  private async readRow(): Promise<any> {
    this.ensureColumnsLocal();
    return (await this.db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>()) || {};
  }

  async getStoredRates(): Promise<PublicExchangeRates> {
    const r = await this.readRow();
    const usd = Number(r.fx_usd_vnd);
    const twd = Number(r.fx_twd_vnd);
    return {
      usdVnd: isValidUsdVnd(usd) ? usd : DEFAULT_USD_VND,
      twdVnd: isValidTwdVnd(twd) ? twd : DEFAULT_TWD_VND,
      vnDate: String(r.fx_vn_date || ''),
      updatedAt: String(r.fx_updated_at || ''),
      source: (r.fx_source as ExchangeRateSource) || 'DEFAULT',
    };
  }

  private resolveDbApiKey(rawStored: unknown, silentOnError = false): { key: string; encrypted: boolean } {
    const stored = String(rawStored || '').trim();
    if (!stored) return { key: '', encrypted: false };
    if (!isEncryptedField(stored)) return { key: stored, encrypted: false };
    const encKey = resolveAppEncryptionKey(this.env);
    if (!encKey) {
      if (silentOnError) return { key: '', encrypted: true };
      throw new Error(
        'MISSING_APP_ENCRYPTION_KEY: Thiếu khóa APP_ENCRYPTION_KEY/BACKUP_KEY để giải mã Google Sheets API key.'
      );
    }
    try {
      return { key: decryptFieldWithFallback(stored, encKey, { aad: API_KEY_FIELD_AAD }), encrypted: true };
    } catch (err) {
      if (silentOnError) return { key: '', encrypted: true };
      throw err;
    }
  }

  async getAdminSettings(): Promise<AdminExchangeRateSettings> {
    const r = await this.readRow();
    const rates = await this.getStoredRates();
    const dbKeyInfo = this.resolveDbApiKey(r.google_sheets_api_key, true);
    const envKey = readEnvString(this.env, 'GOOGLE_SHEETS_API_KEY', 'GOOGLE_API_KEY');
    const effectiveKey = dbKeyInfo.key || envKey;

    return {
      ...rates,
      hasApiKey: Boolean(effectiveKey || dbKeyInfo.encrypted),
      maskedApiKey: effectiveKey ? maskKey(effectiveKey) : dbKeyInfo.encrypted ? '[ĐÃ MÃ HÓA]' : '',
      usingEnvKey: !dbKeyInfo.key && !dbKeyInfo.encrypted && Boolean(envKey),
      spreadsheetId: String(r.google_sheets_id || readEnvString(this.env, 'GOOGLE_SHEETS_ID')).trim(),
      sheetRange: String(r.google_sheets_range || readEnvString(this.env, 'GOOGLE_SHEETS_RANGE') || 'A1:B2').trim(),
      csvUrl: String(r.google_sheets_csv_url || readEnvString(this.env, 'GOOGLE_SHEETS_CSV_URL')).trim(),
    };
  }

  async updateConfig(input: UpdateExchangeRateConfigInput): Promise<AdminExchangeRateSettings> {
    this.ensureColumnsLocal();
    await this.ensureSettingsRow();
    const r = await this.readRow();
    const encKey = resolveAppEncryptionKey(this.env);
    let nextApiKey: string;
    if (input.clearApiKey) {
      nextApiKey = '';
    } else if (input.apiKey !== undefined && input.apiKey.trim() !== '') {
      const cleanKey = input.apiKey.trim();
      nextApiKey = encKey ? encryptField(cleanKey, encKey, { aad: API_KEY_FIELD_AAD }) : cleanKey;
    } else {
      const existing = String(r.google_sheets_api_key || '').trim();
      nextApiKey =
        existing && !isEncryptedField(existing) && encKey
          ? encryptField(existing, encKey, { aad: API_KEY_FIELD_AAD })
          : existing;
    }
    const nextSheetId =
      input.spreadsheetId !== undefined
        ? extractSpreadsheetId(input.spreadsheetId)
        : String(r.google_sheets_id || '');
    const nextRange =
      input.sheetRange !== undefined
        ? input.sheetRange.trim() || 'A1:B2'
        : String(r.google_sheets_range || 'A1:B2');
    const nextCsvUrl =
      input.csvUrl !== undefined
        ? validateGoogleSheetsCsvUrl(input.csvUrl)
        : validateGoogleSheetsCsvUrl(String(r.google_sheets_csv_url || ''));

    await sqlStmt(
      this.db,
      `UPDATE store_settings
       SET google_sheets_api_key = ?,
           google_sheets_id = ?,
           google_sheets_range = ?,
           google_sheets_csv_url = ?
       WHERE id = 1`,
      nextApiKey,
      nextSheetId,
      nextRange,
      nextCsvUrl
    ).run();

    return this.getAdminSettings();
  }

  async syncRates(options: { force?: boolean; strictGoogle?: boolean; now?: Date } = {}): Promise<PublicExchangeRates> {
    const todayVn = getVietnamTodayStr(options.now);
    const current = await this.getStoredRates();
    if (!options.force && current.vnDate === todayVn && current.source !== 'DEFAULT') {
      return current;
    }

    if (this.syncingPromise && !options.force) {
      return this.syncingPromise;
    }

    const task = this.performSync(todayVn, Boolean(options.strictGoogle));
    this.syncingPromise = task;
    try {
      return await task;
    } finally {
      this.syncingPromise = null;
    }
  }

  private async performSync(todayVn: string, strictGoogle: boolean): Promise<PublicExchangeRates> {
    const r = await this.readRow();
    const dbKeyInfo = this.resolveDbApiKey(r.google_sheets_api_key, !strictGoogle);
    const apiKey = String(
      dbKeyInfo.key || readEnvString(this.env, 'GOOGLE_SHEETS_API_KEY', 'GOOGLE_API_KEY')
    ).trim();
    const sheetId = extractSpreadsheetId(
      String(r.google_sheets_id || readEnvString(this.env, 'GOOGLE_SHEETS_ID'))
    );
    const sheetRange = String(
      r.google_sheets_range || readEnvString(this.env, 'GOOGLE_SHEETS_RANGE') || 'A1:B2'
    ).trim();
    const csvUrl = String(
      r.google_sheets_csv_url || readEnvString(this.env, 'GOOGLE_SHEETS_CSV_URL')
    ).trim();

    let fetched: { usdVnd: number; twdVnd: number; source: ExchangeRateSource } | null = null;
    let googleError: Error | null = null;

    if (apiKey && sheetId) {
      try {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(sheetRange)}?key=${encodeURIComponent(apiKey)}&valueRenderOption=UNFORMATTED_VALUE`;
        const res = await this.fetchFn(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          throw new Error(`Google Sheets API HTTP ${res.status}: ${errBody.slice(0, 180)}`);
        }
        const data = (await res.json()) as { values?: unknown[][] };
        const parsed = parseSheetCellsToRates(data.values || []);
        fetched = { ...parsed, source: 'GOOGLE_SHEETS_API' };
      } catch (err: any) {
        googleError = err instanceof Error ? err : new Error(String(err));
      }
    }

    if (!fetched && csvUrl) {
      try {
        const text = await fetchGoogleSheetCsvSafely(this.fetchFn, csvUrl);
        const parsed = parseSheetCellsToRates(parseCsvToCells(text));
        fetched = { ...parsed, source: 'GOOGLE_SHEETS_CSV' };
      } catch (err: any) {
        googleError = err instanceof Error ? err : new Error(String(err));
      }
    }

    if (strictGoogle && googleError && !fetched) {
      throw googleError;
    }

    if (!fetched) {
      const res = await this.fetchFn('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        if (googleError) throw googleError;
        throw new Error(`Không thể kết nối máy chủ tỷ giá (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { rates?: Record<string, number> };
      const vndPerUsd = Number(data?.rates?.VND);
      const twdPerUsd = Number(data?.rates?.TWD);
      if (!isValidUsdVnd(vndPerUsd) || !twdPerUsd || twdPerUsd <= 0) {
        throw new Error('Dữ liệu tỷ giá dự phòng không hợp lệ');
      }
      const vndPerTwd = vndPerUsd / twdPerUsd;
      if (!isValidTwdVnd(vndPerTwd)) {
        throw new Error('Tỷ giá TWD/VND nằm ngoài ngưỡng hợp lệ');
      }
      fetched = {
        usdVnd: Math.round(vndPerUsd * 100) / 100,
        twdVnd: Math.round(vndPerTwd * 100) / 100,
        source: 'OPEN_ER_FALLBACK',
      };
    }

    const updatedAt = getVietnamNowISO();
    await this.ensureSettingsRow();
    await sqlStmt(
      this.db,
      `UPDATE store_settings
       SET fx_usd_vnd = ?, fx_twd_vnd = ?, fx_vn_date = ?, fx_updated_at = ?, fx_source = ?
       WHERE id = 1`,
      fetched.usdVnd,
      fetched.twdVnd,
      todayVn,
      updatedAt,
      fetched.source
    ).run();

    return {
      usdVnd: fetched.usdVnd,
      twdVnd: fetched.twdVnd,
      vnDate: todayVn,
      updatedAt,
      source: fetched.source,
    };
  }

  startDailyScheduler(): void {
    if (this.timer || this.db.isRemoteD1) return;

    void this.syncRates({ force: false }).catch((err) => {
      console.warn('[FX] Không thể cập nhật tỷ giá đầu ngày lúc khởi động:', err?.message || err);
    });

    const scheduleNext = () => {
      const delay = msUntilNextVietnamMidnight(new Date(), 5);
      this.timer = setTimeout(async () => {
        try {
          const res = await this.syncRates({ force: true });
          console.log(
            `✓ [FX 00:00 VN] Đã chốt tỷ giá ngày ${res.vnDate}: 1 USD = ${res.usdVnd} ₫, 1 NT$ = ${res.twdVnd} ₫ (${res.source})`
          );
        } catch (err: any) {
          console.warn('[FX 00:00 VN] Lỗi cập nhật tỷ giá tự động:', err?.message || err);
        } finally {
          scheduleNext();
        }
      }, delay);
      if (typeof (this.timer as any)?.unref === 'function') {
        (this.timer as any).unref();
      }
    };

    scheduleNext();
  }

  stopDailyScheduler(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
