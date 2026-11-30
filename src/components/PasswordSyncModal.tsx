import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { auth } from '../firebase';

interface Props {
  open: boolean;
  user: User | null;
  emailVerified: boolean;
  onClose: () => void;
  onVerifiedRefresh: () => Promise<boolean>;
}

const FIREBASE_PROVIDERS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0267596840/authentication/providers';

export function PasswordSyncModal({
  open,
  user,
  emailVerified,
  onClose,
  onVerifiedRefresh,
}: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('hiendoanvan25@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [needsConsoleEnable, setNeedsConsoleEnable] = useState(false);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) return;

    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsConsoleEnable(false);

    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          setInfoMsg(
            `Đã tạo tài khoản và gửi email xác nhận tới ${cleanEmail}. Hãy bấm link xác nhận trong hộp thư 1 lần để kích hoạt đồng bộ.`
          );
        }
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        if (cred.user.emailVerified) {
          onClose();
        } else {
          setInfoMsg(
            `Email ${cleanEmail} chưa được xác nhận. Hãy bấm link xác nhận trong hộp thư (hoặc bấm Gửi lại email xác nhận).`
          );
        }
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setNeedsConsoleEnable(true);
        setErrorMsg(
          'Tính năng đăng nhập bằng Email/Mật khẩu chưa được bật trong Firebase Console của dự án.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setMode('login');
        setErrorMsg(
          'Email này đã được tạo mật khẩu trước đó. Mình đã chuyển sang tab "Đã có mật khẩu" — bạn hãy nhập mật khẩu để đăng nhập.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('Email hoặc mật khẩu chưa đúng. Nếu chưa tạo lần nào, hãy chọn tab "Tạo mật khẩu mới".');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Mật khẩu phải có ít nhất 6 ký tự.');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('Địa chỉ email không hợp lệ.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Bạn thao tác quá nhanh. Vui lòng đợi vài phút rồi thử lại.');
      } else {
        setErrorMsg('Chưa thể kết nối tài khoản. Vui lòng kiểm tra mạng và thử lại.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendEmailVerification(user);
      setInfoMsg(`Đã gửi lại email xác nhận tới ${user.email}. Nhớ kiểm tra cả mục Thư rác/Spam.`);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/too-many-requests') {
        setErrorMsg('Bạn vừa yêu cầu gửi lại email. Vui lòng đợi 1–2 phút trước khi gửi lại.');
      } else {
        setErrorMsg('Không thể gửi lại email xác nhận lúc này.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const ok = await onVerifiedRefresh();
      if (ok) {
        onClose();
      } else {
        setErrorMsg(
          'Hệ thống vẫn chưa thấy bạn bấm link xác nhận trong email. Hãy mở Gmail bấm vào link xác nhận rồi bấm lại nút này.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Nhập email trước khi gửi yêu cầu đặt lại mật khẩu.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(`Đã gửi link đặt lại mật khẩu tới ${cleanEmail}.`);
    } catch {
      setErrorMsg('Không thể gửi email đặt lại mật khẩu. Hãy kiểm tra lại địa chỉ email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-blue-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 truncate">
              Đồng bộ tự động bằng Mật khẩu
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {user && emailVerified ? (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5">
                <p className="text-sm font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  Đang tự động đồng bộ PC ↔ Điện thoại
                </p>
                <p className="text-xs text-emerald-800">
                  Tài khoản: <strong>{user.email}</strong>
                </p>
                <p className="text-xs text-emerald-700 leading-relaxed pt-1">
                  Mọi khách hàng, prompt và doanh thu bạn nhập trên máy tính sẽ tự động cập nhật sang điện thoại (và ngược lại) mà không cần bấm đồng bộ thủ công.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất khỏi máy này
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : user && !emailVerified ? (
            <div className="space-y-4">
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                <p className="text-sm font-semibold text-amber-950 flex items-center gap-2">
                  <MailCheck className="w-4 h-4 text-amber-700 shrink-0" />
                  Xác nhận email 1 lần để bảo mật dữ liệu
                </p>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Mở hộp thư <strong>{user.email}</strong>, bấm vào đường link xác nhận từ Firebase (kiểm tra cả Spam nếu chưa thấy), sau đó bấm nút bên dưới.
                </p>
              </div>

              {infoMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                  {infoMsg}
                </div>
              )}
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckVerified}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                  Tôi đã bấm link xác nhận
                </button>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResendVerification}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-4 cursor-pointer"
                  >
                    Gửi lại email xác nhận
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => signOut(auth)}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Đổi email khác
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Nhập cùng một <strong>Email &amp; Mật khẩu</strong> đúng 1 lần trên máy tính và 1 lần trên điện thoại. Toàn bộ dữ liệu đã nhập trên máy tính sẽ tự động đồng bộ lên Cloud và cập nhật tức thì sang điện thoại.
              </p>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tạo mật khẩu mới
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đã có mật khẩu
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email của bạn
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="hiendoanvan25@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {mode === 'register' ? 'Đặt mật khẩu (từ 6 ký tự)' : 'Mật khẩu'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="p-2 text-slate-400 hover:text-slate-700 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {infoMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                  {infoMsg}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 space-y-2">
                  <p>{errorMsg}</p>
                  {needsConsoleEnable && (
                    <div className="pt-1 text-slate-700 space-y-1 border-t border-red-200">
                      <p className="font-semibold text-slate-900">Cách bật trong 30 giây:</p>
                      <ol className="list-decimal list-inside space-y-0.5">
                        <li>Mở trang Firebase Sign-in Providers:</li>
                      </ol>
                      <p className="font-mono text-[11px] break-all bg-white p-2 rounded border border-red-200 select-all">
                        {FIREBASE_PROVIDERS_URL}
                      </p>
                      <p>
                        2. Bấm <strong>Add new provider</strong> → chọn <strong>Email/Password</strong> → gạt bật <strong>Enable</strong> → bấm <strong>Save</strong> rồi thử lại.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy
                  ? 'Đang xử lý...'
                  : mode === 'register'
                  ? 'Tạo mật khẩu & Bật đồng bộ'
                  : 'Đăng nhập & Đồng bộ ngay'}
              </button>

              {mode === 'login' && (
                <div className="text-center">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetPassword}
                    className="text-xs text-slate-500 hover:text-blue-700 underline underline-offset-4 cursor-pointer"
                  >
                    Quên mật khẩu? Gửi link đặt lại qua email
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
