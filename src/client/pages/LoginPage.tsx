import React, { useState } from 'react';
import {
  User,
  AlertCircle,
  Eye,
  EyeOff,
  QrCode,
  Box,
  CheckCircle2,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (user: any, token: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [activeTab, setActiveTab] = useState<'credentials' | 'qr'>('credentials');
  const [username, setUsername] = useState('admin1');
  const [password, setPassword] = useState('TkcTech@Admin1_2026');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Đăng nhập không thành công');
      }

      onLoginSuccess(data.user, data.token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row font-sans antialiased bg-[#f5f5f7]">
      {/* Left Column: Pure White Canvas with 3D Crystal Artwork (Image 6 exact layout) */}
      <div className="w-full lg:w-1/2 bg-white min-h-[500px] lg:min-h-screen p-8 md:p-14 lg:p-20 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-100 select-none">
        {/* Brand Header */}
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-slate-950 text-white flex items-center justify-center shadow-md">
            <Box className="w-5 h-5 stroke-[2.5]" />
          </div>
          <span className="text-xl font-bold text-slate-900 tracking-tight">TKC tech</span>
        </div>

        {/* Centerpiece: Refractive 3D Glass Rings Artwork */}
        <div className="relative my-8 lg:my-auto flex items-center justify-center py-6">
          {/* Ambient Glass Glow */}
          <div className="absolute w-80 h-80 rounded-full bg-gradient-to-tr from-blue-100/50 via-indigo-50/40 to-slate-100/60 blur-3xl -z-10 animate-pulse"></div>

          {/* SVG 3D Crystal Glass Rings */}
          <svg
            className="w-72 h-72 md:w-96 md:h-96 drop-shadow-[0_24px_45px_rgba(0,0,0,0.07)] transition-transform duration-700 hover:scale-105"
            viewBox="0 0 360 360"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="crystalEdge1" x1="60" y1="60" x2="300" y2="300" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="0.25" stopColor="#cbd5e1" stopOpacity="0.6" />
                <stop offset="0.5" stopColor="#94a3b8" stopOpacity="0.3" />
                <stop offset="0.75" stopColor="#e2e8f0" stopOpacity="0.7" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="crystalBody1" x1="40" y1="80" x2="320" y2="280" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffffff" stopOpacity="0.7" />
                <stop offset="0.35" stopColor="#e2e8f0" stopOpacity="0.35" />
                <stop offset="0.7" stopColor="#cbd5e1" stopOpacity="0.15" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.6" />
              </linearGradient>

              <linearGradient id="crystalEdge2" x1="300" y1="80" x2="60" y2="300" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="0.3" stopColor="#94a3b8" stopOpacity="0.5" />
                <stop offset="0.7" stopColor="#cbd5e1" stopOpacity="0.6" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.85" />
              </linearGradient>

              <filter id="glassRefraction" x="-20" y="-20" width="400" height="400" filterUnits="userSpaceOnUse">
                <feGaussianBlur stdDeviation="1.8" />
              </filter>
            </defs>

            {/* Subtle Cast Shadow */}
            <ellipse cx="180" cy="305" rx="100" ry="18" fill="rgba(0,0,0,0.04)" filter="url(#glassRefraction)" />

            {/* Ring 1 (Tilted Oval Left) */}
            <ellipse
              cx="180"
              cy="180"
              rx="125"
              ry="62"
              transform="rotate(-28 180 180)"
              stroke="url(#crystalEdge1)"
              strokeWidth="3"
              fill="none"
            />
            <ellipse
              cx="180"
              cy="180"
              rx="120"
              ry="57"
              transform="rotate(-28 180 180)"
              stroke="url(#crystalBody1)"
              strokeWidth="16"
              fill="none"
              opacity="0.85"
              filter="url(#glassRefraction)"
            />

            {/* Ring 2 (Intersecting Ring Right) */}
            <ellipse
              cx="175"
              cy="180"
              rx="120"
              ry="58"
              transform="rotate(32 175 180)"
              stroke="url(#crystalEdge2)"
              strokeWidth="3"
              fill="none"
            />
            <ellipse
              cx="175"
              cy="180"
              rx="115"
              ry="53"
              transform="rotate(32 175 180)"
              stroke="url(#crystalBody1)"
              strokeWidth="14"
              fill="none"
              opacity="0.9"
              filter="url(#glassRefraction)"
            />

            {/* Inner Ring (Focus core) */}
            <circle cx="180" cy="180" r="48" stroke="url(#crystalEdge1)" strokeWidth="2" fill="none" opacity="0.5" />
            <circle cx="180" cy="180" r="44" stroke="#ffffff" strokeWidth="6" fill="none" opacity="0.6" filter="url(#glassRefraction)" />
          </svg>
        </div>

        {/* Headline & Subtitle (Apple Store typography) */}
        <div className="space-y-2 max-w-lg">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
            TKC Tech Quản Trị
          </h1>
          <p className="text-sm sm:text-base text-slate-500 font-normal leading-relaxed">
            Hệ thống quản lý bán điện thoại, dịch vụ sửa chữa và bảo hành chuyên nghiệp.
          </p>
        </div>
      </div>

      {/* Right Column: Soft Gray Canvas (#f5f5f7) Centering Floating Card */}
      <div className="w-full lg:w-1/2 min-h-[600px] lg:min-h-screen bg-[#f5f5f7] flex items-center justify-center p-6 md:p-12">
        <div className="bg-white rounded-[2rem] shadow-[0_12px_40px_rgba(0,0,0,0.06)] border border-black/[0.04] p-8 sm:p-10 max-w-[420px] w-full transition-all">
          {/* Segment Toggle: Credentials | QR Login */}
          <div className="p-1 bg-[#e8e8ed] rounded-full flex items-center mb-6 shadow-inner">
            <button
              type="button"
              onClick={() => setActiveTab('credentials')}
              className={`flex-1 py-2 text-xs font-semibold rounded-full transition-all duration-300 cursor-pointer ${
                activeTab === 'credentials'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tài khoản
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('qr')}
              className={`flex-1 py-2 text-xs font-semibold rounded-full transition-all duration-300 cursor-pointer ${
                activeTab === 'qr'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mã QR
            </button>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200/80 rounded-2xl text-rose-700 text-xs font-medium flex items-start space-x-2 mb-4 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'credentials' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username / Email field */}
              <div>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError(null);
                    }}
                    placeholder="Tên tài khoản (admin1, admin2, admin3)"
                    required
                    className="w-full pl-10 pr-4 py-3 bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                  />
                </div>
              </div>

              {/* Password field with Forgot Password & Show/Hide Eye */}
              <div>
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-xs font-medium text-slate-700">Mật khẩu</span>
                  <button
                    type="button"
                    onClick={() => alert('Vui lòng liên hệ quản trị viên để được đặt lại mật khẩu.')}
                    className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="••••••••"
                    required
                    className="w-full pl-4 pr-10 py-3 bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Sign In Primary Pill Button (Apple Store blue) */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold rounded-full shadow-md shadow-blue-500/15 cursor-pointer transition-all active:scale-[0.99] disabled:opacity-50 mt-2"
              >
                {loading ? 'Đang xác thực...' : 'Đăng nhập vào hệ thống'}
              </button>

              {/* Quick Fill Demo Helper Pills */}
              <div className="flex items-center justify-center space-x-1.5 pt-1 text-[11px] text-slate-400">
                <span>Chọn tài khoản:</span>
                <button
                  type="button"
                  onClick={() => handleQuickFill('admin1', 'TkcTech@Admin1_2026')}
                  className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer transition"
                >
                  admin1
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('admin2', 'TkcTech@Admin2_2026')}
                  className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer transition"
                >
                  admin2
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('admin3', 'TkcTech@Admin3_2026')}
                  className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer transition"
                >
                  admin3
                </button>
              </div>

              {/* Bottom Quick Scan Card */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/60">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-0.5 shadow-2xs">
                    <QrCode className="w-6 h-6 text-slate-800" />
                  </div>
                  <div className="text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-900">3 Quản trị viên</span> — Quyền ngang nhau, nhật ký minh bạch
                  </div>
                </div>
              </div>
            </form>
          ) : (
            /* QR Login Mode */
            <div className="flex flex-col items-center justify-center py-4 space-y-4 text-center">
              <div className="relative p-4 bg-white rounded-2xl border border-slate-200 shadow-md">
                <div className="w-48 h-48 bg-slate-50 flex items-center justify-center rounded-xl overflow-hidden relative">
                  <QrCode className="w-40 h-40 text-slate-900" />
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-blue-500 shadow-[0_0_8px_#3b82f6] animate-bounce"></div>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800">Quét mã bằng ứng dụng di động</p>
                <p className="text-[11px] text-slate-400 max-w-xs">
                  Mở máy ảnh di động quét mã QR để xác thực và truy cập vào giao diện quản trị cửa hàng.
                </p>
              </div>
              <div className="flex items-center space-x-2 text-[11px] text-emerald-600 font-semibold bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200/60">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mã QR có hiệu lực trong 60 giây</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
