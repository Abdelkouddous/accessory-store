import { ArrowLeft, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useI18n } from '../../i18n';
import LanguageSwitcher from '../LanguageSwitcher';
import { buttonClass, ErrorBox, errorText } from './ui';

interface Props {
  onLogin: (email: string, password: string) => Promise<void>;
  onBackToStore: () => void;
  notice?: string; // e.g. "session expired"
}

/** Email + password login (replaces the PIN). Nothing else renders or loads before login. */
export default function LoginForm({ onLogin, onBackToStore, notice }: Props) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError(errorText(err));
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 outline-none text-sm';
  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-center items-center p-4">
      <div className="max-w-md w-full bg-slate-800 p-8 rounded-3xl shadow-2xl border border-slate-700/50 space-y-8 relative">
        <button type="button" onClick={onBackToStore} className="absolute top-6 left-6 text-slate-400 hover:text-white flex items-center gap-1 text-xs font-semibold">
          <ArrowLeft size={16} aria-hidden="true" /> {t.admin.store}
        </button>
        <div className="absolute top-4 right-4"><LanguageSwitcher dark /></div>
        <div className="space-y-3 text-center">
          <div className="w-16 h-16 bg-indigo-600/10 text-indigo-400 rounded-2xl flex items-center justify-center mx-auto border border-indigo-500/20">
            <KeyRound size={30} aria-hidden="true" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white">{t.admin.login.title}</h1>
          <p className="text-xs text-slate-400">{t.admin.login.text}</p>
        </div>
        {notice && <p role="status" className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-semibold">{notice}</p>}
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="text-xs font-bold text-slate-300">{t.admin.login.email}</label>
            <input id="admin-email" type="email" dir="ltr" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="text-xs font-bold text-slate-300">{t.admin.login.password}</label>
            <input id="admin-password" type="password" dir="ltr" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
          </div>
          <ErrorBox message={error} />
          <button type="submit" disabled={busy} className={`${buttonClass} w-full py-3`}>
            {busy ? t.admin.login.submitting : t.admin.login.submit}
          </button>
        </form>
      </div>
    </div>
  );
}
