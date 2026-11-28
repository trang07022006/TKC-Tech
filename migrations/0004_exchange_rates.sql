-- TKC Tech Database Schema - Migration 0004
-- Daily exchange rate cache (00:00 Asia/Ho_Chi_Minh) & Google Sheets GOOGLEFINANCE config

ALTER TABLE store_settings ADD COLUMN fx_usd_vnd REAL NOT NULL DEFAULT 25000;
ALTER TABLE store_settings ADD COLUMN fx_twd_vnd REAL NOT NULL DEFAULT 800;
ALTER TABLE store_settings ADD COLUMN fx_vn_date TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN fx_updated_at TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN fx_source TEXT NOT NULL DEFAULT 'DEFAULT';
ALTER TABLE store_settings ADD COLUMN google_sheets_api_key TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN google_sheets_id TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN google_sheets_range TEXT NOT NULL DEFAULT 'A1:B2';
ALTER TABLE store_settings ADD COLUMN google_sheets_csv_url TEXT NOT NULL DEFAULT '';
