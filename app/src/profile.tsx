import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from './screens';
import { useAppData } from './appdata';
import { useT } from './i18n';
import { POLICY, POLICY_TITLE, POLICY_UPDATED } from './privacyText';

const EMAIL_KEY = 'profile_email';
const savedEmail = () => { try { return localStorage.getItem(EMAIL_KEY) ?? ''; } catch { return ''; } };

/** Name and mobile come from the account; the email is optional and only kept on this phone. */
export function ProfileScreen({ onBack }: { onBack: () => void }) {
  const { me } = useAppData();
  const t = useT();
  const [email, setEmail] = useState(savedEmail);
  const [saved, setSaved] = useState(false);
  const update = () => {
    try { localStorage.setItem(EMAIL_KEY, email.trim()); } catch { /* not persisted */ }
    setSaved(true);
  };
  return (
    <div className="phone sub">
      <PageHeader title="Profile" onBack={onBack} />
      <div className="profile-form">
        <label>{t('Name')}<input value={me.name} readOnly /></label>
        <label>{t('Email')}<input type="email" placeholder="info@example.com" value={email} onChange={(e) => { setSaved(false); setEmail(e.target.value); }} /></label>
        <label>{t('Mobile')}<input value={me.mobile} readOnly /></label>
        {saved && <div className="info-box">{t('Saved')}</div>}
        <button className="auth-btn" onClick={update}>{t('Update')}</button>
      </div>
    </div>
  );
}

export function PrivacyScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="phone policy-page">
      <header className="policy-bar">
        <button onClick={onBack} aria-label="Back"><ArrowLeft size={22} /></button>
        <h2>Privacy Policy</h2>
      </header>
      <article className="policy-card">
        <h1>Privacy Policy</h1>
        <p>{POLICY_TITLE}</p>
        <p>Privacy Policy</p>
        <p>{POLICY_UPDATED}</p>
        {POLICY.map(([kind, text], i) => {
          if (kind === 'h2') return <h2 key={i}>{text}</h2>;
          if (kind === 'h3') return <h3 key={i}>{text}</h3>;
          if (kind === 'li') return <p key={i} className="li">{text}</p>;
          return <p key={i}>{text}</p>;
        })}
      </article>
    </div>
  );
}
