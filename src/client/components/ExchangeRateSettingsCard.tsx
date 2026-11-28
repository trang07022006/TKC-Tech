import React, { useEffect, useState } from 'react';
import { Globe, Key, RefreshCw, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { settingsApi } from '../api';
import { usePreferences } from '../i18n/preferences';
import { setActiveExchangeRates } from '../i18n/currency';

export const ExchangeRateSettingsCard: React.FC = () => {
  const { tr } = usePreferences();

  const [usdVnd, setUsdVnd] = useState(25000);
  const [twdVnd, setTwdVnd] = useState(800);
  const [vnDate, setVnDate] = useState('');
  const [source, setSource] = useState('DEFAULT');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [maskedApiKey, setMaskedApiKey] = useState('');

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [sheetRange, setSheetRange] = useState('A1:B2');
  const [csvUrl, setCsvUrl] = useState('');

  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const applyServerState = (s: any) => {
    if (!s) return;
    setUsdVnd(Number(s.usdVnd) || 25000);
    setTwdVnd(Number(s.twdVnd) || 800);
    setVnDate(s.vnDate || '');
    setSource(s.source || 'DEFAULT');
    setHasApiKey(Boolean(s.hasApiKey));
    setMaskedApiKey(s.maskedApiKey || '');
    setSpreadsheetId(s.spreadsheetId || '');
    setSheetRange(s.sheetRange || 'A1:B2');
    setCsvUrl(s.csvUrl || '');
  };

  useEffect(() => {
    settingsApi
      .getExchangeRates()
      .then((res) => applyServerState(res.settings))
      .catch(() => {});
  }, []);

  const sourceLabel =
    source === 'GOOGLE_SHEETS_API'
      ? tr('Google Sheets API (GOOGLEFINANCE)', 'Google Sheets API (GOOGLEFINANCE)', 'Google 試算表 API (GOOGLEFINANCE)')
      : source === 'GOOGLE_SHEETS_CSV'
        ? tr('Google Sheets CSV (GOOGLEFINANCE)', 'Google Sheets CSV (GOOGLEFINANCE)', 'Google 試算表 CSV (GOOGLEFINANCE)')
        : source === 'OPEN_ER_FALLBACK'
          ? tr('Tỷ giá online tự động (Dự phòng)', 'Auto Online Market Rate (Fallback)', '線上即時匯率（自動備援）')
          : tr('Tỷ giá mặc định', 'Default Reference Rate', '預設參考匯率');

  const handleSaveConfig = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await settingsApi.updateExchangeRates({
        apiKey: apiKeyInput.trim() ? apiKeyInput.trim() : undefined,
        spreadsheetId,
        sheetRange,
        csvUrl,
      });
      setApiKeyInput('');
      applyServerState(res.settings);
      setMsg({
        type: 'success',
        text: tr(
          'Đã lưu cấu hình Google Sheets. Hệ thống sẽ tự động cập nhật lúc 00:00 mỗi ngày (giờ Việt Nam).',
          'Saved Google Sheets config. Rates auto-update daily at 00:00 Vietnam time.',
          '已儲存 Google 試算表設定，系統將於每日越南時間 00:00 自動更新匯率。'
        ),
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await settingsApi.syncExchangeRates({
        apiKey: apiKeyInput.trim() ? apiKeyInput.trim() : undefined,
        spreadsheetId,
        sheetRange,
        csvUrl,
      });
      setApiKeyInput('');
      applyServerState(res.settings);
      if (res.rates) {
        setActiveExchangeRates(res.rates, true);
      }
      setMsg({
        type: 'success',
        text: tr(
          `Đã đồng bộ tỷ giá mới: 1 USD = ${Math.round(res.rates.usdVnd).toLocaleString('vi-VN')} ₫ | 1 NT$ = ${Math.round(res.rates.twdVnd).toLocaleString('vi-VN')} ₫`,
          `Synced live rates: 1 USD = ${Math.round(res.rates.usdVnd).toLocaleString('en-US')} VND | 1 NT$ = ${Math.round(res.rates.twdVnd).toLocaleString('en-US')} VND`,
          `已同步最新匯率：1 USD = ${Math.round(res.rates.usdVnd).toLocaleString('en-US')} ₫ ｜ 1 NT$ = ${Math.round(res.rates.twdVnd).toLocaleString('en-US')} ₫`
        ),
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Sync error' });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div data-no-i18n className="pt-5 border-t border-slate-200/80 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600" />
            {tr(
              'Tỷ Giá Tiền Tệ Tự Động (Google Sheets GOOGLEFINANCE • 00:00 Giờ VN)',
              'Daily Auto Exchange Rates (Google Sheets GOOGLEFINANCE • 00:00 VN Time)',
              '每日自動匯率同步（Google 試算表 GOOGLEFINANCE • 越南時間 00:00）'
            )}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Chốt tỷ giá 1 lần mỗi đầu ngày (00:00 UTC+7) cho giao diện Tiếng Anh (USD) và Tiếng Đài Loan (NT$). Sổ sách gốc vẫn giữ nguyên số nguyên VND.',
              'Updates once daily at 00:00 Vietnam time (UTC+7) for English (USD) and Taiwan (NT$) UI display. Accounting ledgers remain integer VND.',
              '每日越南時間 00:00 自動更新英文 (USD) 與台灣繁體 (NT$) 顯示匯率；底層帳務仍維持越南盾整數記帳。'
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
          <Clock className="w-3 h-3" />
          {sourceLabel} {vnDate ? `• ${vnDate}` : ''}
        </span>
      </div>

      {/* Active Rate Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">
            {tr('Tiếng Anh (Đô la Mỹ - USD)', 'English (US Dollar - USD)', '英文介面（美金 USD）')}
          </span>
          <span className="text-sm font-bold font-mono text-slate-900">
            1 USD = {usdVnd.toLocaleString('vi-VN')} ₫
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">
            {tr('Tiếng Đài Loan (Tân Đài tệ - TWD)', 'Taiwan Chinese (New Taiwan Dollar - TWD)', '台灣繁體（新台幣 NT$）')}
          </span>
          <span className="text-sm font-bold font-mono text-slate-900">
            1 NT$ = {twdVnd.toLocaleString('vi-VN')} ₫
          </span>
        </div>
      </div>

      {/* Google Sheets API Key + Sheet ID Config */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Key className="w-3 h-3 text-slate-500" />
            Google Cloud API Key {hasApiKey ? `(${maskedApiKey})` : ''}
          </label>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder={
              hasApiKey
                ? tr('Đã lưu khóa (nhập mới để ghi đè)...', 'Key saved (enter to replace)...', '已儲存金鑰（輸入新金鑰以覆寫）...')
                : 'AIzaSy...'
            }
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {tr('Link hoặc ID Google Sheet', 'Google Sheet URL or ID', 'Google 試算表網址或 ID')}
          </label>
          <input
            type="text"
            value={spreadsheetId}
            onChange={(e) => setSpreadsheetId(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {tr('Vùng ô (Mặc định A1:B2)', 'Cell Range (Default A1:B2)', '儲存格範圍（預設 A1:B2）')}
          </label>
          <input
            type="text"
            value={sheetRange}
            onChange={(e) => setSheetRange(e.target.value)}
            placeholder="A1:B2"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
          />
        </div>
      </div>

      {/* Optional CSV URL + Formula Guide */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 space-y-1.5">
        <p className="font-bold text-slate-700">
          {tr(
            'Công thức dán vào Google Sheet (quyền xem công khai "Anyone with the link"):',
            'Paste these formulas into your Google Sheet (shared as "Anyone with the link -> Viewer"):',
            '請於 Google 試算表貼上以下公式（共用權限設為「知道連結的任何人可檢視」）：'
          )}
        </p>
        <p className="font-mono text-slate-800">
          A1: <b>USD</b> &nbsp;|&nbsp; B1: <b>=GOOGLEFINANCE("CURRENCY:USDVND")</b>
          <br />
          A2: <b>TWD</b> &nbsp;|&nbsp; B2: <b>=GOOGLEFINANCE("CURRENCY:TWDVND")</b>
        </p>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {msg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={handleSaveConfig}
          disabled={saving || syncing}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
        >
          {tr('Lưu Cấu Hình Tỷ Giá', 'Save Rate Config', '儲存匯率設定')}
        </button>
        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncing || saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing
            ? tr('Đang đồng bộ...', 'Syncing...', '同步中...')
            : tr('Đồng Bộ Tỷ Giá Ngay', 'Sync Rates Now', '立即同步匯率')}
        </button>
      </div>
    </div>
  );
};
