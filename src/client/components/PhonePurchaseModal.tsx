import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { APPLE_MODEL_PRESETS, AppleModelThumb } from './AppleModelThumb';
import { inventoryApi } from '../api';
import { usePreferences } from '../i18n/preferences';

const COLOR_OPTIONS = [
  { value: '', vi: 'Màu đặc trưng theo máy', en: 'Signature Default', zh: '機型代表色' },
  { value: 'Night Sky', vi: 'Xanh Đêm (Night Sky - iPhone Duo)', en: 'Night Sky (Duo)', zh: '夜空藍 (iPhone Duo)' },
  { value: 'Star White', vi: 'Trắng Sao (Star White - iPhone Duo)', en: 'Star White (Duo)', zh: '星耀白 (iPhone Duo)' },
  { value: 'Burgundy', vi: 'Đỏ Rượu Vang (Burgundy - 18 Pro)', en: 'Burgundy (18 Pro)', zh: '酒紅色 (18 Pro)' },
  { value: 'Glacier', vi: 'Xanh Băng / Sky Blue (18 Pro / Air)', en: 'Glacier / Sky Blue', zh: '冰川藍／天際藍' },
  { value: 'Cam Cosmic Orange', vi: 'Cam Vũ Trụ (17 Pro)', en: 'Cosmic Orange (17 Pro)', zh: '宇宙橙 (17 Pro)' },
  { value: 'Titan Sa Mạc', vi: 'Vàng / Titan Sa Mạc (16 Pro)', en: 'Desert Titanium / Gold', zh: '沙漠色鈦金屬／金色' },
  { value: 'Titan Tự Nhiên', vi: 'Titan Tự Nhiên (15 Pro)', en: 'Natural Titanium', zh: '原色鈦金屬' },
  { value: 'Tím Deep Purple', vi: 'Tím (Deep Purple / Lavender)', en: 'Purple', zh: '深紫色／紫丁香' },
  { value: 'Hồng Pink', vi: 'Hồng (Pink)', en: 'Pink', zh: '粉紅色' },
  { value: 'Xanh Sierra Blue', vi: 'Xanh Dương (Sierra / Ultramarine)', en: 'Blue', zh: '天峰藍／湛海藍' },
  { value: 'Xanh Lá Mint', vi: 'Xanh Lá (Sage / Mint / Midnight)', en: 'Green / Sage', zh: '鼠尾草綠／薄荷綠' },
  { value: 'Đen Space Black', vi: 'Đen (Black / Midnight)', en: 'Black', zh: '黑色／太空黑' },
  { value: 'Trắng Starlight', vi: 'Trắng / Bạc (Silver / Starlight)', en: 'Silver / Starlight', zh: '銀色／星光色' },
];

const CAPACITY_OPTIONS = ['256GB', '512GB', '1TB', '2TB', '128GB', '64GB'];

interface PhonePurchaseModalProps {
  suppliers: any[];
  defaultSupplierId: number | null;
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void> | void;
}

export const PhonePurchaseModal: React.FC<PhonePurchaseModalProps> = ({
  suppliers,
  defaultSupplierId,
  onClose,
  onSuccess,
}) => {
  const { tr, formatMoney } = usePreferences();

  const [supplierId, setSupplierId] = useState<number | null>(defaultSupplierId ?? suppliers[0]?.id ?? null);
  const [brand, setBrand] = useState('Apple');
  const [modelName, setModelName] = useState('iPhone Duo');
  const [capacity, setCapacity] = useState('512GB');
  const [color, setColor] = useState('');
  const [conditionText, setConditionText] = useState('');
  const [imei1, setImei1] = useState('');
  const [imei2, setImei2] = useState('');
  const [purchasePrice, setPurchasePrice] = useState<number | ''>('');
  const [payMethod, setPayMethod] = useState<'BANK_TRANSFER' | 'CASH' | 'DEBT'>('BANK_TRANSFER');
  const [submitting, setSubmitting] = useState(false);
  const [localErr, setLocalErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setLocalErr(null);

    try {
      if (!supplierId) {
        throw new Error(tr('Vui lòng chọn nhà cung cấp / nguồn nhập máy.', 'Please select a supplier.', '請選擇進貨供應商。'));
      }
      if (!modelName.trim()) {
        throw new Error(tr('Vui lòng chọn hoặc nhập tên đời máy.', 'Please enter a phone model.', '請選擇或輸入手機型號。'));
      }
      const price = Number(purchasePrice) || 0;
      if (price <= 0) {
        throw new Error(tr('Giá nhập máy phải lớn hơn 0.', 'Purchase cost must be greater than 0.', '進貨成本必須大於 0。'));
      }

      setSubmitting(true);
      const displayModel = `${modelName.trim()} ${capacity}`.trim();
      const trimmedCondition = conditionText.trim();
      const lowerCond = trimmedCondition.toLowerCase();
      const mappedGrade: 'NEW_SEAL' | '99%' | '95%' | 'FAULTY' = /seal|100%|mới\s*100|brand\s*new|全新/.test(lowerCond)
        ? 'NEW_SEAL'
        : /lỗi|hỏng|vỡ|sọc|faulty|故障/.test(lowerCond)
          ? 'FAULTY'
          : /95%|96%|97%|98%|trầy|xước|phẩy|cấn/.test(lowerCond)
            ? '95%'
            : '99%';

      await inventoryApi.recordPurchase({
        supplier_id: supplierId,
        receipt_date: new Date().toISOString().slice(0, 10),
        total_amount: price,
        paid_amount: payMethod === 'DEBT' ? 0 : price,
        payment_method: payMethod,
        devices: [
          {
            brand: brand.trim() || 'Apple',
            model_name: displayModel,
            imei1: imei1.trim() || undefined,
            imei2: imei2.trim() || undefined,
            color: color || undefined,
            capacity,
            notes: trimmedCondition || undefined,
            purchase_price: price,
            appearance_grade: mappedGrade,
          },
        ],
      });

      await onSuccess(
        tr(
          `Đã nhập kho máy ${brand} ${displayModel} thành công! Giá vốn: ${formatMoney(price)}`,
          `Added ${brand} ${displayModel} to stock! Cost: ${formatMoney(price)}`,
          `已成功入庫 ${brand} ${displayModel}！進貨成本：${formatMoney(price)}`
        )
      );
      onClose();
    } catch (err: any) {
      setLocalErr(err.message || 'Lỗi nhập kho điện thoại');
    } finally {
      setSubmitting(false);
    }
  };

  const finalPrice = Number(purchasePrice) || 0;

  return (
    <div data-no-i18n className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-black text-slate-900 flex items-center">
            <Plus className="w-4 h-4 mr-2 text-blue-600" />
            {tr('Nhập Kho Điện Thoại Mua Mới (Theo IMEI)', 'Add Phone to Inventory (By IMEI)', '手機進貨入庫（依單機 IMEI）')}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Studio Preview Card */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-3.5">
          <AppleModelThumb model={`${brand} ${modelName}`} color={color} size="lg" />
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
              {tr('Xem trước thiết bị nhập kho', 'Live Device Preview', '入庫機型預覽')}
            </span>
            <p className="text-sm font-black text-slate-900 truncate">
              {brand} {modelName} {capacity}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {conditionText.trim() || tr('Chưa ghi tình trạng (mặc định 99%)', 'Condition pending (default 99%)', '尚未填寫機況（預設 99%）')}{' '}
              • {imei1 ? `IMEI: ${imei1}` : tr('Chưa nhập IMEI', 'IMEI optional / pending', '尚未輸入 IMEI')}
            </p>
          </div>
        </div>

        {localErr && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
            {localErr}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {tr('Nhà cung cấp / Nguồn nhập máy', 'Supplier / Source', '供應商／進貨來源')}
            </label>
            <select
              value={supplierId || ''}
              onChange={(e) => setSupplierId(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.partner_code} - {s.name} ({s.phone || 'Chưa có SĐT'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{tr('Hãng', 'Brand', '品牌')}</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs font-semibold"
              >
                <option value="Apple">Apple</option>
                <option value="Samsung">Samsung</option>
                <option value="Xiaomi">Xiaomi</option>
                <option value="Oppo">Oppo</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                {tr('Đời máy (Model)', 'Phone Model', '手機型號')}
              </label>
              {brand === 'Apple' ? (
                <select
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs font-bold"
                >
                  {APPLE_MODEL_PRESETS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder={tr('Nhập tên dòng máy...', 'Enter model name...', '請輸入型號名稱...')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none text-xs font-bold"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tr('Dung lượng', 'Storage', '容量')}
              </label>
              <select
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
              >
                {CAPACITY_OPTIONS.map((cap) => (
                  <option key={cap} value={cap}>
                    {cap}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tr('Màu máy', 'Colorway', '顏色')}
              </label>
              <select
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
              >
                {COLOR_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {tr(c.vi, c.en, c.zh)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {tr('Tình trạng máy (Ghi tay chi tiết)', 'Device Condition (Free-text notes)', '機況描述（手寫備註）')}
            </label>
            <input
              type="text"
              value={conditionText}
              onChange={(e) => setConditionText(e.target.value)}
              placeholder={tr(
                'Nhập tình trạng máy, dung lượng pin, ngoại quan...',
                'Enter device condition, battery health, cosmetics...',
                '請輸入機況、電池健康度與外觀...'
              )}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">IMEI 1 / Serial</label>
              <input
                type="text"
                value={imei1}
                onChange={(e) => setImei1(e.target.value)}
                placeholder="35..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tr('IMEI 2 (eSIM - Tùy chọn)', 'IMEI 2 (Optional)', 'IMEI 2（選填）')}
              </label>
              <input
                type="text"
                value={imei2}
                onChange={(e) => setImei2(e.target.value)}
                placeholder={tr('Bỏ trống nếu 1 IMEI', 'Optional', '單卡可留空')}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {tr('Giá vốn nhập máy (VND)', 'Purchase Cost (VND)', '手機進貨成本 (VND)')}
            </label>
            <input
              type="number"
              step={100000}
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value === '' ? '' : Number(e.target.value))}
              onFocus={(e) => e.target.select()}
              placeholder="0"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none font-bold text-xs"
            />
          </div>

          <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-200 flex justify-between items-center text-xs font-bold text-blue-900">
            <span>{tr('Tổng giá trị nhập kho máy:', 'Total Device Cost:', '本機入庫總金額：')}</span>
            <span className="text-sm font-black text-blue-700">{formatMoney(finalPrice)}</span>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {tr('Hình thức thanh toán tiền hàng', 'Payment Method', '貨款支付方式')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="flex items-center space-x-1.5 p-2 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="phone_purch_pay"
                  checked={payMethod === 'BANK_TRANSFER'}
                  onChange={() => setPayMethod('BANK_TRANSFER')}
                />
                <span>{tr('Chuyển khoản', 'Bank Transfer', '銀行轉帳')}</span>
              </label>
              <label className="flex items-center space-x-1.5 p-2 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="phone_purch_pay"
                  checked={payMethod === 'CASH'}
                  onChange={() => setPayMethod('CASH')}
                />
                <span>{tr('Tiền mặt', 'Cash', '現金')}</span>
              </label>
              <label className="flex items-center space-x-1.5 p-2 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="phone_purch_pay"
                  checked={payMethod === 'DEBT'}
                  onChange={() => setPayMethod('DEBT')}
                />
                <span>{tr('Ghi nợ NCC', 'Supplier Credit', '記供應商帳款')}</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
            >
              {tr('Hủy', 'Cancel', '取消')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
            >
              {submitting
                ? tr('Đang lưu...', 'Saving...', '處理中...')
                : tr('Xác Nhận Nhập Máy', 'Confirm Phone Stock-In', '確認手機入庫')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
