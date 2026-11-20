import React, { useState } from 'react';
import {
  User,
  AlertCircle,
  Eye,
  EyeOff,
  QrCode,
  Box,
  KeyRound,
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

        {/* Headline & Subtitle (Image 6 typography) */}
        <div className="space-y-2 max-w-lg">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
            Intelligence, Refined.
          </h1>
          <p className="text-sm sm:text-base text-slate-500 font-normal leading-relaxed">
            Secure enterprise access for next-generation insights.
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
              Credentials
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
              QR Login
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
                    placeholder="Email address"
                    required
                    className="w-full pl-10 pr-4 py-3 bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                  />
                </div>
              </div>

              {/* Password field with Forgot Password & Show/Hide Eye */}
              <div>
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-xs font-medium text-slate-700">Password</span>
                  <button
                    type="button"
                    onClick={() => alert('Vui lòng liên hệ người quản trị chính để cấp lại mật khẩu.')}
                    className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Forgot password?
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
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>

              {/* Quick Fill Demo Helper Pills */}
              <div className="flex items-center justify-center space-x-1.5 pt-1 text-[11px] text-slate-400">
                <span>Chọn nhanh:</span>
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

              {/* Or Continue With divider */}
              <div className="relative my-4 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-100"></div>
                </div>
                <span className="relative px-3 bg-white text-[11px] text-slate-400 font-medium">
                  or continue with
                </span>
              </div>

              {/* Social Login Buttons: Apple, Google, SSO */}
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => alert('Đăng nhập bằng Apple ID')}
                  className="flex items-center justify-center py-2.5 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-slate-700 transition cursor-pointer shadow-2xs"
                  title="Sign in with Apple"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 170 170">
                    <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.58-7.77-11.65-14.18-6.1-9.67-10.9-20.9-14.4-33.68-3.5-12.78-5.25-25.04-5.25-36.78 0-16.71 4.54-30.82 13.62-42.33 9.08-11.51 20.35-17.39 33.82-17.65 4.8 0 10.3 1.25 16.5 3.75 6.2 2.5 10.3 3.87 12.3 4.12 1.57-.25 5.76-1.63 12.56-4.12 6.8-2.5 12.06-3.69 15.78-3.57 11.25.63 20.59 4.67 28.02 12.13 7.43 7.46 12.57 16.63 15.42 27.5-9.93 5.96-15.02 14.3-15.27 25.02-.25 8.78 3.12 16.42 10.12 22.92 7 6.5 15.42 10.19 25.26 11.07-2.12 6.55-4.7 13.11-7.75 19.68zM119.22 31.81c0-7.38 2.65-14.32 7.95-20.82 5.3-6.5 11.83-10.5 19.59-12 0 .88.06 1.75.06 2.62 0 7.25-2.67 14.12-8.01 20.62-5.34 6.5-11.87 10.37-19.59 11.62-.12-.62-.18-1.3-.18-2.04z" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => alert('Đăng nhập bằng Google Workspace')}
                  className="flex items-center justify-center py-2.5 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-slate-700 transition cursor-pointer shadow-2xs"
                  title="Sign in with Google"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => alert('SAML 2.0 / Enterprise SSO')}
                  className="flex items-center justify-center py-2.5 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-slate-700 text-xs font-semibold transition cursor-pointer shadow-2xs"
                  title="Enterprise SSO"
                >
                  <KeyRound className="w-3.5 h-3.5 mr-1 text-slate-500" />
                  SSO
                </button>
              </div>

              {/* Bottom Quick Scan Card (Image 6 exact replica) */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/60">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-0.5 shadow-2xs">
                    <QrCode className="w-6 h-6 text-slate-800" />
                  </div>
                  <div className="text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-900">Quick Scan Login</span> — Scan to authorize instantly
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
                  {/* Animated laser scanning line */}
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-blue-500 shadow-[0_0_8px_#3b82f6] animate-bounce"></div>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800">Scan via Authenticator App</p>
                <p className="text-[11px] text-slate-400 max-w-xs">
                  Mở ứng dụng xác thực trên di động hoặc camera để đăng nhập vào trang quản trị ngay lập tức.
                </p>
              </div>
              <div className="flex items-center space-x-2 text-[11px] text-emerald-600 font-semibold bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200/60">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mã QR có hiệu lực trong 59 giây</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
