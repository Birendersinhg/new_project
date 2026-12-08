import { useEffect, useState, type ChangeEvent, type FormEvent, type InputHTMLAttributes } from 'react';
import { User, Phone, Lock, ArrowLeft } from 'lucide-react';
import type { LucideIcon } from './types';
import { api } from './api';
import { useT } from './i18n';
import { setTheme } from './theme';
import { MaintenanceScreen } from './maintenance';
import { cachedAppName } from './splash';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { icon: LucideIcon };

function Field({ icon: Icon, ...props }: FieldProps) {
  return (
    <label className="field">
      <Icon size={20} />
      <input {...props} />
    </label>
  );
}

type Mode = 'register' | 'login';
type Step = 'details' | 'password';

export default function Auth({ onAuthed }: { onAuthed: (token: string) => void }) {
  const t = useT();
  // The app name is set by the admin; /settings is public, so it can be shown before login.
  const [appName, setAppName] = useState(cachedAppName);
  const [maintenance, setMaintenance] = useState<{ on: boolean; message: string } | null>(null);
  const loadPublic = () => api<{ appName: string; maintenance?: { on: boolean; message: string }; theme?: Parameters<typeof setTheme>[0] }>('GET', '/settings')
    .then((s) => { if (s.appName) setAppName(s.appName); if (s.theme) setTheme(s.theme); setMaintenance(s.maintenance ?? null); })
    .catch(() => {});
  useEffect(() => { loadPublic(); }, []);
  const [mode, setMode] = useState<Mode>('register');
  const [step, setStep] = useState<Step>('details');
  const [form, setForm] = useState({ name: '', mobile: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onPop = () => setStep((s) => (s === 'password' ? 'details' : s));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const update = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => { setError(''); setForm({ ...form, [k]: e.target.value }); };
  const mobileOk = /^[6-9]\d{9}$/.test(form.mobile);

  const switchMode = (m: Mode) => { setMode(m); setStep('details'); setError(''); setForm({ ...form, password: '', confirm: '' }); };

  // Shows the server's error message instead of throwing.
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  // Name + mobile are checked by the server, then the password page opens (no OTP).
  const next = (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError(t('Please enter your name'));
    if (!mobileOk) return setError(t('Enter a valid 10-digit mobile number'));
    run(async () => {
      await api('POST', '/auth/start', { name: form.name.trim(), mobile: form.mobile });
      history.pushState({ i: 0 }, ''); // so the phone's Back button returns to name + mobile
      setStep('password');
    });
  };

  const createAccount = (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) return setError(t('Password must be at least 6 characters'));
    if (form.password !== form.confirm) return setError(t('Passwords do not match'));
    run(async () => {
      const r = await api<{ token: string }>('POST', '/auth/register', { name: form.name.trim(), mobile: form.mobile, password: form.password });
      onAuthed(r.token);
    });
  };

  const login = (e: FormEvent) => {
    e.preventDefault();
    if (!mobileOk) return setError(t('Enter a valid 10-digit mobile number'));
    run(async () => {
      const r = await api<{ token: string }>('POST', '/auth/login', { mobile: form.mobile, password: form.password });
      onAuthed(r.token);
    });
  };

  const titles: Record<'login' | Step, [string, string]> = {
    login: [t('Welcome Back'), t('Login to continue')],
    details: [t('Create Account'), t('Register with your name and mobile number')],
    password: [t('Set Password'), t('Choose a password for your account')],
  };
  const [title, sub] = mode === 'login' ? titles.login : titles[step];

  if (maintenance?.on) return <MaintenanceScreen message={maintenance.message} onRetry={loadPublic} />;

  return (
    <div className="phone auth">
      <div className="auth-hero">
        <h1>{appName}</h1>
      </div>

      <div className="auth-card">
        {mode === 'register' && step !== 'details' && (
          <button className="auth-back" onClick={() => { setError(''); history.back(); }}>
            <ArrowLeft size={20} /> {t('Back')}
          </button>
        )}
        <h2>{title}</h2>
        <p className="auth-sub">{sub}</p>

        {mode === 'login' && (
          <form onSubmit={login}>
            <Field icon={Phone} type="tel" inputMode="numeric" maxLength={10} placeholder={t('Mobile number')} value={form.mobile} onChange={update('mobile')} />
            <Field icon={Lock} type="password" placeholder={t('Password')} value={form.password} onChange={update('password')} />
            {error && <div className="auth-error">{error}</div>}
            <button className="auth-btn" disabled={busy}>{t('Login').toUpperCase()}</button>
          </form>
        )}

        {mode === 'register' && step === 'details' && (
          <form onSubmit={next}>
            <Field icon={User} type="text" placeholder={t('Enter your name')} value={form.name} onChange={update('name')} />
            <Field icon={Phone} type="tel" inputMode="numeric" maxLength={10} placeholder={t('Mobile number')} value={form.mobile} onChange={update('mobile')} />
            {error && <div className="auth-error">{error}</div>}
            <button className="auth-btn" disabled={busy}>{t('NEXT')}</button>
          </form>
        )}

        {mode === 'register' && step === 'password' && (
          <form onSubmit={createAccount}>
            <Field icon={Lock} type="password" placeholder={t('Password (min 6 characters)')} value={form.password} onChange={update('password')} />
            <Field icon={Lock} type="password" placeholder={t('Confirm password')} value={form.confirm} onChange={update('confirm')} />
            {error && <div className="auth-error">{error}</div>}
            <button className="auth-btn" disabled={busy}>{t('Create Account').toUpperCase()}</button>
          </form>
        )}

        <div className="auth-switch">
          {mode === 'register'
            ? <>{t('Already have an account?')} <button onClick={() => switchMode('login')}>{t('Login')}</button></>
            : <>{t('New here?')} <button onClick={() => switchMode('register')}>{t('Register')}</button></>}
        </div>
      </div>
    </div>
  );
}
