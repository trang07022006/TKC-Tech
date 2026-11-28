import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { formatVND } from '../../domain/money';
import { publicApi } from '../api';

interface PrintInvoiceProps {
  order: {
    order_code: string;
    order_date: string;
    customer_name: string;
    customer_phone?: string;
    lines: Array<{
      item_name: string;
      imei?: string;
      quantity: number;
      unit_price: number;
      line_total: number;
      warranty_months?: number;
    }>;
    total_amount: number;
    paid_amount: number;
    remaining_debt: number;
    tracking_token?: string;
  };
  onClose: () => void;
}

export const PrintInvoice: React.FC<PrintInvoiceProps> = ({ order, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [storeBrand, setStoreBrand] = useState({
    name: 'TKC Tech',
    tagline: 'Điện thoại • Sửa chữa • Bảo hành',
    phone: '',
    address: '',
  });

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const qrTargetUrl = order.tracking_token
    ? `${origin}/bao-hanh/${order.tracking_token}`
    : `${origin}/bao-hanh`;

  useEffect(() => {
    QRCode.toDataURL(qrTargetUrl, { width: 128, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.warn('QR Code generation error:', err));
  }, [qrTargetUrl]);

  useEffect(() => {
    publicApi
      .getStoreInfo()
      .then((res) => {
        if (res?.store) setStoreBrand(res.store);
      })
      .catch(() => {});
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 text-slate-900 border border-slate-200">
        {/* Screen Controls */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 no-print">
          <span className="text-sm font-semibold text-slate-700">Xem trước hóa đơn in (Khổ A4/A5)</span>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow cursor-pointer"
            >
              In Hóa Đơn
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>

        {/* Printable Invoice Body */}
        <div className="printable-invoice p-2">
          {/* Header */}
          <div className="text-center pb-4 border-b-2 border-slate-900 mb-4">
            <h2 className="text-2xl font-black tracking-tight text-slate-900 uppercase">{storeBrand.name}</h2>
            <p className="text-sm font-medium text-slate-600">{storeBrand.tagline}</p>
            {(storeBrand.phone || storeBrand.address) && (
              <p className="text-xs text-slate-500 mt-1">
                {[storeBrand.phone ? `Hotline: ${storeBrand.phone}` : '', storeBrand.address].filter(Boolean).join(' | ')}
              </p>
            )}
            <h3 className="text-lg font-bold uppercase mt-3 tracking-wide">HÓA ĐƠN BÁN HÀNG & BẢO HÀNH</h3>
            <p className="text-xs text-slate-500">Mã đơn: <span className="font-bold text-slate-800">{order.order_code}</span> | Ngày: {order.order_date}</p>
          </div>

          {/* Customer Info */}
          <div className="mb-4 text-sm grid grid-cols-2 gap-2">
            <div>
              <p><span className="text-slate-500">Khách hàng:</span> <strong className="text-slate-800">{order.customer_name}</strong></p>
              {order.customer_phone && <p><span className="text-slate-500">Số điện thoại:</span> {order.customer_phone}</p>}
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Phương thức: Tiền mặt / Chuyển khoản</p>
            </div>
          </div>

          {/* Items Table */}
          <table className="w-full text-sm mb-4 border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-800 text-slate-700 text-left">
                <th className="py-2">Sản phẩm / Dịch vụ</th>
                <th className="py-2 text-center">SL</th>
                <th className="py-2 text-right">Đơn giá</th>
                <th className="py-2 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {order.lines.map((line, idx) => (
                <tr key={idx} className="py-2">
                  <td className="py-2 font-medium">
                    <div>{line.item_name}</div>
                    {line.imei && <div className="text-xs text-slate-500">IMEI: {line.imei}</div>}
                    {line.warranty_months && <div className="text-xs text-blue-600 font-medium">BH: {line.warranty_months} tháng</div>}
                  </td>
                  <td className="py-2 text-center">{line.quantity}</td>
                  <td className="py-2 text-right">{formatVND(line.unit_price)}</td>
                  <td className="py-2 text-right font-bold">{formatVND(line.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals & Payments */}
          <div className="border-t-2 border-slate-800 pt-3 text-sm space-y-1.5 mb-6">
            <div className="flex justify-between">
              <span className="font-medium text-slate-600">Tổng tiền thanh toán:</span>
              <span className="font-bold text-base text-slate-900">{formatVND(order.total_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Đã thanh toán / Đặt cọc:</span>
              <span className="font-semibold text-emerald-600">{formatVND(order.paid_amount)}</span>
            </div>
            {order.remaining_debt > 0 && (
              <div className="flex justify-between text-red-600 font-bold">
                <span>Còn nợ:</span>
                <span>{formatVND(order.remaining_debt)}</span>
              </div>
            )}
          </div>

          {/* Secret QR / Lookup Box */}
          <div className="border border-dashed border-slate-400 rounded-lg p-3 flex items-center justify-between mb-4 bg-slate-50">
            <div>
              <p className="text-xs font-bold uppercase text-slate-700">Mã Tra Cứu Bảo Hành & Tiến Độ</p>
              <p className="text-xs text-slate-500 mt-0.5">Quét mã QR hoặc truy cập website nhập mã:</p>
              <p className="font-mono text-sm font-bold text-blue-700 mt-1">
                {order.tracking_token || order.order_code}
              </p>
              <p className="text-[10px] text-slate-400 font-mono mt-0.5">{qrTargetUrl}</p>
            </div>
            <div className="w-20 h-20 border border-slate-300 rounded flex items-center justify-center p-1 bg-white shadow-xs">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Code Tra Cứu" className="w-full h-full object-contain" />
              ) : (
                <span className="text-[10px] text-slate-400">Đang tạo QR...</span>
              )}
            </div>
          </div>

          {/* Terms Footer */}
          <div className="text-[11px] text-slate-500 leading-tight space-y-1 border-t border-slate-200 pt-3">
            <p><strong>Điều khoản bảo hành:</strong> Bảo hành theo tem niêm phong và mã tra cứu điện tử. Không bảo hành các trường hợp rơi vỡ, nứt kính, vào nước, cháy nổ hoặc can thiệp phần cứng trái phép.</p>
            <p className="text-center font-medium pt-2 italic">Cảm ơn Quý khách đã tin tưởng và ủng hộ TKC Tech!</p>
          </div>
        </div>
      </div>
    </div>
  );
};

