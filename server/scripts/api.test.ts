// End-to-end API test on a fresh in-memory database.
process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';
process.env.ADMIN_EMAIL = 'admin@test.com';
process.env.ADMIN_PASSWORD = 'secret99';

const { server } = await import('../src/index.ts');
const { clock } = await import('../src/time.ts');
await new Promise<void>((r) => server.listen(0, r));
const port = (server.address() as { port: number }).port;

let fails = 0;
const check = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) fails++;
};

async function api(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() as any };
}

const at = (h: number, m = 0) => { clock.now = () => new Date(2026, 10, 19, h, m); };
at(9, 0);

// ---------- registration + login ----------
let r = await api('POST', '/api/auth/start', { name: 'Ravi', mobile: '9876543210' });
check('name + mobile accepted, no OTP involved', r.status === 200 && r.data.demoOtp === undefined && r.data.ticket === undefined);
check('the old OTP routes are gone', (await api('POST', '/api/auth/otp', { name: 'Ravi', mobile: '9876543210' })).status === 404 && (await api('POST', '/api/auth/verify', { mobile: '9876543210', otp: '123456' })).status === 404);
check('short name rejected', (await api('POST', '/api/auth/start', { name: 'R', mobile: '9876543210' })).status === 400);
check('bad mobile rejected', (await api('POST', '/api/auth/start', { name: 'Ravi', mobile: '12345' })).status === 400);
r = await api('POST', '/api/auth/register', { name: 'Ravi', mobile: '9876543210', password: '123' });
check('short password rejected', r.status === 400);
r = await api('POST', '/api/auth/register', { name: 'Ravi', mobile: '9876543210', password: 'pass1234' });
let user = r.data.token;
check('registered and logged in', r.status === 200 && !!user);
r = await api('POST', '/api/auth/register', { name: 'Ravi', mobile: '9876543210', password: 'pass1234' });
check('same number cannot register twice', r.status === 409);
r = await api('POST', '/api/auth/start', { name: 'Ravi', mobile: '+91 98765 43210' });
check('an existing number is told to login', r.status === 409);
r = await api('GET', '/api/me', undefined, user);
check('welcome bonus 5 credited', r.data.balance === 5 && r.data.name === 'Ravi');
r = await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'nope' });
check('wrong password rejected', r.status === 401);
r = await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'pass1234' });
check('login works', r.status === 200 && !!r.data.token);
user = r.data.token;

// ---------- admin ----------
r = await api('GET', '/api/admin/users');
check('admin routes need login', r.status === 401);
r = await api('GET', '/api/admin/users', undefined, user);
check('user token cannot use admin routes', r.status === 401);
r = await api('POST', '/api/admin/login', { email: 'admin@test.com', password: 'wrong' });
check('admin wrong password rejected', r.status === 401);
r = await api('POST', '/api/admin/login', { email: 'ADMIN@test.com', password: 'secret99' });
const adm = r.data.token;
check('admin login', r.status === 200 && !!adm);
// Fresh installs default to results-only (Play review); the suite needs the games on.
r = await api('GET', '/api/settings', undefined, user);
check('fresh install defaults to results-only mode', r.data.mode === 'results');
await api('PUT', '/api/admin/settings', { app_mode: 'gaming' }, adm);
r = await api('GET', '/api/admin/users', undefined, adm);
const uid = r.data[0].id;
check('admin sees registered user', r.data.length === 1 && r.data[0].mobile === '9876543210');

// ---------- markets ----------
r = await api('GET', '/api/markets');
const kalyan = r.data.find((m: any) => m.name === 'Kalyan');
check('38 markets, times in 12h', r.data.length === 38 && kalyan.open === '3:45 PM' && kalyan.close === '5:45 PM');
r = await api('POST', '/api/admin/markets', { name: 'Test Bazar', open: '10:00', close: '09:00' }, adm);
check('close before open rejected', r.status === 400);
r = await api('POST', '/api/admin/markets', { name: 'kalyan', open: '10:00', close: '11:00' }, adm);
check('duplicate game name rejected (any case)', r.status === 409);
r = await api('POST', '/api/admin/markets', { name: 'Test Bazar', open: '10:00', close: '11:00' }, adm);
const testId = r.data.id;
check('admin adds a game', r.status === 200 && !!testId);
r = await api('GET', '/api/markets');
check('new game appears in app', r.data.some((m: any) => m.name === 'Test Bazar' && m.open === '10:00 AM'));
r = await api('PUT', `/api/admin/markets/${testId}`, { name: 'Test Bazar', open: '10:00', close: '11:00', active: false }, adm);
r = await api('GET', '/api/markets');
check('inactive game hidden from app', !r.data.some((m: any) => m.name === 'Test Bazar'));

// ---------- bids ----------
const bid = (game: string, session: string | null, bids: { number: string; points: number }[], m = kalyan.id) =>
  api('POST', '/api/bids', { marketId: m, game, session, bids }, user);
r = await bid('Single Digit', 'Open', [{ number: '1', points: 10 }]);
check('insufficient balance (5 < 10)', r.status === 400 && r.data.error === 'Insufficient balance');
r = await api('POST', `/api/admin/users/${uid}/wallet`, { amount: 1000, op: 'add', remark: 'Test points' }, adm);
check('admin adds 1000 points', r.data.balance === 1005);
r = await api('POST', `/api/admin/users/${uid}/wallet`, { amount: 99999, op: 'deduct' }, adm);
check('admin cannot deduct below 0', r.status === 400);

r = await bid('Single Digit', 'Open', [{ number: '1', points: 5 }]);
check('below minimum points rejected', r.status === 400);
r = await bid('Single Pana', 'Open', [{ number: '112', points: 10 }]);
check('112 rejected as Single Pana', r.status === 400);
r = await bid('Single Digit', 'Open', [{ number: '1', points: 10 }]);
check('single digit open bid', r.status === 200 && r.data.balance === 995);
r = await bid('Single Pana', 'Open', [{ number: '821', points: 10 }]);
check('single pana 821 stored as 128', r.status === 200);
r = await bid('Jodi', null, [{ number: '15', points: 10 }]);
check('jodi before open', r.status === 200);
r = await bid('Half Sangam', null, [{ number: '1-140', points: 10 }, { number: '128-5', points: 10 }]);
check('half sangam A and B', r.status === 200);
r = await bid('Full Sangam', null, [{ number: '128-140', points: 10 }]);
check('full sangam', r.status === 200);
r = await bid('Single Digit', 'Close', [{ number: '5', points: 10 }]);
check('single digit close bid', r.status === 200 && r.data.balance === 935);

at(16, 0); // after Kalyan open (3:45 PM)
r = await bid('Single Digit', 'Open', [{ number: '2', points: 10 }]);
check('open session blocked after open time', r.status === 400);
r = await bid('Jodi', null, [{ number: '22', points: 10 }]);
check('jodi blocked after open time', r.status === 400);
r = await bid('Double Pana', 'Close', [{ number: '500', points: 10 }]);
check('close session still allowed', r.status === 200 && r.data.balance === 925);
at(18, 0); // after close
r = await bid('Single Digit', 'Close', [{ number: '2', points: 10 }]);
check('everything blocked after close', r.status === 400);

// ---------- results + settlement ----------
const bal = async () => (await api('GET', '/api/me', undefined, user)).data.balance as number;
r = await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'close', pana: '140' }, adm);
check('close before open rejected', r.status === 400);
r = await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-20', session: 'open', pana: '128' }, adm);
check('future date rejected', r.status === 400);
r = await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'open', pana: '812' }, adm);
check('open 128 declared (ank 1)', r.status === 200 && r.data.pana === '128' && r.data.ank === '1');
// wins: single "1" open 10 -> 100, SP 128 -> 1500
check('open winners paid: 925 + 100 + 1500', (await bal()) === 2525, `(${await bal()})`);
r = await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'close', pana: '140' }, adm);
// close 140 ank 5: single close "5" -> 100, jodi 15 -> 1000, half 1-140 -> 10000, half 128-5 -> 10000, full 128-140 -> 100000; DP 500 loses
check('close winners paid', (await bal()) === 2525 + 100 + 1000 + 10000 + 10000 + 100000, `(${await bal()})`);
r = await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'close', pana: '500' }, adm);
// close 500 ank 5: jodi/half B/single close still win; half A (1-140) and full lose; DP 500 now wins 3000
check('corrected close: only the difference changes', (await bal()) === 2525 + 100 + 1000 + 10000 + 3000, `(${await bal()})`);
r = await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'close', pana: '500' }, adm);
check('declaring the same result twice pays nothing extra', (await bal()) === 2525 + 100 + 1000 + 10000 + 3000);
r = await api('GET', '/api/charts/market/' + kalyan.id + '?from=2026-11-01&to=2026-11-30');
check('chart shows one result row', r.data.length === 1 && r.data[0].open === '128' && r.data[0].close === '500');
r = await api('DELETE', `/api/admin/results?marketId=${kalyan.id}&date=2026-11-19`, undefined, adm);
check('deleting result reverses all payouts', (await bal()) === 925, `(${await bal()})`);
r = await api('GET', '/api/bids', undefined, user);
check('bids back to pending', r.data.every((b: any) => b.status === 'pending'));

// ---------- settings ----------
r = await api('PUT', '/api/admin/settings', { ticker: 'Hello players', min_bid: '20', max_bid: '10' }, adm);
check('max < min rejected', r.status === 400);
r = await api('PUT', '/api/admin/settings', { ticker: 'Hello players', min_bid: '20', contact_phone: '+91 99999 11111', rates: { single: 95, jodi: 950, sp: 1400, dp: 2800, tp: 7000, half: 10000, full: 100000 } }, adm);
r = await api('GET', '/api/settings', undefined, user);
check('app sees new ticker, phone, min bid, rates', r.data.ticker === 'Hello players' && r.data.phone === '+91 99999 11111' && r.data.minBid === 20 && r.data.rates.single === 95);

// ---------- app mode (gaming / results only) ----------
r = await api('GET', '/api/settings', undefined, user);
check('gaming mode is on after admin switches it', r.data.mode === 'gaming');
r = await api('PUT', '/api/admin/settings', { app_mode: 'results' }, adm);
check('admin saves results only mode', r.status === 200);
r = await api('GET', '/api/settings', undefined, user);
check('app sees results only mode', r.data.mode === 'results');
r = await api('PUT', '/api/admin/settings', { app_mode: 'something' }, adm);
check('unknown app mode rejected', r.status === 400);
r = await api('PUT', '/api/admin/settings', { app_mode: 'gaming' }, adm);
r = await api('GET', '/api/settings', undefined, user);
check('admin can switch back to gaming mode', r.data.mode === 'gaming');

// ---------- gaming data is hidden from anyone who is not an active gaming user ----------
r = await api('GET', '/api/settings');
check('logged-out callers get no rates, bid limits or payment details', r.data.rates.single === 0 && r.data.slotRates.jackpotJodi === 0 && r.data.maxBid === 0 && r.data.upi.enabled === false && r.data.howToPlay === '');
r = await api('PUT', '/api/admin/settings', { app_mode: 'results' }, adm);
r = await api('GET', '/api/settings', undefined, user);
check('in results-only mode even a logged-in user gets no game data', r.data.rates.single === 0 && r.data.maxBid === 0);
await api('PUT', '/api/admin/settings', { app_mode: 'gaming' }, adm);
check('security headers are sent', (await fetch(`http://localhost:${port}/api/health`)).headers.get('x-content-type-options') === 'nosniff');

// ---------- home card results ----------
await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'open', pana: '128' }, adm);
r = await api('GET', '/api/markets');
let k = r.data.find((m: any) => m.id === kalyan.id);
check('home card gets today\'s open result', k.openPana === '128' && k.closePana === null);
await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-19', session: 'close', pana: '140' }, adm);
k = (await api('GET', '/api/markets')).data.find((m: any) => m.id === kalyan.id);
check('home card gets today\'s close result', k.openPana === '128' && k.closePana === '140');
await api('POST', '/api/admin/results', { marketId: kalyan.id, date: '2026-11-18', session: 'open', pana: '230' }, adm);
k = (await api('GET', '/api/markets')).data.find((m: any) => m.id === kalyan.id);
check('yesterday\'s result does not show on today\'s card', k.openPana === '128');

// ---------- content shown in the app ----------
r = await api('PUT', '/api/admin/settings', { how_to_play: 'Pick a market...', notice_board: 'Be fair', whatsapp: '919999911111', sliders: [{ url: 'https://example.com/b.jpg', order: 2 }, { url: 'https://example.com/a.jpg', order: 1 }] }, adm);
r = await api('GET', '/api/settings', undefined, user);
check('app gets how-to-play, notice, whatsapp', r.data.howToPlay === 'Pick a market...' && r.data.notice === 'Be fair' && r.data.whatsapp === '919999911111');
check('app gets slider images in display order', r.data.sliders.join() === 'https://example.com/a.jpg,https://example.com/b.jpg');
r = await api('PUT', '/api/admin/settings', { sliders: [{ url: 'javascript:alert(1)' }] }, adm);
check('non-http slider link rejected', r.status === 400);

// ---------- payment trust and security messages ----------
r = await api('GET', '/api/settings', undefined, user);
check('app gets the trust and security messages', r.data.trust.title === 'Your payment is protected' && r.data.trust.items.length === 5 && r.data.trust.items[0] === 'Your payments are safe and secure.');
r = await api('PUT', '/api/admin/settings', { trust_title: 'Pay safely', trust_note: ' Line one \n\nLine two\n' }, adm);
check('admin saves the trust messages', r.status === 200);
r = await api('GET', '/api/settings', undefined, user);
check('app sees the edited trust messages (blank lines dropped)', r.data.trust.title === 'Pay safely' && r.data.trust.items.join('|') === 'Line one|Line two');
r = await api('PUT', '/api/admin/settings', { trust_note: '1\n2\n3\n4\n5\n6' }, adm);
check('more than 5 trust messages rejected', r.status === 400);

// ---------- starline / disawar ----------
r = await api('POST', '/api/admin/starline', { date: '2026-11-19', slot: '10:00 AM', pana: '852' }, adm);
check('starline declared (852 -> 258, digit 5)', r.status === 200 && r.data.pana === '258' && r.data.ank === '5');
await api('POST', '/api/admin/starline', { date: '2026-11-19', slot: '10:00 AM', pana: '577' }, adm);
r = await api('GET', '/api/charts/starline?from=2026-11-19&to=2026-11-19');
check('starline correction overwrites (one per slot)', r.data.length === 1 && r.data[0].pana === '577');
r = await api('POST', '/api/admin/starline', { date: '2026-11-19', slot: '10:15 AM', pana: '577' }, adm);
check('unknown starline time rejected', r.status === 400);
r = await api('POST', '/api/admin/disawar', { date: '2026-11-19', slot: '10:30 AM', jodi: '32' }, adm);
r = await api('GET', '/api/charts/disawar?from=2026-11-19&to=2026-11-19');
check('disawar declared and shown in chart', r.data.length === 1 && r.data[0].jodi === '32');
r = await api('POST', '/api/admin/disawar', { date: '2026-11-19', slot: '10:30 AM', jodi: '3' }, adm);
check('bad disawar jodi rejected', r.status === 400);
await api('DELETE', '/api/admin/disawar?date=2026-11-19&slot=10:30 AM', undefined, adm);
r = await api('GET', '/api/charts/disawar?from=2026-11-19&to=2026-11-19');
check('disawar result deleted', r.data.length === 0);

// ---------- admin password ----------
const adm2 = (await api('POST', '/api/admin/login', { email: 'admin@test.com', password: 'secret99' })).data.token;
r = await api('POST', '/api/admin/password', { current: 'nope', next: 'newpass123' }, adm);
check('admin password: wrong current rejected', r.status === 400);
r = await api('POST', '/api/admin/password', { current: 'secret99', next: 'short' }, adm);
check('admin password: too short rejected', r.status === 400);
r = await api('POST', '/api/admin/password', { current: 'secret99', next: 'newpass123' }, adm);
check('admin password changed', r.status === 200);
check('other admin sessions logged out, current kept', (await api('GET', '/api/admin/stats', undefined, adm2)).status === 401 && (await api('GET', '/api/admin/stats', undefined, adm)).status === 200);
check('old admin password no longer works', (await api('POST', '/api/admin/login', { email: 'admin@test.com', password: 'secret99' })).status === 401);

// ---------- bid revert ----------
{
  const sita = (await api('GET', '/api/markets')).data.find((m: any) => m.name === 'Sita Night'); // 6:40 PM - 7:40 PM
  at(9, 0);
  await api('POST', `/api/admin/users/${uid}/wallet`, { amount: 500, op: 'add' }, adm);
  const start = await bal();
  await bid('Single Digit', 'Open', [{ number: '3', points: 20 }, { number: '4', points: 30 }], sita.id);
  await bid('Jodi', null, [{ number: '34', points: 40 }], sita.id);
  check('bids placed for revert test', (await bal()) === start - 90);
  const report = (await api('GET', `/api/admin/bids?date=2026-11-19&marketId=${sita.id}`, undefined, adm)).data;
  const single3 = report.find((b: any) => b.number === '3');
  r = await api('POST', '/api/admin/bids/revert', { marketId: sita.id, date: '2026-11-19', ids: [single3.id] }, adm);
  check('revert one bid refunds its points', r.status === 200 && r.data.reverted === 1 && (await bal()) === start - 70);
  r = await api('POST', '/api/admin/bids/revert', { marketId: sita.id, date: '2026-11-19', ids: [single3.id] }, adm);
  check('same bid cannot be reverted twice', r.status === 400 && (await bal()) === start - 70);
  // Declaring open 300 (ank 3) must not pay the reverted "3" bid; "4" loses.
  await api('POST', '/api/admin/results', { marketId: sita.id, date: '2026-11-19', session: 'open', pana: '300' }, adm);
  check('reverted bid is not paid when its number wins', (await bal()) === start - 70);
  r = await api('POST', '/api/admin/bids/revert', { marketId: sita.id, date: '2026-11-19' }, adm);
  check('revert all: only still-pending bids (jodi 40)', r.status === 200 && r.data.reverted === 1 && r.data.points === 40 && (await bal()) === start - 30);
  r = await api('POST', '/api/admin/bids/revert', { marketId: sita.id, date: '2026-11-19' }, adm);
  check('nothing left to revert -> clear error', r.status === 400);
  const mine = (await api('GET', '/api/bids', undefined, user)).data.filter((b: any) => b.market === 'Sita Night');
  check('user sees reverted and lost statuses', mine.filter((b: any) => b.status === 'reverted').length === 2 && mine.some((b: any) => b.status === 'lost'));
  await api('DELETE', `/api/admin/results?marketId=${sita.id}&date=2026-11-19`, undefined, adm);
  const after = (await api('GET', '/api/bids', undefined, user)).data.filter((b: any) => b.market === 'Sita Night');
  check('deleting the result keeps reverted bids reverted', after.filter((b: any) => b.status === 'reverted').length === 2 && (await bal()) === start - 30);
  const tx = (await api('GET', `/api/admin/users/${uid}`, undefined, adm)).data.wallet;
  check('refund shows in wallet history', tx.some((w: any) => w.remark.startsWith('Refund: Sita Night') && w.amt === 20));
}

// ---------- UPI payments (intent link + UTR, no gateway) ----------
{
  r = await api('GET', '/api/settings', undefined, user);
  check('UPI is off until the admin sets it up', r.data.upi.enabled === false);
  r = await api('POST', '/api/payments/upi', { amount: 500, utr: '123456789012', payer: 'ravi@ybl' }, user);
  check('deposit rejected while UPI is off', r.status === 400);

  r = await api('PUT', '/api/admin/settings', { upi_id: ' shop@okhdfc ', upi_name: 'My Shop', upi_note: 'Top up', upi_enabled: '1', min_deposit: '50', min_withdraw: '100' }, adm);
  check('admin saves UPI settings', r.status === 200);
  r = await api('GET', '/api/settings', undefined, user);
  check('app sees the UPI ID (spaces cleaned) and limits', r.data.upi.enabled === true && r.data.upi.vpa === 'shop@okhdfc' && r.data.upi.name === 'My Shop' && r.data.upi.minDeposit === 50 && r.data.upi.minWithdraw === 100);
  r = await api('PUT', '/api/admin/settings', { upi_id: 'not-a-vpa' }, adm);
  check('bad UPI ID rejected by the admin settings', r.status === 400);

  // A merchant (P2M) VPA from a business app has its own local part: it is used exactly as pasted.
  r = await api('PUT', '/api/admin/settings', { upi_id: '3114065a@bandhan' }, adm);
  const merchant = (await api('GET', '/api/settings', undefined, user)).data.upi;
  check('a merchant VPA is accepted as-is', r.status === 200 && merchant.vpa === '3114065a@bandhan');
  r = await api('PUT', '/api/admin/settings', { pay_mobile: '8778090684' }, adm);
  const kept = (await api('GET', '/api/settings', undefined, user)).data.upi;
  check('saving the payee mobile leaves the merchant VPA alone', r.status === 200 && kept.vpa === '3114065a@bandhan' && kept.mobile === '8778090684');

  // An ID built from a number still follows the number.
  await api('PUT', '/api/admin/settings', { upi_id: '9876543210@okhdfc' }, adm);
  r = await api('PUT', '/api/admin/settings', { pay_mobile: '87780 90684' }, adm);
  check('admin saves the payee mobile number', r.status === 200);
  r = await api('GET', '/api/settings', undefined, user);
  check('the number-built UPI address is rebuilt from that number, keeping the handle', r.data.upi.mobile === '8778090684' && r.data.upi.vpa === '8778090684@okhdfc');
  r = await api('PUT', '/api/admin/settings', { pay_mobile: '12345' }, adm);
  check('a bad payee mobile number is rejected', r.status === 400);
  await api('PUT', '/api/admin/settings', { pay_mobile: '', upi_id: 'shop@okhdfc' }, adm);

  const before = await bal();
  r = await api('POST', '/api/payments/upi', { amount: 49 }, user);
  check('deposit below the minimum rejected', r.status === 400);
  r = await api('POST', '/api/payments/upi', { amount: 500 }, user);
  const dep = r.data.id;
  check('PAY NOW files a fund request from the amount alone', r.status === 200 && r.data.status === 'pending' && r.data.amount === 500 && r.data.utr === '-');
  check('a fund request never credits the wallet by itself', (await bal()) === before);
  r = await api('POST', '/api/payments/upi', { amount: 500 }, user);
  check('paying again files another fund request', r.status === 200 && r.data.id !== dep);
  const dep2 = r.data.id;
  r = await api('POST', '/api/payments/upi', { amount: 500, utr: '12345', payer: 'ravi@ybl' }, user);
  check('an older app claim still needs a 12-digit UTR', r.status === 400);
  r = await api('POST', '/api/payments/upi', { amount: 500, utr: '123456789012', payer: 'not an id!' }, user);
  check('a bad payer is still rejected', r.status === 400);
  r = await api('POST', '/api/payments/upi', { amount: 500, utr: '123456789012', payer: 'ravi@ybl' }, user);
  check('an older app claim is still accepted', r.status === 200);
  r = await api('POST', '/api/payments/upi', { amount: 500, utr: '123456789012', payer: '9876543210' }, user);
  check('the same UTR cannot be claimed twice', r.status === 409);

  r = await api('GET', '/api/admin/payments?status=pending', undefined, adm);
  check('admin sees the customer, phone, amount, wallet and a dash for the reference',
    r.data.some((p: any) => p.id === dep && p.utr === '-' && p.payer === null && p.name === 'Ravi' && p.mobile === '9876543210' && p.amount === 500 && typeof p.balance === 'number'));
  r = await api('POST', `/api/admin/payments/${dep}`, { action: 'approve' }, adm);
  check('admin approval credits the points', r.status === 200 && r.data.status === 'approved' && (await bal()) === before + 500);
  r = await api('POST', `/api/admin/payments/${dep}`, { action: 'approve' }, adm);
  check('the same claim cannot be approved twice', r.status === 409);
  check('wallet history shows the deposit', (await api('GET', `/api/admin/users/${uid}`, undefined, adm)).data.wallet.some((w: any) => w.remark.includes('UPI deposit') && w.amt === 500));

  r = await api('POST', `/api/admin/payments/${dep2}`, { action: 'reject', remark: 'Payment not found in bank statement' }, adm);
  check('rejecting a request credits nothing', r.status === 200 && r.data.status === 'rejected' && (await bal()) === before + 500);

  // ---------- auto deposit feed ----------
  const autoBefore = await bal();
  r = await api('GET', '/api/admin/auto-deposits/feed', undefined, adm);
  const feedKey: string = r.data.key;
  check('admin can read the auto deposit endpoint and key', r.status === 200 && typeof feedKey === 'string' && feedKey.length >= 16 && r.data.url === '/api/auto-deposit');
  r = await api('GET', '/api/admin/auto-deposits/feed');
  check('the feed details are admin only', r.status === 401);

  const feedPost = async (body: unknown, key: string | null = feedKey) => {
    const res = await fetch(`http://localhost:${port}/api/auto-deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() as any };
  };

  r = await feedPost({ amount: 7, utr: 'AUTOFEED0001', payer: '9876500099' }, 'wrong-key');
  check('the feed rejects a wrong key', r.status === 401);
  r = await feedPost({ amount: 0, utr: 'AUTOFEED0002', payer: '9876500099' });
  check('the feed rejects a zero amount', r.status === 400);
  r = await feedPost({ amount: 7, payer: '9876500099' });
  check('the feed needs the bank reference', r.status === 400);

  r = await feedPost({ amount: '₹7.00', utr: 'AUTOFEED0001', payer: '9876500099', payerName: 'Unknown Payee' });
  check('an unknown payer is stored unmatched and credits nothing', r.status === 200 && r.data.status === 'unmatched' && (await bal()) === autoBefore);
  r = await api('GET', '/api/admin/auto-deposits', undefined, adm);
  const unmatched = r.data.find((d: any) => d.utr === 'AUTOFEED0001');
  check('the admin sees the payer number and amount of an unmatched payment',
    !!unmatched && unmatched.amount === 7 && unmatched.status === 'unmatched' && unmatched.payer === '9876500099' && unmatched.userName === null && unmatched.date && unmatched.time);
  r = await api('POST', `/api/admin/auto-deposits/${unmatched.id}/credit`, { userId: uid }, adm);
  check('the admin can credit an unmatched payment to a customer', r.status === 200 && r.data.status === 'credited' && (await bal()) === autoBefore + 7);
  r = await api('POST', `/api/admin/auto-deposits/${unmatched.id}/credit`, { userId: uid }, adm);
  check('a credited payment cannot be credited twice', r.status === 409);

  r = await feedPost({ amount: 5, utr: 'AUTOFEED0003', payer: '9876543210@paytm' });
  check("a payment from the customer's own number is credited at once", r.status === 200 && r.data.status === 'credited' && (await bal()) === autoBefore + 12);
  r = await feedPost({ amount: 5, utr: 'AUTOFEED0003', payer: '9876543210@paytm' });
  check('the same payment posted twice credits only once', r.status === 200 && r.data.duplicate === true && (await bal()) === autoBefore + 12);
  r = await api('GET', '/api/payments/mine', undefined, user);
  check('an auto credited payment shows in the user deposit history', r.data.deposits.some((d: any) => d.utr === 'AUTOFEED0003' && d.status === 'approved'));

  // The customer typed this UTR in Add Money: the feed approves that claim instead of crediting twice.
  r = await api('POST', '/api/payments/upi', { amount: 300, utr: '111222333444', payer: 'ravi@ybl' }, user);
  const autoClaim = r.data.id;
  r = await feedPost({ amount: 300, utr: '111222333444', payer: 'ravi@ybl' });
  check("a payment matching the customer's UTR approves that claim", r.status === 200 && r.data.status === 'credited' && (await bal()) === autoBefore + 312);
  const approved = await api('GET', '/api/admin/payments?status=approved', undefined, adm);
  check('the matched claim is approved with the auto deposit remark', approved.data.some((p: any) => p.id === autoClaim && /Auto deposit/.test(p.remark)));

  r = await api('POST', '/api/payments/upi', { amount: 400, utr: '555666777888', payer: 'ravi@ybl' }, user);
  const mismatchClaim = r.data.id;
  r = await feedPost({ amount: 350, utr: '555666777888', payer: 'ravi@ybl' });
  check('a payment that does not match the claim amount waits for the admin', r.status === 200 && r.data.status === 'pending' && (await bal()) === autoBefore + 312);
  const pendingClaims = await api('GET', '/api/admin/payments?status=pending', undefined, adm);
  check('the mismatched claim stays pending', pendingClaims.data.some((p: any) => p.id === mismatchClaim));

  r = await api('GET', '/api/admin/deposits', undefined, adm);
  check('the deposit report lists every top-up with date, time and the auto flag',
    r.status === 200 && r.data.some((d: any) => d.utr === '111222333444' && d.auto === 1 && /^\d{2}:\d{2}/.test(d.time) && d.date));
  r = await api('GET', '/api/admin/deposits?from=2020-01-01&to=2020-01-02', undefined, adm);
  check('the deposit report filters by date range', r.status === 200 && r.data.length === 0);
  r = await api('GET', '/api/admin/stats', undefined, adm);
  check('the dashboard totals the credited auto deposits', r.status === 200 && r.data.autoDepositTotal === 312);

  // The admin can switch automatic crediting off: a payment is recorded but the wallet waits.
  r = await api('PUT', '/api/admin/settings', { auto_credit: '0' }, adm);
  check('the admin can switch auto credit off', r.status === 200);
  r = await feedPost({ amount: 9, utr: 'AUTOFEED0004', payer: '9876543210@paytm' });
  check('with auto credit off a payment waits for the admin', r.status === 200 && r.data.status === 'pending' && (await bal()) === autoBefore + 312);
  r = await api('GET', '/api/admin/auto-deposits', undefined, adm);
  const held = r.data.find((d: any) => d.utr === 'AUTOFEED0004');
  check('the held payment keeps the customer it matched and says why',
    !!held && held.status === 'pending' && held.userId === uid && /Auto credit is off/.test(held.remark));
  r = await api('POST', `/api/admin/auto-deposits/${held.id}/credit`, { userId: uid }, adm);
  check('the admin can still credit a held payment', r.status === 200 && (await bal()) === autoBefore + 321);
  r = await api('PUT', '/api/admin/settings', { auto_credit: '1' }, adm);
  check('the admin can switch auto credit back on', r.status === 200);
  r = await feedPost({ amount: 4, utr: 'AUTOFEED0005', payer: '9876543210@paytm' });
  check('with auto credit on the payment credits at once again', r.status === 200 && r.data.status === 'credited' && (await bal()) === autoBefore + 325);

  // ---------- withdrawals ----------
  const wBefore = await bal();
  r = await api('POST', '/api/withdrawals', { amount: 100, method: 'upi', upi: 'bad id' }, user);
  check('withdrawal with a bad UPI ID rejected', r.status === 400);
  r = await api('POST', '/api/withdrawals', { amount: 50, method: 'upi', upi: 'ravi@ybl' }, user);
  check('withdrawal below the minimum rejected', r.status === 400);
  r = await api('POST', '/api/withdrawals', { amount: 300, method: 'upi', upi: 'ravi@ybl' }, user);
  const wd = r.data.id;
  check('withdrawal request holds the points', r.status === 200 && (await bal()) === wBefore - 300);
  r = await api('POST', '/api/withdrawals', { amount: 10_000_000, method: 'upi', upi: 'ravi@ybl' }, user);
  check('withdrawal above the balance rejected', r.status === 400 && (await bal()) === wBefore - 300);
  r = await api('POST', `/api/admin/withdrawals/${wd}`, { action: 'reject', remark: 'Wrong UPI ID' }, adm);
  check('rejecting a withdrawal refunds the points', r.status === 200 && (await bal()) === wBefore);
  r = await api('POST', '/api/withdrawals', { amount: 200, method: 'bank', accountName: 'Ravi Kumar', accountNo: '123456789012', ifsc: 'hdfc0001234' }, user);
  const wd2 = r.data.id;
  check('bank withdrawal accepted (IFSC upper-cased)', r.status === 200 && (await bal()) === wBefore - 200);
  r = await api('POST', `/api/admin/withdrawals/${wd2}`, { action: 'pay' }, adm);
  check('paying keeps the points deducted', r.status === 200 && r.data.status === 'paid' && (await bal()) === wBefore - 200);

  r = await api('GET', '/api/payments/mine', undefined, user);
  check('user sees deposit and withdrawal history',
    r.data.deposits.length >= 2 && r.data.deposits.some((d: any) => d.status === 'approved')
    && r.data.deposits.some((d: any) => d.status === 'rejected') && r.data.deposits.some((d: any) => d.status === 'pending')
    && r.data.withdrawals.length === 2 && r.data.withdrawals.some((w: any) => w.status === 'paid'));
  check('account number is masked in the user app', r.data.withdrawals.every((w: any) => !w.accountNo || w.accountNo.endsWith('9012')));

  // turn UPI back off so later checks see a clean state
  await api('PUT', '/api/admin/settings', { upi_enabled: '0' }, adm);
}

// ---------- permissions ----------
await api('PATCH', `/api/admin/users/${uid}`, { betting: false }, adm);
at(9, 0);
r = await bid('Single Digit', 'Open', [{ number: '1', points: 20 }]);
check('betting blocked by admin', r.status === 403);
r = await api('GET', '/api/me', undefined, user);
check('active user is in gaming mode by default', r.data.mode === 'gaming' && r.data.active === true);
await api('PATCH', `/api/admin/users/${uid}`, { active: false }, adm);
r = await api('GET', '/api/me', undefined, user);
check('deactivated user stays signed in and gets results only', r.status === 200 && r.data.mode === 'results' && r.data.active === false);
r = await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'pass1234' });
check('deactivated user can still login (results only app)', r.status === 200 && !!r.data.token);
user = r.data.token;
r = await bid('Single Digit', 'Open', [{ number: '1', points: 20 }]);
check('deactivated user cannot bid', r.status === 401);
await api('PATCH', `/api/admin/users/${uid}`, { active: true }, adm);
r = await api('GET', '/api/me', undefined, user);
check('reactivated user returns to gaming mode', r.data.mode === 'gaming' && r.data.active === true);
await api('PUT', '/api/admin/settings', { app_mode: 'results' }, adm);
r = await api('GET', '/api/me', undefined, user);
check('global results only mode applies to active users too', r.data.mode === 'results');
await api('PUT', '/api/admin/settings', { app_mode: 'gaming' }, adm);

server.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL CHECKS PASSED');
process.exit(fails ? 1 : 0);
