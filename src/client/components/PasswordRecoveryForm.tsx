import { useState, type FormEvent } from 'react';
import { usePreferences } from '../i18n/preferences';

interface Props {
  username: string;
  onUsernameChange: (value: string) => void;
  onBack: () => void;
  onSuccess: () => void;
}

export function PasswordRecoveryForm({ username, onUsernameChange, onBack, onSuccess }: Props) {
  const { tr } = usePreferences();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const messages: Record<string, string> = {
    mismatch: tr('Hai mật khẩu chưa khớp.', 'The passwords do not match.', '兩次輸入的密碼不同。'),
    invalid: tr('Tên tài khoản hoặc mã khôi phục chưa đúng, hoặc mã đã hết hạn.', 'The account or recovery code is incorrect, or the code has expired.', '帳號或復原碼不正確，或復原碼已過期。'),
    policy: tr('Chọn mật khẩu từ 8 đến 128 ký tự, tránh mật khẩu quá phổ biến.', 'Choose 8–128 characters and avoid common passwords.', '請使用 8 至 128 個字元，並避免常見密碼。'),
    limit: tr('Bạn đã thử nhiều lần. Vui lòng thử lại sau 15 phút.', 'Too many attempts. Try again in 15 minutes.', '嘗試次數過多，請在 15 分鐘後再試。'),
    unavailable: tr('Chưa thể kết nối dịch vụ khôi phục. Vui lòng thử lại.', 'Recovery is unavailable. Please try again.', '暫時無法連線，請稍後再試。'),
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (password !== repeat) { setIssue('mismatch'); return; }
    setIssue('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), code: code.trim(), newPassword: password }),
      });
      const data = await response.json();
      if (response.ok && data.success === true) { onSuccess(); return; }
      if (response.status === 429) setIssue('limit');
      else if (data.error === 'PASSWORD_POLICY') setIssue('policy');
      else if (data.error === 'INVALID_RECOVERY') setIssue('invalid');
      else setIssue('unavailable');
    } catch {
      setIssue('unavailable');
    } finally {
      setBusy(false);
    }
  }
  const field = 'block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:outline-blue-600';
  return (
    <form aria-labelledby="recovery-title" onSubmit={submit} onChange={() => setIssue('')} className="space-y-4 text-sm text-slate-800">
      <h2 id="recovery-title" className="text-xl font-bold">{tr('Đặt lại mật khẩu', 'Reset password', '重設密碼')}</h2>
      <p>{tr('Xin mã khôi phục từ người quản lý tài khoản Cloudflare của cửa hàng. Mỗi mã dùng được một lần trong 15 phút.', 'Ask the store’s Cloudflare account manager for a recovery code. Each code is valid once for 15 minutes.', '請向門市 Cloudflare 帳號管理員索取復原碼，限 15 分鐘內使用一次。')}</p>
      <label className="block">{tr('Tên đăng nhập', 'Username', '帳號')}
        <input autoFocus className={field} required autoComplete="username" value={username} onChange={e => onUsernameChange(e.target.value)} />
      </label>
      <label className="block">{tr('Mã khôi phục', 'Recovery code', '復原碼')}
        <input className={field} required autoCapitalize="none" autoComplete="one-time-code" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} />
      </label>
      <label className="block">{tr('Mật khẩu mới', 'New password', '新密碼')}
        <input className={field} type="password" required autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      <label className="block">{tr('Nhập lại mật khẩu mới', 'Confirm new password', '確認新密碼')}
        <input className={field} type="password" required autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} />
      </label>
      {issue && <p className="text-rose-700" role="alert">{messages[issue]}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-full bg-blue-700 py-3 font-semibold text-white disabled:opacity-50">
        {busy ? tr('Đang lưu…', 'Saving…', '儲存中…') : tr('Lưu mật khẩu mới', 'Save new password', '儲存新密碼')}
      </button>
      <button type="button" disabled={busy} className="w-full py-2 text-blue-700 underline" onClick={onBack}>{tr('Quay lại đăng nhập', 'Back to sign in', '返回登入')}</button>
    </form>
  );
}
