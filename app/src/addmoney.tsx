// Add money: the amount, then a full payment page.
//
// The page opens as soon as the customer taps PAY NOW. The admin picks in Main Settings what it
// shows — only the QR code, or only a button that opens a UPI app. Neither can confirm a payment,
// so opening the QR page or tapping the pay button files a fund request: the admin checks their
// bank and approving it credits the wallet. No UTR or payer details are asked for.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Download, IndianRupee, QrCode, ShieldCheck, TrendingUp, X } from 'lucide-react';
import { PageHeader } from './screens';
import { useAppData } from './appdata';
import { api } from './api';
import { amountText, paymentRef, upiLink } from './upi';
import { recentTopUps } from './recentTopups';
import './topups.css';

const QUICK = [300, 500, 1000, 2000];

export function AddMoneyScreen({ balance, onBack }: { balance: number; onBack: () => void }) {
  const { settings } = useAppData();
  const dbUpi = settings.upi;
  const trust = settings.trust ?? { title: '', items: [] };
  const [amount, setAmount] = useState('');
  const [stage, setStage] = useState<'amount' | 'pay'>('amount');
  const [ref, setRef] = useState(paymentRef);
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // One fund request per payment page: opening it (QR) or tapping pay (UPI) files it once.
  const asked = useRef(false);
  // One pair per minute, walking a fixed shuffle of the whole name pool and then starting over.
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const id = setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 1000);
    return () => clearInterval(id);
  }, []);
  const topUps = useMemo(() => recentTopUps(), [minute]);

  const amt = Math.round(Number(amount) || 0);
  const min = dbUpi.minDeposit || 1;
  const ready = amt >= min;
  const pay = { vpa: dbUpi.vpa, name: dbUpi.name, amount: amt, note: dbUpi.note, txnRef: ref };

  // Sends the fund request the admin works from: who paid (name, phone from the login), how much,
  // and their wallet balance. The reference stays '-' — the admin matches it in their own bank.
  const fileRequest = async () => {
    if (asked.current) return;
    asked.current = true;
    try {
      await api('POST', '/payments/upi', { amount: amt });
      setNotice(`Request sent. ₹${amt} will be added to your wallet once the admin checks the payment.`);
    } catch (err) {
      asked.current = false;
      setError((err as Error).message);
    }
  };

  // The UPI app can only be opened from a tap, so the request is filed first and the app follows.
  const payWithUpi = async (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const href = e.currentTarget.href;
    await fileRequest();
    window.location.href = href;
  };

  // The QR carries the exact amount the customer typed, so it is built for each payment.
  useEffect(() => {
    if (stage !== 'pay' || dbUpi.type !== 'qr' || !ready) { setQr(''); return; }
    let alive = true;
    (async () => {
      try {
        const mod = (await import('qrcode')) as unknown as {
          toDataURL?: (text: string, opts?: unknown) => Promise<string>;
          default?: { toDataURL: (text: string, opts?: unknown) => Promise<string> };
        };
        const toDataURL = mod.toDataURL ?? mod.default?.toDataURL;
        if (!toDataURL) return;
        const url = await toDataURL(upiLink(pay, 'any'), { width: 520, margin: 1 });
        if (alive) setQr(url);
      } catch {
        if (alive) setQr('');
      }
    })();
    return () => { alive = false; };
    // pay changes on every render; the values below are what the QR actually depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, dbUpi.type, ready, amt]);

  // A QR payment has nothing to tap, so opening the QR page is the claim itself.
  useEffect(() => {
    if (stage !== 'pay' || dbUpi.type !== 'qr' || !ready) return;
    void fileRequest();
    // fileRequest files once per payment page; these are the values it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, dbUpi.type, ready, amt]);

  const open = () => {
    setError('');
    setNotice('');
    asked.current = false;
    setRef(paymentRef());
    setStage('pay');
  };

  const downloadQr = () => {
    if (!qr) return;
    const a = document.createElement('a');
    a.href = qr;
    a.download = `UPI-QR-${amt}.png`;
    a.click();
  };

  return (
    <div className="phone sub money">
      <PageHeader title="ADD MONEY" onBack={onBack} right={<span className="ph-pill">₹{balance.toFixed(2)}</span>} />
      <div className="hub">
        <div className="balance-card">
          <span>Available Balance</span>
          <b>{amountText(balance)} <small>INR</small></b>
        </div>

        <div className="trust-card fee-strip">
          <div className="trust-head"><ShieldCheck size={14} />{trust.title}</div>
          <ul>
            {trust.items.map((t, i) => <li key={i}><span className="trust-ic"><ShieldCheck size={15} /></span>{t}</li>)}
          </ul>
        </div>

        <div className="topup-card">
          <span className="topup-head"><TrendingUp size={16} /> Recent top-ups</span>
          {topUps.map((t) => (
            <div className="topup-row" key={`${minute}-${t.name}`}>
              <span className="topup-avatar">{t.name[0]}</span>
              <b>{t.name}</b>
              <span className="topup-amt">₹{t.amount}+</span>
            </div>
          ))}
        </div>

        {!dbUpi.enabled ? (
          <div className="info-box">UPI payments are not set up yet. Please contact support.</div>
        ) : (
          <>
            <label className="field amount-field">
              <IndianRupee size={22} />
              <input
                type="number"
                inputMode="numeric"
                min={min}
                placeholder={`Enter Amount (min ₹${min})`}
                value={amount}
                onChange={(e) => { setError(''); setAmount(e.target.value); }}
              />
            </label>
            <div className="quick-row">
              {QUICK.map((q) => <button key={q} type="button" onClick={() => { setError(''); setAmount(String(q)); }}>₹{q}</button>)}
            </div>

            {amt > 0 && amt < min && <div className="pay-note warn">Minimum deposit is ₹{min}.</div>}

            <button type="button" className="auth-btn pay-proceed" disabled={!ready} onClick={open}>
              <ShieldCheck size={17} /> PAY NOW
            </button>
          </>
        )}

        {error && <div className="info-box bad">{error}</div>}
      </div>

      {stage === 'pay' && (
        <div className="pay-sheet" role="dialog" aria-modal="true" aria-label={dbUpi.type === 'qr' ? 'Scan QR to pay' : 'Pay with UPI'}>
          <div className="pay-sheet-card">
            <button type="button" className="pay-sheet-x" onClick={() => setStage('amount')} aria-label="Close">
              <X size={20} />
            </button>

            <div className="pay-brand">
              <span className="pay-brand-av"><ShieldCheck size={20} /></span>
              <div>
                <b>{dbUpi.name}</b>
                <small>Scan &amp; pay instantly</small>
              </div>
              <span className="pay-secure">SECURE</span>
            </div>

            {dbUpi.type === 'qr' ? (
              <>
                <h2>Scan QR to Pay</h2>
                <div className="pay-sheet-amt">Amount to pay: <b>{amountText(amt)}</b></div>
                <div className="pay-qr-wrap">
                  {qr
                    ? <img src={qr} alt={`UPI QR code to pay ${amountText(amt)}`} />
                    : <div className="qr-wait"><QrCode size={40} /><small>Preparing QR…</small></div>}
                </div>
                <button type="button" className="pay-dl" disabled={!qr} onClick={downloadQr}>
                  <Download size={16} /> Download QR
                </button>
                <div className="pay-note">
                  <QrCode size={14} />
                  <span>Scan with any UPI app. The amount {amountText(amt)} is already filled in.</span>
                </div>
              </>
            ) : (
              <>
                <h2>Pay with UPI</h2>
                <a className="auth-btn pay-primary" href={upiLink(pay, 'any')} onClick={payWithUpi}>PAY {amountText(amt)} WITH UPI</a>
                <a className="pay-alt" href={upiLink({ vpa: dbUpi.vpa, name: dbUpi.name }, 'any')} onClick={payWithUpi}>
                  Amount not filled in the app? <b>Open without amount</b> and type it yourself
                </a>
              </>
            )}

            {dbUpi.type === 'qr' && (
              <div className="pay-qr-box">
                <QrCode size={20} />
                <div>
                  <b>Pay through QR code</b>
                  <span>{amountText(amt)}</span>
                </div>
              </div>
            )}
            {error && <div className="info-box bad">{error}</div>}
            {notice && <div className="info-box ok">{notice}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
