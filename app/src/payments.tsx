// Add money lives in ./addmoney (the two-step UPI checkout); withdraw and history are here.
import { useEffect, useState, type FormEvent } from 'react';
import { IndianRupee, RotateCw } from 'lucide-react';
import { PageHeader } from './screens';
import { useAppData } from './appdata';
import { api, type MyPayments } from './api';
import { amountText, cleanVpa, isValidVpa } from './upi';

export { AddMoneyScreen } from './addmoney';

// The four ways a customer can be paid on UPI. 'upi' is a plain UPI ID; the three apps also
// accept the mobile number linked to that app.
type PayoutApp = 'upi' | 'phonepe' | 'gpay' | 'paytm';
const PAYOUT_APPS: { id: PayoutApp; label: string; hint: string }[] = [
  { id: 'upi', label: 'UPI ID', hint: 'Any UPI app' },
  { id: 'phonepe', label: 'PhonePe', hint: 'Number or UPI ID' },
  { id: 'gpay', label: 'Google Pay', hint: 'Number or UPI ID' },
  { id: 'paytm', label: 'Paytm', hint: 'Number or UPI ID' },
];
const appLabel = (id: PayoutApp) => PAYOUT_APPS.find((a) => a.id === id)?.label ?? 'UPI';
const payoutPlaceholder = (id: PayoutApp) => id === 'upi'
  ? 'Enter your UPI ID (name@bank)'
  : `Enter your ${appLabel(id)} number or UPI ID`;

const statusClass = (s: string) => (s === 'approved' || s === 'paid' ? 'ok' : s === 'rejected' ? 'bad' : 'wait');

export function WithdrawScreen({ balance, onBack }: { balance: number; onBack: () => void }) {
  const { settings, refreshMe } = useAppData();
  const upi = settings.upi;
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'upi' | 'bank'>('upi');
  const [app, setApp] = useState<PayoutApp | ''>('');
  const [handle, setHandle] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  const amt = Math.round(Number(amount) || 0);
  const min = upi.minWithdraw || 1;
  const payout = cleanVpa(handle);
  const isMobileNo = /^[6-9]\d{9}$/.test(payout);
  // A plain UPI ID must be name@bank. PhonePe / Google Pay / Paytm accept their mobile number too.
  const payoutOk = app !== '' && (app === 'upi' ? isValidVpa(payout) : isValidVpa(payout) || isMobileNo);
  const badPayout = app !== '' && payout.length > 0 && !payoutOk;
  const canSubmit = !busy && amt >= min && (method === 'upi'
    ? payoutOk
    : accountName.trim().length > 1 && /^\d{6,20}$/.test(accountNo) && /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(ifsc.trim()));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setDone('');
    setBusy(true);
    try {
      await api('POST', '/withdrawals', {
        amount: amt,
        method,
        ...(method === 'upi'
          ? { app, upi: payout }
          : { accountName: accountName.trim(), accountNo, ifsc: ifsc.trim().toUpperCase() }),
      });
      setDone(`Withdraw request sent. ${amountText(amt)} is on hold until the admin processes it.`);
      setAmount('');
      await refreshMe();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phone sub money">
      <PageHeader title="WITHDRAW" onBack={onBack} right={<span className="ph-pill">₹{balance.toFixed(2)}</span>} />
      <div className="hub">
        <div className="balance-card">
          <span>Available Balance</span>
          <b>{amountText(balance)} <small>INR</small></b>
        </div>

        <div className="pay-note">Minimum withdrawal is ₹{min}. The amount is held from your balance as soon as you submit.</div>

        <label className="field amount-field">
          <IndianRupee size={22} />
          <input
            type="number"
            inputMode="numeric"
            min={min}
            placeholder="Enter Amount"
            value={amount}
            onChange={(e) => { setError(''); setDone(''); setAmount(e.target.value); }}
          />
        </label>

        <div className="seg">
          <button type="button" className={method === 'upi' ? 'on lit' : ''} onClick={() => setMethod('upi')}>UPI</button>
          <button type="button" className={method === 'bank' ? 'on' : ''} onClick={() => setMethod('bank')}>Bank</button>
        </div>

        <form onSubmit={submit}>
          {method === 'upi' ? (
            <>
              <div className="payout-apps">
                {PAYOUT_APPS.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    className={`payout-app${app === a.id ? ' on' : ''}`}
                    onClick={() => { setError(''); setDone(''); setApp(a.id); }}
                  >
                    <b>{a.label}</b>
                    <small>{a.hint}</small>
                  </button>
                ))}
              </div>

              {app === ''
                ? <div className="pay-note">Choose how you want to receive the money.</div>
                : (
                  <label className="field">
                    <input
                      placeholder={payoutPlaceholder(app)}
                      value={handle}
                      autoCapitalize="none"
                      onChange={(e) => { setError(''); setDone(''); setHandle(e.target.value); }}
                    />
                  </label>
                )}

              {badPayout && (
                <div className="pay-note warn">
                  {app === 'upi'
                    ? 'That UPI ID does not look right. It should look like name@bank.'
                    : `Enter the 10-digit number linked to your ${appLabel(app)} account, or your ${appLabel(app)} UPI ID.`}
                </div>
              )}
            </>
          ) : (
            <>
              <label className="field">
                <input placeholder="Account holder name" value={accountName} onChange={(e) => { setError(''); setDone(''); setAccountName(e.target.value); }} />
              </label>
              <label className="field">
                <input placeholder="Account number" inputMode="numeric" value={accountNo} onChange={(e) => { setError(''); setDone(''); setAccountNo(e.target.value.replace(/\D/g, '')); }} />
              </label>
              <label className="field">
                <input placeholder="IFSC code (e.g. HDFC0001234)" value={ifsc} autoCapitalize="characters" onChange={(e) => { setError(''); setDone(''); setIfsc(e.target.value.toUpperCase()); }} />
              </label>
            </>
          )}

          {amt > 0 && amt < min && <div className="pay-note warn">Minimum withdrawal is ₹{min}.</div>}
          {amt > balance && <div className="pay-note warn">You only have ₹{balance}.</div>}

          <button className="auth-btn" disabled={!canSubmit || amt > balance}>
            {busy ? 'SUBMITTING…' : 'REQUEST WITHDRAWAL'}
          </button>
        </form>

        {error && <div className="info-box bad">{error}</div>}
        {done && <div className="info-box ok">{done}</div>}
      </div>
    </div>
  );
}

export function FundHistoryScreen({ kind, onBack }: { kind: 'deposit' | 'withdraw'; onBack: () => void }) {
  const [data, setData] = useState<MyPayments | null>(null);
  const [error, setError] = useState('');

  // Every request the customer made lives on the server, so the list is reloaded on open and
  // again whenever they come back to the app (for example after paying in their UPI app).
  const load = () => {
    setError('');
    api<MyPayments>('GET', '/payments/mine')
      .then(setData)
      .catch((e) => setError((e as Error).message));
  };
  useEffect(load, []);
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  const rows = !data ? [] : kind === 'deposit'
    ? data.deposits.map((d) => ({ id: d.id, amount: d.amount, date: d.date, status: d.status, note: `${d.utr && d.utr !== '-' ? `UTR ${d.utr}` : 'Add money request'}${d.payer ? ` · from ${d.payer}` : ''}${d.remark ? ` · ${d.remark}` : ''}` }))
    : data.withdrawals.map((w) => ({
      id: w.id, amount: w.amount, date: w.date, status: w.status,
      note: w.method === 'upi'
        ? `${(w.app ?? 'upi') === 'upi' ? 'UPI ID' : appLabel(w.app as PayoutApp)} ${w.upi ?? ''}`
        : `Bank ${w.accountNo ? `••${w.accountNo.slice(-4)}` : ''}`,
    }));

  return (
    <div className="phone sub money">
      <PageHeader
        title={kind === 'deposit' ? 'ADD FUND HISTORY' : 'WITHDRAW HISTORY'}
        onBack={onBack}
        right={<button className="icon-btn" aria-label="Refresh" onClick={load}><RotateCw size={20} /></button>}
      />
      <div className="hub">
        {error && <div className="info-box bad">{error}</div>}
        {!error && !data && <div className="pay-note">Loading…</div>}
        {data && rows.length === 0 && (
          <div className="empty"><h3>Nothing yet</h3><p>{kind === 'deposit' ? 'Your top-ups will appear here.' : 'Your withdrawal requests will appear here.'}</p></div>
        )}
        {rows.length > 0 && (
          <div className="hist-list">
            {rows.map((r) => (
              <div className="hist-row" key={r.id}>
                <div><b>{amountText(r.amount)}</b><small>{r.date}</small></div>
                <div className="hist-right">
                  <span className={`st ${statusClass(r.status)}`}>{r.status}</span>
                  <small>{r.note}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
