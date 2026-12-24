// Live support chat between users and the admin, on a fresh in-memory database.
process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';
process.env.ADMIN_EMAIL = 'admin@test.com';
process.env.ADMIN_PASSWORD = 'secret99';

const { server } = await import('../src/index.ts');
await new Promise<void>((r) => server.listen(0, r));
const port = (server.address() as { port: number }).port;

let fails = 0;
const check = (name: string, ok: boolean, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); if (!ok) fails++; };
async function api(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() as any };
}
async function register(name: string, mobile: string) {
  return (await api('POST', '/api/auth/register', { name, mobile, password: 'pass1234' })).data.token as string;
}

const adm = (await api('POST', '/api/admin/login', { email: 'admin@test.com', password: 'secret99' })).data.token;
await api('PUT', '/api/admin/settings', { app_mode: 'gaming' }, adm);
let ravi = await register('Ravi', '9876543210');
const asha = await register('Asha', '9123456780');

let r = await api('GET', '/api/settings');
check('WhatsApp support number defaults to 9928821585', r.data.whatsapp === '9928821585');
r = await api('PUT', '/api/admin/settings', { whatsapp: '9000000001' }, adm);
check('admin changes the WhatsApp number', r.status === 200 && (await api('GET', '/api/settings')).data.whatsapp === '9000000001');
await api('PUT', '/api/admin/settings', { whatsapp: '9928821585' }, adm);

// ---------- app name ----------
check('app name defaults to Shivam365', (await api('GET', '/api/settings')).data.appName === 'Shivam365');
r = await api('PUT', '/api/admin/settings', { app_name: '  Royal Play ' }, adm);
check('admin renames the app', r.status === 200 && (await api('GET', '/api/settings')).data.appName === 'Royal Play');
check('empty app name rejected', (await api('PUT', '/api/admin/settings', { app_name: '   ' }, adm)).status === 400);
check('too long app name rejected', (await api('PUT', '/api/admin/settings', { app_name: 'x'.repeat(31) }, adm)).status === 400);
check('a rejected name leaves the old one', (await api('GET', '/api/settings')).data.appName === 'Royal Play');
await api('PUT', '/api/admin/settings', { app_name: 'Shivam365' }, adm);

// ---------- maintenance notice ----------
let maint = (await api('GET', '/api/settings')).data.maintenance;
check('maintenance is off by default with a ready message', maint.on === false && /under maintenance/i.test(maint.message), JSON.stringify(maint));
r = await api('PUT', '/api/admin/settings', { maintenance_msg: 'Back at 6 PM.', maintenance_on: '1' }, adm);
maint = (await api('GET', '/api/settings')).data.maintenance;
check('admin switches the maintenance notice on with a message', r.status === 200 && maint.on === true && maint.message === 'Back at 6 PM.');
check('the login screen can see it without logging in', (await api('GET', '/api/settings')).data.maintenance.on === true);
check('the admin panel keeps working during maintenance', (await api('GET', '/api/admin/stats', undefined, adm)).status === 200);
check('maintenance status must be 0 or 1', (await api('PUT', '/api/admin/settings', { maintenance_on: 'maybe' }, adm)).status === 400);
await api('PUT', '/api/admin/settings', { maintenance_on: '0' }, adm);
check('hiding the notice opens the app again', (await api('GET', '/api/settings')).data.maintenance.on === false);
await api('PUT', '/api/admin/settings', { maintenance_msg: 'Our app is under maintenance. We will be back very soon.' }, adm);

// ---------- theme colours ----------
let theme = (await api('GET', '/api/settings')).data.theme;
check('theme defaults to the blue', theme.start === '#3a35b1' && theme.end === '#272485' && theme.accent === '#2f2b9a' && theme.bg === '#eeeef6', JSON.stringify(theme));
r = await api('PUT', '/api/admin/settings', { theme_start: '#0a8f4e', theme_end: '#06683a', theme_accent: '#12b886', theme_bg: '#eef7f1' }, adm);
theme = (await api('GET', '/api/settings')).data.theme;
check('admin changes the theme colours', r.status === 200 && theme.start === '#0a8f4e' && theme.end === '#06683a' && theme.accent === '#12b886' && theme.bg === '#eef7f1');
check('admin settings return the saved colours', (await api('GET', '/api/admin/settings', undefined, adm)).data.theme_start === '#0a8f4e');
r = await api('PUT', '/api/admin/settings', { theme_chart: '#ff8800' }, adm);
check('admin changes the Chart button colour on its own', r.status === 200 && (await api('GET', '/api/settings')).data.theme.chart === '#ff8800' && (await api('GET', '/api/settings')).data.theme.start === '#0a8f4e');
check('the Chart colour must be hex', (await api('PUT', '/api/admin/settings', { theme_chart: 'blue' }, adm)).status === 400);
await api('PUT', '/api/admin/settings', { theme_chart: '#3a35b1' }, adm);
check('a colour that is not hex is rejected', (await api('PUT', '/api/admin/settings', { theme_start: 'red' }, adm)).status === 400);
check('a short hex colour is rejected', (await api('PUT', '/api/admin/settings', { theme_end: '#fff' }, adm)).status === 400);
check('a colour with script is rejected', (await api('PUT', '/api/admin/settings', { theme_bg: '#fff;}</style>' }, adm)).status === 400);
check('rejected colours leave the saved theme alone', (await api('GET', '/api/settings')).data.theme.start === '#0a8f4e');
await api('PUT', '/api/admin/settings', { theme_start: '#3a35b1', theme_end: '#272485', theme_accent: '#2f2b9a', theme_bg: '#eeeef6' }, adm);

// ---------- admin login email ----------
check('admin sees their login email', (await api('GET', '/api/admin/me', undefined, adm)).data.email === 'admin@test.com');
check('email change needs the right password', (await api('POST', '/api/admin/email', { email: 'boss@test.com', password: 'wrong' }, adm)).status === 400);
check('bad email rejected', (await api('POST', '/api/admin/email', { email: 'nope', password: 'secret99' }, adm)).status === 400);
r = await api('POST', '/api/admin/email', { email: ' Boss@Test.com ', password: 'secret99' }, adm);
check('admin changes the login email', r.status === 200 && r.data.email === 'boss@test.com');
check('the old email no longer logs in', (await api('POST', '/api/admin/login', { email: 'admin@test.com', password: 'secret99' })).status === 401);
check('the new email logs in with the same password', (await api('POST', '/api/admin/login', { email: 'boss@test.com', password: 'secret99' })).status === 200);
await api('POST', '/api/admin/email', { email: 'admin@test.com', password: 'secret99' }, adm);

// ---------- admin generates a password for a user ----------
const ravisId = (await api('GET', '/api/admin/users', undefined, adm)).data.find((u: any) => u.mobile === '9876543210').id;
r = await api('POST', `/api/admin/users/${ravisId}/password`, { generate: true }, adm);
const fresh = r.data.password as string;
check('admin generates a readable 8-character password', r.status === 200 && /^[a-zA-Z2-9]{8}$/.test(fresh) && !/[0OIl1]/.test(fresh), fresh);
check('the old password stops working', (await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'pass1234' })).status === 401);
r = await api('POST', '/api/auth/login', { mobile: '9876543210', password: fresh });
check('the new password logs the user in', r.status === 200 && !!r.data.token);
await api('POST', `/api/admin/users/${ravisId}/password`, { password: 'pass1234' }, adm);
check('a typed password still works and returns no password', (await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'pass1234' })).status === 200);
check('generate needs a real user', (await api('POST', '/api/admin/users/9999/password', { generate: true }, adm)).status === 404);
ravi = (await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'pass1234' })).data.token; // a password change logs the user out
check('generate needs admin', (await api('POST', `/api/admin/users/${ravisId}/password`, { generate: true }, ravi)).status === 401);

// ---------- user side ----------
check('chat needs login', (await api('GET', '/api/support/messages')).status === 401);
check('chat starts empty', (await api('GET', '/api/support/messages', undefined, ravi)).data.length === 0);
check('empty message rejected', (await api('POST', '/api/support/messages', { text: '   ' }, ravi)).status === 400);
check('too long message rejected', (await api('POST', '/api/support/messages', { text: 'x'.repeat(1001) }, ravi)).status === 400);
r = await api('POST', '/api/support/messages', { text: 'Hello, my withdrawal is pending' }, ravi);
check('user sends a message', r.status === 200 && r.data.sender === 'user' && r.data.text === 'Hello, my withdrawal is pending');
await api('POST', '/api/support/messages', { text: 'Please check' }, ravi);
await api('POST', '/api/support/messages', { text: 'Hi from Asha' }, asha);

// ---------- admin side ----------
check('admin chat list needs admin', (await api('GET', '/api/admin/support/chats', undefined, ravi)).status === 401);
r = await api('GET', '/api/admin/support/chats', undefined, adm);
const ravisChat = r.data.find((c: any) => c.mobile === '9876543210');
check('admin sees every chat with unread counts', r.data.length === 2 && ravisChat.unread === 2 && ravisChat.last === 'Please check' && ravisChat.lastBy === 'user', JSON.stringify(r.data));
check('most recent chat is first', r.data[0].mobile === '9123456780');
check('pending count for the menu badge', (await api('GET', '/api/admin/support/unread', undefined, adm)).data.chats === 2);
r = await api('GET', `/api/admin/support/chats/${ravisChat.id}`, undefined, adm);
check('admin opens a chat and reads all messages in order', r.data.length === 2 && r.data[0].text === 'Hello, my withdrawal is pending');
check('opening a chat clears its unread count', (await api('GET', '/api/admin/support/chats', undefined, adm)).data.find((c: any) => c.id === ravisChat.id).unread === 0);
check('other chats stay pending', (await api('GET', '/api/admin/support/unread', undefined, adm)).data.chats === 1);

r = await api('POST', `/api/admin/support/chats/${ravisChat.id}`, { text: 'We are checking it now.' }, adm);
check('admin replies', r.status === 200 && r.data.sender === 'admin');
check('admin cannot send an empty reply', (await api('POST', `/api/admin/support/chats/${ravisChat.id}`, { text: '' }, adm)).status === 400);
check('reply to a missing user rejected', (await api('POST', '/api/admin/support/chats/9999', { text: 'hi' }, adm)).status === 404);

// ---------- the user sees the reply; chats stay private ----------
r = await api('GET', '/api/support/messages', undefined, ravi);
check('user sees the admin reply in the conversation', r.data.length === 3 && r.data[2].sender === 'admin' && r.data[2].text === 'We are checking it now.');
check("a user never sees another user's chat", (await api('GET', '/api/support/messages', undefined, asha)).data.length === 1);

// ---------- spam guard ----------
let blocked = 0;
for (let i = 0; i < 25; i++) if ((await api('POST', '/api/support/messages', { text: `spam ${i}` }, asha)).status === 429) blocked++;
check('sending too many messages in a few minutes is slowed down', blocked >= 5, `blocked ${blocked}`);

// ---------- dashboard: users registered / logged in per day ----------
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
r = await api('GET', '/api/admin/stats', undefined, adm);
check("stats count today's registrations and logins", r.data.registeredToday === 2 && r.data.loggedInToday === 2, JSON.stringify(r.data));
await api('POST', '/api/auth/login', { mobile: '9876543210', password: 'pass1234' });
r = await api('GET', `/api/admin/users-daily?date=${today}`, undefined, adm);
check('daily list: both users registered today', r.status === 200 && r.data.registered.length === 2 && r.data.registered[0].mobile === '9123456780');
const ravisLogins = r.data.loggedIn.find((u: any) => u.mobile === '9876543210');
check('daily list: a user who logged in several times is listed once with the count', r.data.loggedIn.length === 2 && ravisLogins.logins === 5, JSON.stringify(r.data.loggedIn));
r = await api('GET', '/api/admin/users-daily?date=2020-01-01', undefined, adm);
check('an earlier day with nobody is empty', r.data.registered.length === 0 && r.data.loggedIn.length === 0);
check('daily list needs admin', (await api('GET', `/api/admin/users-daily?date=${today}`)).status === 401);
check('bad date rejected', (await api('GET', '/api/admin/users-daily?date=nope', undefined, adm)).status === 400);

console.log(fails ? `\n${fails} FAILED` : '\nALL CHECKS PASSED');
process.exit(fails ? 1 : 0);
