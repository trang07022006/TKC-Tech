import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Copy,
  Check,
  TrendingUp,
  MapPin,
} from 'lucide-react';

export const QRStudioPage: React.FC = () => {
  const [payloadType, setPayloadType] = useState<'url' | 'vcard' | 'wifi'>('url');
  const [urlValue, setUrlValue] = useState('https://tkc.tech/track');
  const [dynamicRouting, setDynamicRouting] = useState(true);
  const [expirationTimer, setExpirationTimer] = useState(false);
  const [brandLogo, setBrandLogo] = useState(true);
  const [shortUrl, setShortUrl] = useState(true);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Generate real QR code data URL
  useEffect(() => {
    QRCode.toDataURL(urlValue, {
      width: 280,
      margin: 1.5,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR code generation error:', err));
  }, [urlValue]);

  const handleDownloadPNG = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `tkc_qr_${Date.now()}.png`;
    a.click();
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(urlValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Verification Logs from Image 3
  const verificationLogs = [
    { timestamp: '10:45 AM', location: 'New York, US', payload: 'tkc.tech/promo', status: 'Verified' },
    { timestamp: '10:41 AM', location: 'Tokyo, JP', payload: 'tkc.tech/menu', status: 'Verified' },
    { timestamp: '10:30 AM', location: 'London, UK', payload: 'tkc.tech/promo', status: 'Verified' },
    { timestamp: '10:12 AM', location: 'Paris, FR', payload: 'tkc.tech/app', status: 'Verified' },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
          QR Studio
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Tạo mã QR tra cứu tem máy, liên kết bảo hành điện tử và phân tích lượt quét thời gian thực.
        </p>
      </div>

      {/* Top 3-Column Grid (Image 3 exact replica) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {/* Column 1: QR Generator */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div className="space-y-5">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              QR Generator
            </h2>

            {/* Payload Type Segmented Control */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Payload Type</label>
              <div className="p-1 bg-slate-100 rounded-full flex items-center shadow-inner">
                {(['url', 'vcard', 'wifi'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setPayloadType(type)}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                      payloadType === type
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {type === 'url' ? 'URL' : type === 'vcard' ? 'vCard' : 'Wi-Fi'}
                  </button>
                ))}
              </div>
            </div>

            {/* URL Input */}
            <div className="space-y-1.5">
              <input
                type="text"
                value={urlValue}
                onChange={(e) => setUrlValue(e.target.value)}
                placeholder="https://tkc.tech/track"
                className="w-full px-3.5 py-2 text-xs bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-blue-500 font-medium text-slate-800 transition"
              />
            </div>

            {/* Toggles (Dynamic Routing, Expiration Timer, Brand Logo, Short URL) */}
            <div className="space-y-3 pt-2 border-t border-slate-50">
              {/* Dynamic Routing */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-700 font-medium">Dynamic Routing</span>
                <button
                  type="button"
                  onClick={() => setDynamicRouting(!dynamicRouting)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                    dynamicRouting ? 'bg-[#34c759]' : 'bg-slate-300'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${dynamicRouting ? 'translate-x-5' : 'translate-x-0'}`}></div>
                </button>
              </div>

              {/* Expiration Timer */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-700 font-medium">Expiration Timer</span>
                <button
                  type="button"
                  onClick={() => setExpirationTimer(!expirationTimer)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                    expirationTimer ? 'bg-[#34c759]' : 'bg-slate-300'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${expirationTimer ? 'translate-x-5' : 'translate-x-0'}`}></div>
                </button>
              </div>

              {/* Brand Logo */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-700 font-medium">Brand Logo</span>
                <button
                  type="button"
                  onClick={() => setBrandLogo(!brandLogo)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                    brandLogo ? 'bg-[#34c759]' : 'bg-slate-300'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${brandLogo ? 'translate-x-5' : 'translate-x-0'}`}></div>
                </button>
              </div>

              {/* Short URL */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-700 font-medium">Short URL</span>
                <button
                  type="button"
                  onClick={() => setShortUrl(!shortUrl)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                    shortUrl ? 'bg-[#34c759]' : 'bg-slate-300'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${shortUrl ? 'translate-x-5' : 'translate-x-0'}`}></div>
                </button>
              </div>
            </div>
          </div>

          {/* Generate Batch Primary Button */}
          <div className="pt-4">
            <button
              type="button"
              onClick={() => alert('Đã tạo hàng loạt 50 tem bảo hành')}
              className="w-full py-2.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold rounded-full shadow-sm cursor-pointer transition-all active:scale-98"
            >
              Generate Batch
            </button>
          </div>
        </div>

        {/* Column 2: QR Preview (Center) */}
        <div className="apple-card p-6 bg-white flex flex-col items-center justify-between text-center">
          <div className="w-full flex items-center justify-between mb-2">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">QR Preview</h2>
            <button
              type="button"
              onClick={handleCopy}
              className="text-xs text-slate-400 hover:text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          {/* Chrome / Metal Framed QR code Container (from Screenshot) */}
          <div className="my-3 p-4 rounded-3xl bg-gradient-to-b from-slate-200 via-slate-100 to-slate-200 shadow-[0_8px_25px_rgba(0,0,0,0.08)] border border-slate-300/80">
            <div className="bg-white p-3 rounded-2xl shadow-inner flex items-center justify-center">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Code" className="w-40 h-40 object-contain rounded-lg" />
              ) : (
                <div className="w-40 h-40 bg-slate-50 animate-pulse rounded-lg flex items-center justify-center">
                  <QrCode className="w-16 h-16 text-slate-300" />
                </div>
              )}
            </div>
          </div>

          {/* Live Scan Counter */}
          <div className="flex items-center justify-between w-full px-2 py-2 border-t border-slate-50 text-xs">
            <span className="text-slate-500 font-medium">Live Scan Counter</span>
            <span className="font-bold text-slate-900">1,248 scans</span>
          </div>

          {/* Buttons: Download SVG | Download PNG */}
          <div className="grid grid-cols-2 gap-3 w-full pt-2">
            <button
              type="button"
              onClick={() => alert('Download SVG')}
              className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full transition cursor-pointer shadow-2xs"
            >
              Download SVG
            </button>
            <button
              type="button"
              onClick={handleDownloadPNG}
              className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full transition cursor-pointer shadow-2xs"
            >
              Download PNG
            </button>
          </div>
        </div>

        {/* Column 3: Scan Analytics */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight mb-2">
              Scan Analytics
            </h2>
            <div className="flex items-baseline space-x-2">
              <span className="text-3xl font-bold text-slate-900 tracking-tight">28.4K</span>
            </div>
            <p className="text-xs text-slate-400 font-medium mt-0.5">Total Scans</p>
            <span className="inline-flex items-center text-xs font-semibold text-emerald-600 mt-2">
              <TrendingUp className="w-3.5 h-3.5 mr-1" /> +12.4%
            </span>
          </div>

          {/* Smooth Blue Wave Area Chart (matching Image 3) */}
          <div className="relative h-44 w-full pt-4">
            <svg className="w-full h-full overflow-visible" viewBox="0 0 300 120" preserveAspectRatio="none">
              <defs>
                <linearGradient id="qrScanGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              {/* Grid Lines */}
              <line x1="0" y1="30" x2="300" y2="30" stroke="#f8fafc" strokeWidth="1" />
              <line x1="0" y1="70" x2="300" y2="70" stroke="#f8fafc" strokeWidth="1" />
              {/* Gradient Area */}
              <path
                d="M 0 95 Q 60 100 100 80 T 180 85 T 240 25 T 300 85 L 300 120 L 0 120 Z"
                fill="url(#qrScanGradient)"
              />
              {/* Curve Line */}
              <path
                d="M 0 95 Q 60 100 100 80 T 180 85 T 240 25 T 300 85"
                fill="none"
                stroke="#0071e3"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="pt-2 border-t border-slate-50 flex items-center justify-between text-xs text-slate-400">
            <span>Peak hour: 14:00 - 16:00</span>
            <span className="font-semibold text-slate-700">99.4% mobile</span>
          </div>
        </div>
      </div>

      {/* Bottom Card: Verification Log (Image 3 exact replica) */}
      <div className="apple-card p-6 bg-white overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Verification Log
          </h2>
          <span className="text-xs text-slate-400">Live feed from customer scan events</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3 font-semibold">Timestamp</th>
                <th className="pb-3 font-semibold">Location</th>
                <th className="pb-3 font-semibold">Payload</th>
                <th className="pb-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {verificationLogs.map((log, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 text-slate-500 font-medium">{log.timestamp}</td>
                  <td className="py-3.5 font-semibold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {log.location}
                  </td>
                  <td className="py-3.5 text-blue-600 font-mono text-[11px]">{log.payload}</td>
                  <td className="py-3.5 text-right">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
                      {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
