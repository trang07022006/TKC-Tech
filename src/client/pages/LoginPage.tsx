import React, { useRef, useState } from 'react';
import { PasswordRecoveryForm } from '../components/PasswordRecoveryForm';
import { ThemeLangSwitcher } from '../components/ThemeLangSwitcher';
import { usePreferences } from '../i18n/preferences';
import {
  User,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (user: any, token: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { tr } = usePreferences();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const forgotButton = useRef<HTMLButtonElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const messages: Record<string, string> = {
    invalid: tr('Tên đăng nhập hoặc mật khẩu chưa đúng.', 'Incorrect username or password.', '帳號或密碼不正確。'),
    limit: tr('Bạn đã thử nhiều lần. Vui lòng thử lại sau 15 phút.', 'Too many attempts. Try again in 15 minutes.', '嘗試次數過多，請在 15 分鐘後再試。'),
    unavailable: tr('Chưa thể kết nối dịch vụ đăng nhập. Vui lòng thử lại.', 'Sign-in is unavailable. Please try again.', '暫時無法登入，請稍後再試。'),
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 || String(data.error).startsWith('RATE_LIMITED')) setError('limit');
        else if ([400, 401, 403].includes(res.status)) setError('invalid');
        else setError('unavailable');
        return;
      }

      onLoginSuccess(data.user, data.csrfToken || '');
    } catch {
      setError('unavailable');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row font-sans antialiased tkc-bg-obsidian relative overflow-hidden">
      <div className="fixed top-4 right-4 z-30">
        <ThemeLangSwitcher />
      </div>

      {/* Left Column: Full-Bleed Titanium Showcase Text & Customer Quick Portals */}
      <div
        className="w-full lg:w-1/2 min-h-[300px] lg:min-h-screen flex flex-col justify-between relative z-10"
        style={{ color: '#f8fafc' }}
      >
        {/* Top Brand Mark */}
        <div className="p-6 sm:p-10 lg:px-12 lg:pt-10 flex items-center space-x-3 relative z-10">
          <img
            src="/favicon.svg?v=2"
            alt="TKC Tech"
            className="w-10 h-10 rounded-xl shadow-md ring-1 ring-white/15"
          />
          <div>
            <span className="text-lg font-bold tracking-tight block leading-none" style={{ color: '#ffffff' }}>
              TKC Tech
            </span>
            <span className="text-[11px] tracking-wide" style={{ color: 'rgba(226, 232, 240, 0.78)' }}>
              {tr('iPhone • Sửa chữa • Bảo hành', 'iPhone • Repair • Warranty', 'iPhone • 維修 • 保固')}
            </span>
          </div>
        </div>

        {/* Spacer preserving unobstructed center for the full-bleed Titanium background */}
        <div className="min-h-[140px] sm:min-h-[200px] flex-1" aria-hidden="true" />

        {/* Bottom Description & Customer Quick Portals */}
        <div
          className="p-6 sm:p-10 lg:px-12 lg:pb-10 space-y-3 relative z-10"
          style={{
            background: 'linear-gradient(to top, rgba(10,11,13,0.88) 0%, rgba(10,11,13,0.45) 70%, transparent 100%)',
          }}
        >
          <div className="max-w-lg space-y-3">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight" style={{ color: '#ffffff' }}>
              {tr('Hệ thống Quản trị TKC Tech', 'TKC Tech Operations Portal', 'TKC Tech 門市管理系統')}
            </h1>
            <p className="text-xs sm:text-sm font-normal leading-relaxed" style={{ color: 'rgba(226, 232, 240, 0.86)' }}>
              {tr(
                'Quản lý bán điện thoại, kho IMEI, dịch vụ sửa chữa và bảo hành điện tử minh bạch.',
                'Unified management for mobile retail, IMEI inventory, repair service, and electronic warranty.',
                '整合手機銷售、IMEI 庫存、維修服務與透明電子保固管理。'
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <a
                href="/bao-hanh"
                className="px-3.5 py-1.5 rounded-full font-medium transition hover:opacity-90 backdrop-blur-md"
                style={{
                  background: 'rgba(255, 255, 255, 0.14)',
                  color: '#f8fafc',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                }}
              >
                {tr('Tra cứu bảo hành', 'Warranty Lookup', '保固查詢')}
              </a>
              <a
                href="/track/repair"
                className="px-3.5 py-1.5 rounded-full font-medium transition hover:opacity-90 backdrop-blur-md"
                style={{
                  background: 'rgba(255, 255, 255, 0.14)',
                  color: '#f8fafc',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                }}
              >
                {tr('Theo dõi sửa chữa', 'Repair Tracking', '維修進度')}
              </a>
              <a
                href="/chinh-sach"
                className="px-3.5 py-1.5 rounded-full font-medium transition hover:opacity-90 backdrop-blur-md"
                style={{
                  background: 'rgba(0, 113, 227, 0.3)',
                  color: '#bfdbfe',
                  border: '1px solid rgba(96, 165, 250, 0.38)',
                }}
              >
                {tr('Chính sách cửa hàng', 'Store Policy', '門市條款')}
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Floating Frosted Sign-In Card directly over Full-Bleed Background */}
      <div className="w-full lg:w-1/2 min-h-[480px] lg:min-h-screen flex items-center justify-center p-6 md:p-12 relative z-10">
        <div className="bg-white/95 backdrop-blur-xl rounded-[2rem] shadow-[0_20px_60px_rgba(0,0,0,0.38)] border border-white/40 p-8 sm:p-10 max-w-[420px] w-full transition-all">
          {recovering ? (
            <PasswordRecoveryForm username={username} onUsernameChange={setUsername}
              onBack={() => { setRecovering(false); requestAnimationFrame(() => forgotButton.current?.focus()); }}
              onSuccess={() => {
                setRecovering(false);
                setResetDone(true);
                requestAnimationFrame(() => passwordInput.current?.focus());
              }} />
          ) : <>
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              {tr('Đăng nhập quản trị', 'Admin Sign In', '管理員登入')}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Sử dụng tài khoản quản trị viên được cấp để truy cập hệ thống.',
                'Sign in with your assigned administrator credentials.',
                '請使用配發的管理員帳號登入系統。'
              )}
            </p>
          </div>

          {resetDone && <p role="status" className="mb-4 text-sm text-emerald-700">{tr('Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.', 'Password reset. Sign in with your new password.', '密碼已重設，請使用新密碼登入。')}</p>}
          {error && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200/80 rounded-2xl text-rose-700 text-sm font-medium flex items-start space-x-2 mb-4">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{messages[error]}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username field */}
            <div>
              <label htmlFor="login-username" className="block mb-1.5 px-1 text-sm font-medium text-slate-700">{tr('Tên đăng nhập', 'Username', '帳號')}</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  id="login-username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder={tr('Nhập tên tài khoản quản trị', 'Enter admin username', '輸入管理員帳號')}
                  required
                  className="w-full pl-10 pr-4 py-3 bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200/90 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                />
              </div>
            </div>

            {/* Password field */}
            <div>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <label htmlFor="login-password" className="text-sm font-medium text-slate-700">{tr('Mật khẩu', 'Password', '密碼')}</label>
                <button
                  type="button"
                  ref={forgotButton}
                  disabled={loading}
                  onClick={() => { setPassword(''); setShowPassword(false); setError(null); setResetDone(false); setRecovering(true); }}
                  className="min-h-11 px-1 text-sm font-medium text-blue-700 underline underline-offset-2 cursor-pointer"
                >
                  {tr('Quên mật khẩu?', 'Forgot password?', '忘記密碼？')}
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  ref={passwordInput}
                  id="login-password"
                  autoComplete="current-password"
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
                  aria-label={showPassword ? tr('Ẩn mật khẩu', 'Hide password', '隱藏密碼') : tr('Hiện mật khẩu', 'Show password', '顯示密碼')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Sign In Primary Pill Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold rounded-full shadow-md shadow-blue-500/15 cursor-pointer transition-all active:scale-[0.99] disabled:opacity-50 mt-2"
            >
              {loading
                ? tr('Đang xác thực...', 'Signing in...', '驗證中...')
                : tr('Đăng nhập vào hệ thống', 'Sign in to dashboard', '登入系統')}
            </button>
          </form>
          </>}
        </div>
      </div>
    </div>
  );
};
