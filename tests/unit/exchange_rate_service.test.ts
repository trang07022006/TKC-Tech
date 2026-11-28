import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import {
  ExchangeRateService,
  extractSpreadsheetId,
  parseCsvToCells,
  parseSheetCellsToRates,
} from '../../src/server/services/exchange_rate_service';
import { msUntilNextVietnamMidnight } from '../../src/domain/dates';
import { createApp } from '../../src/server/app';
import { formatCurrencyFromVnd, setActiveExchangeRates } from '../../src/client/i18n/currency';

function createTestDb(): D1DatabaseLocal {
  const db = new D1DatabaseLocal(':memory:');
  runMigrations(db);
  return db;
}

describe('Daily 00:00 Vietnam ExchangeRateService & Google Sheets GOOGLEFINANCE Integration', () => {
  it('calculates exact milliseconds until next 00:00:05 Vietnam Time (UTC+7)', () => {
    // 23:59:50 Vietnam time on 2026-11-24 is 16:59:50Z UTC
    const tenSecBeforeVnMidnight = new Date('2026-11-24T16:59:50.000Z');
    expect(msUntilNextVietnamMidnight(tenSecBeforeVnMidnight, 5)).toBe(15_000);

    // 00:05:00 Vietnam time on 2026-11-25 is 17:05:00Z UTC on 2026-11-24
    const fiveMinAfterVnMidnight = new Date('2026-11-24T17:05:00.000Z');
    expect(msUntilNextVietnamMidnight(fiveMinAfterVnMidnight, 5)).toBe((24 * 3600 - 300 + 5) * 1000);
  });

  it('extracts Google Spreadsheet ID from full URL or plain ID and parses GOOGLEFINANCE cells/CSV', () => {
    expect(
      extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_12345/edit#gid=0')
    ).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz_12345');
    expect(extractSpreadsheetId('1AbCdEfGhIjKlMnOpQrStUvWxYz_12345')).toBe(
      '1AbCdEfGhIjKlMnOpQrStUvWxYz_12345'
    );

    const labeled = parseSheetCellsToRates([
      ['USD', 25420.5],
      ['TWD', 784.25],
    ]);
    expect(labeled).toEqual({ usdVnd: 25420.5, twdVnd: 784.25 });

    const csvParsed = parseSheetCellsToRates(
      parseCsvToCells('CURRENCY:USDVND,"25,450.00"\nCURRENCY:TWDVND,785.6')
    );
    expect(csvParsed).toEqual({ usdVnd: 25450, twdVnd: 785.6 });

    expect(() =>
      parseSheetCellsToRates([
        ['USD', '#N/A'],
        ['TWD', '#LOADING...'],
      ])
    ).toThrow(/INVALID_SHEET_RATES/);
  });

  it('syncs via Google Sheets v4 API with API key once per Vietnam calendar day and caches until next 00:00 VN', async () => {
    const db = createTestDb();
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      expect(u).toContain('sheets.googleapis.com/v4/spreadsheets/sheet_abc123/values/A1%3AB2');
      expect(u).toContain('key=AIzaSyTestGoogleKey9999');
      return new Response(
        JSON.stringify({
          range: 'Sheet1!A1:B2',
          values: [
            ['USD', 25400],
            ['TWD', 780],
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const svc = new ExchangeRateService(db, mockFetch as unknown as typeof fetch);
    const savedCfg = await svc.updateConfig({
      apiKey: 'AIzaSyTestGoogleKey9999',
      spreadsheetId: 'https://docs.google.com/spreadsheets/d/sheet_abc123/edit',
      sheetRange: 'A1:B2',
    });
    expect(savedCfg.hasApiKey).toBe(true);
    expect(savedCfg.maskedApiKey).toBe('AIza••••••••9999');
    expect(savedCfg.spreadsheetId).toBe('sheet_abc123');

    // Day 1 (2026-11-25 in VN)
    const day1Morning = new Date('2026-11-25T01:00:00+07:00');
    const r1 = await svc.syncRates({ force: false, now: day1Morning });
    expect(r1.usdVnd).toBe(25400);
    expect(r1.twdVnd).toBe(780);
    expect(r1.vnDate).toBe('2026-11-25');
    expect(r1.source).toBe('GOOGLE_SHEETS_API');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Same Vietnam day at 23:30 +07:00 -> uses SQLite daily cache without calling Google API again
    const day1LateNight = new Date('2026-11-25T23:30:00+07:00');
    const r1Cached = await svc.syncRates({ force: false, now: day1LateNight });
    expect(r1Cached.vnDate).toBe('2026-11-25');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Next day at 00:00:05 +07:00 (2026-11-26) -> automatically fetches fresh day rate
    const day2Midnight = new Date('2026-11-26T00:00:05+07:00');
    const r2 = await svc.syncRates({ force: false, now: day2Midnight });
    expect(r2.vnDate).toBe('2026-11-26');
    expect(mockFetch).toHaveBeenCalledTimes(2);

    db.close();
  });

  it('serves public /api/v1/public/exchange-rates without exposing API key and updates frontend currency conversion', async () => {
    const db = createTestDb();
    const { app, exchangeRateService } = createApp(db);

    await exchangeRateService.updateConfig({
      apiKey: 'AIzaSySecretKeyDoNotLeak',
      spreadsheetId: 'sheet_xyz',
    });
    db.getRawDb()
      .prepare(
        "UPDATE store_settings SET fx_usd_vnd = 25500, fx_twd_vnd = 790, fx_vn_date = '2026-11-25', fx_source = 'GOOGLE_SHEETS_API' WHERE id = 1"
      )
      .run();

    const res = await app.request('/api/v1/public/exchange-rates');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain('AIzaSySecretKeyDoNotLeak');
    expect(body.rates.usdVnd).toBe(25500);
    expect(body.rates.twdVnd).toBe(790);

    // Apply live rates to frontend converter and verify formatting
    try {
      setActiveExchangeRates({ usdVnd: 25500, twdVnd: 790 });
      expect(formatCurrencyFromVnd(25_500_000, 'en')).toBe('$1,000');
      expect(formatCurrencyFromVnd(7_900_000, 'zh-TW')).toBe('NT$10,000');
    } finally {
      // Restore defaults for other tests
      setActiveExchangeRates({ usdVnd: 25000, twdVnd: 800 });
    }

    // Verify new files remain strictly below 500 lines
    for (const rel of [
      'src/server/services/exchange_rate_service.ts',
      'src/client/components/ExchangeRateSettingsCard.tsx',
      'src/client/i18n/currency.ts',
    ]) {
      const lineCount = fs.readFileSync(path.resolve(rel), 'utf8').split('\n').length;
      expect(lineCount).toBeLessThan(500);
    }

    db.close();
  });
});
