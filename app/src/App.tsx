import { App as CapacitorApp } from '@capacitor/app';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Menu, Bell, Wallet, PlayCircle, Phone, BarChart3, Play, X,
  Gavel, ScrollText, Home, Headphones, RefreshCw,
} from 'lucide-react';
import { isRunning, resultText, type Market } from './data';
import { api, getToken, setToken, setUnauthorizedHandler, type Me, type PublicSettings, type SlotKind } from './api';
import { AppDataContext, useAppData, type AppData } from './appdata';
import type { Go, LucideIcon, View } from './types';
import Auth from './Auth';
import { APP_NAME_KEY, brand } from './splash';
import Drawer from './Drawer';
import {
  BidsScreen, FundsScreen, NotificationsScreen, PlaceholderScreen, SupportModal,
} from './screens';
import { AddMoneyScreen, FundHistoryScreen, WithdrawScreen } from './payments';
import { GameTypesScreen, ClosedModal } from './games';
import { GameRateScreen, TimeTableScreen } from './rates';
import { SettingsScreen } from './settings';
import { GamePlayScreen } from './play';
import { BidHistoryScreen, PassbookScreen } from './history';
import { SlotGamesScreen, SlotPlayScreen, SlotsScreen } from './slots';
import { LiveChatScreen } from './livechat';
import { useT } from './i18n';
import { LanguageButton } from './langpicker';
import { setTheme } from './theme';
import { MaintenanceScreen } from './maintenance';
import { ProfileScreen, PrivacyScreen } from './profile';
import { Banner, HowToPlayScreen, NoticeScreen } from './content';
import {
  ChartHubScreen, ChartMarketsScreen, JodiChartScreen, PanelChartScreen, StarlineChartScreen, DisawarChartScreen,
} from './charts';

const NAV: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'bids', label: 'Bids', icon: Gavel },
  { id: 'passbook', label: 'Passbook', icon: ScrollText },
  { id: 'home', label: 'Home', icon: Home },
  { id: 'funds', label: 'Funds', icon: Wallet },
  { id: 'support', label: 'Support', icon: Headphones },
];

interface MarketCardProps {
  market: Market;
  running: boolean;
  onOpen: () => void;
  onChart: () => void;
}

function MarketCard({ market, running, onOpen, onChart }: MarketCardProps) {
  const t = useT();
  return (
    <div className="card" onClick={onOpen}>
      <div className="card-info">
        <h3>{market.name}</h3>
        <div className="result">{resultText(market)}</div>
        <div className="times">
          <div><span>{t('Open Bids')}</span><b>{market.open}</b></div>
          <div><span>{t('Close Bids')}</span><b>{market.close}</b></div>
        </div>
      </div>
      <div className="card-actions">
        <button className="round chart" aria-label="Chart" onClick={(e) => { e.stopPropagation(); onChart(); }}><BarChart3 size={26} /></button>
        <span className="label chart-label">{t('Chart')}</span>
      </div>
      <div className="card-actions">
        <button className={`round ${running ? 'run' : 'closed'}`} aria-label={running ? 'Play' : 'Closed'}>
          {running ? <Play size={26} fill="#fff" /> : <X size={30} />}
        </button>
        <span className={`label ${running ? 'run-label' : 'closed-label'}`}>
          {t(running ? 'Running Now' : 'Closed Now')}
        </span>
      </div>
    </div>
  );
}

interface HomeScreenProps {
  now: Date;
  balance: number;
  mobile: string;
  go: Go;
  onMenu: () => void;
  onSupport: () => void;
  onMarket: (market: Market) => void;
  onChart: (market: Market) => void;
}

/** What a user sees when the admin switches Active Mode off: only the market names, timings and declared results. */
function ResultsHomeScreen({ onMenu }: { onMenu: () => void }) {
  const { markets, settings } = useAppData();
  const t = useT();
  return (
    <div className="phone">
      <header className="header res-header">
        <button className="icon-btn" aria-label="Menu" onClick={onMenu}><Menu size={26} /></button>
        <img className="brand-ico" src="/shivam365-icon.png" alt="" />
        <h1>{settings.appName}</h1>
      </header>
      <div className="list">
        {markets.map((m) => (
          <div key={m.id} className="card res-card">
            <div className="card-info">
              <h3>{m.name}</h3>
              <div className="times">
                <div><span>{t('Open Bids')}</span><b>{m.open}</b></div>
                <div><span>{t('Close Bids')}</span><b>{m.close}</b></div>
              </div>
            </div>
            <div className="result res-text">{resultText(m)}</div>
          </div>
        ))}
        <div className="list-end" />
      </div>
    </div>
  );
}

function HomeScreen({ now, balance, mobile, go, onMenu, onSupport, onMarket, onChart }: HomeScreenProps) {
  const { markets, settings } = useAppData();
  const t = useT();
  // The bigger the balance, the smaller the amount is drawn, so it always fits the bar.
  const walletText = `₹${balance.toFixed(1)}`;
  const walletSize = walletText.length <= 7 ? 13 : walletText.length <= 9 ? 12 : 11;
  // The app name always shows whole on one line: its size follows the screen width, the name length and the wallet width.
  const nameShare = walletText.length <= 6 ? 40 : walletText.length <= 9 ? 36 : 31; // % of the screen width
  const nameSize = `min(22px, ${(nameShare / (Math.max(settings.appName.length, 8) * 0.58)).toFixed(2)}vw)`;
  return (
    <div className="phone">
      <header className="header">
        <button className="icon-btn" aria-label="Menu" onClick={onMenu}><Menu size={26} /></button>
        <img className="brand-ico" src="/shivam365-icon.png" alt="" />
        <h1 style={{ fontSize: nameSize }}>{settings.appName}</h1>
        <button className="wallet" style={{ fontSize: walletSize }} onClick={() => go('addmoney')}><Wallet size={Math.round(walletSize * 1.1)} /> {walletText}</button>
        <LanguageButton />
        <button className="icon-btn" aria-label="Notifications" onClick={() => go('notifications')}><Bell size={22} /></button>
      </header>
      <div className="ticker">
        <div className="ticker-track">
          {[0, 1].map((i) => <span key={i}>{settings.ticker}&nbsp;&nbsp;-&nbsp;&nbsp;</span>)}
        </div>
      </div>

      <Banner />
      {settings.texts.home && <div className="info-box home-info">{settings.texts.home}</div>}
      <div className="top-actions">
        <button className="pill-btn" onClick={() => go('starline')}><PlayCircle size={30} /> {t('STARLINE')}</button>
        <button className="pill-btn bright" onClick={() => go('jackpot')}><PlayCircle size={30} /> {t('JACKPOT')}</button>
      </div>
      <div className="contact">
        <span className="call"><Phone size={20} fill="#fff" /></span>
        <span className="number">+91 {mobile.slice(0, 5)} {mobile.slice(5)}</span>
        <button className="deposit" onClick={() => go('addmoney')}><Wallet size={22} /> {t('Deposit')}</button>
      </div>
      <div className="list">
        {markets.map((m) => <MarketCard key={m.id} market={m} running={isRunning(m, now)} onOpen={() => onMarket(m)} onChart={() => onChart(m)} />)}
        <div className="list-end" />
      </div>

      <nav className="nav">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`nav-item ${id === 'home' ? 'active' : ''}`}
            onClick={() => (id === 'support' ? onSupport() : go(id))}
          >
            <Icon size={id === 'home' ? 28 : 26} />
            <span>{t(label)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  const t = useT();
  const [token, setTokenState] = useState(getToken);
  const [me, setMe] = useState<Me | null>(null);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<View>('home');
  const [drawer, setDrawer] = useState(false);
  const [support, setSupport] = useState(false);
  const [market, setMarket] = useState<Market | null>(null);
  const [closed, setClosed] = useState(false);
  const [game, setGame] = useState('');
  const [chartMarket, setChartMarket] = useState<Market | null>(null);
  const [chartFrom, setChartFrom] = useState<'home' | 'chartmarkets'>('chartmarkets');
  const [now, setNow] = useState(new Date());
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [pull, setPull] = useState(0);
  const [slotKind, setSlotKind] = useState<SlotKind>('starline');
  const [slot, setSlot] = useState('');
  const [slotGames, setSlotGames] = useState<string[]>([]);
  const [slotGame, setSlotGame] = useState('');

  // The phone's Back button walks back through the screens the user opened, one step at a time.
  // `stack` mirrors the browser history (entry i = stack[i]); the first entry is a guard so that
  // Back on the home screen stays in the app instead of closing it.
  const stack = useRef<View[]>(['home']);
  const overlayOpen = useRef(false);
  overlayOpen.current = drawer || support || closed;
  useEffect(() => {
    history.replaceState({ guard: true }, '');
    history.pushState({ i: 0 }, '');
    const onPop = (e: PopStateEvent) => {
      const i = e.state?.i;
      if (typeof i !== 'number') { history.forward(); return; } // Back from home: stay in the app
      if (overlayOpen.current) { // Back closes an open menu / popup first, and keeps the screen
        overlayOpen.current = false;
        setDrawer(false); setSupport(false); setClosed(false);
        history.pushState({ i: stack.current.length - 1 }, '');
        return;
      }
      stack.current = stack.current.slice(0, i + 1);
      setView(stack.current[i] ?? 'home');
      window.scrollTo(0, 0);
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    let disposed = false;
    let listener: { remove: () => Promise<void> } | undefined;

    CapacitorApp.addListener('backButton', () => {
      window.history.back();
    }).then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        listener = handle;
      }
    });

    return () => {
      disposed = true;
      if (listener) void listener.remove();
    };
  }, []);

  const signOut = useCallback(() => {
    stack.current = ['home'];
    setToken(null);
    setTokenState(null);
    setMe(null);
    setDrawer(false);
    setView('home');
  }, []);
  useEffect(() => setUnauthorizedHandler(signOut), [signOut]);

  const [tick, setTick] = useState(0);
  const refreshMe = useCallback(async () => { setMe(await api<Me>('GET', '/me')); setTick((n) => n + 1); }, []);
  // Markets, settings and balance come from the server; refreshed every 30s so admin changes show up.
  const load = useCallback(async () => {
    try {
      const [m, s, u] = await Promise.all([
        api<Market[]>('GET', '/markets'),
        api<PublicSettings>('GET', '/settings'),
        api<Me>('GET', '/me'),
      ]);
      setMarkets(m);
      setSettings({ ...s, appName: brand(s.appName) });
      setMe(u);
      setTick((n) => n + 1);
      setLoadError('');
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, []);

  // Manual refresh: reload markets, settings and balance, and re-open the current screen so its lists reload too.
  const doRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    await load();
    setNow(new Date());
    setRefreshKey((k) => k + 1);
    setTimeout(() => setRefreshing(false), 500);
  };

  // Pull down from the top of any screen, then let go: the circle shows and the data reloads.
  const refreshRef = useRef(doRefresh);
  refreshRef.current = doRefresh;
  useEffect(() => {
    let startY = 0, dist = 0, active = false;
    const THRESHOLD = 70;
    const start = (e: TouchEvent) => {
      active = window.scrollY <= 0 && !overlayOpen.current;
      startY = e.touches[0].clientY; dist = 0;
    };
    const move = (e: TouchEvent) => {
      if (!active) return;
      const d = e.touches[0].clientY - startY;
      if (d <= 0) { dist = 0; setPull(0); return; }
      dist = d * 0.5; setPull(dist);
    };
    const end = () => {
      if (!active) return;
      active = false;
      const go = dist >= THRESHOLD;
      dist = 0; setPull(0);
      if (go) refreshRef.current();
    };
    addEventListener('touchstart', start, { passive: true });
    addEventListener('touchmove', move, { passive: true });
    addEventListener('touchend', end);
    addEventListener('touchcancel', end);
    return () => {
      removeEventListener('touchstart', start); removeEventListener('touchmove', move);
      removeEventListener('touchend', end); removeEventListener('touchcancel', end);
    };
  }, []);

  // The colours the admin picked.
  useEffect(() => { if (settings?.theme) setTheme(settings.theme); }, [settings?.theme.start, settings?.theme.end, settings?.theme.accent, settings?.theme.bg, settings?.theme.chart]);

  // Results-only mode (Active Mode off) uses the light blue of its header on every screen.
  const resultsMode = !!me && me.mode !== 'gaming';
  useEffect(() => { document.body.classList.toggle('results-mode', resultsMode); return () => document.body.classList.remove('results-mode'); }, [resultsMode]);

  // The browser tab title and the login screen use the name the admin set.
  useEffect(() => {
    if (!settings?.appName) return;
    document.title = settings.appName;
    try { localStorage.setItem(APP_NAME_KEY, settings.appName); } catch { /* not persisted */ }
  }, [settings?.appName]);

  useEffect(() => {
    if (!token) return;
    load();
    // Refreshed often so an admin's active/inactive and Auto Active changes show up quickly.
    const t = setInterval(() => { setNow(new Date()); load(); }, 10000);
    return () => clearInterval(t);
  }, [token, load]);

  if (!token) {
    return <Auth onAuthed={(t) => { setToken(t); setTokenState(t); setView('home'); }} />;
  }
  if (!me || !settings) {
    return (
      <div className="phone"><div className="empty">
        {loadError ? <><h3>{t('Could not load')}</h3><p>{loadError}</p><button className="auth-btn" style={{ maxWidth: 220 }} onClick={load}>{t('TRY AGAIN')}</button></> : <h3>{t('Loading...')}</h3>}
      </div></div>
    );
  }
  if (settings.maintenance.on) return <MaintenanceScreen message={settings.maintenance.message} onRetry={load} />;
  const balance = me.balance;
  const data: AppData = { me, markets, settings, refreshMe, tick };

  const go: Go = (id) => {
    setDrawer(false);
    overlayOpen.current = false;
    const s = stack.current;
    const seen = s.lastIndexOf(id);
    if (seen === s.length - 1) { /* already here */ }
    else if (seen >= 0) history.go(seen - (s.length - 1)); // a screen we came from: step back to it
    else { s.push(id); history.pushState({ i: s.length - 1 }, ''); setView(id); }
    window.scrollTo(0, 0);
  };
  const back = () => go('home');
  // Game types only open while the market is running; otherwise show the closed popup.
  const openMarket = (m: Market) => {
    if (!isRunning(m)) return setClosed(true);
    setMarket(m);
    go('games');
  };
  const logout = () => { api('POST', '/auth/logout').catch(() => { }); signOut(); };

  // Active Mode off (set by the admin, globally or for this account): results and the Matka chart only.
  const resultsOnly = me.mode !== 'gaming'; // fail closed: anything but an explicit 'gaming' from the server shows results only

  let screen;
  if (resultsOnly) {
    switch (view) {
      case 'chartmarkets':
        screen = <ChartMarketsScreen onBack={back} onPick={(m, t) => { setChartMarket(m); setChartFrom('chartmarkets'); go(t === 'jodi' ? 'jodichart' : 'panelchart'); }} />;
        break;
      case 'jodichart':
        screen = chartMarket ? <JodiChartScreen market={chartMarket} now={now} onBack={() => go('chartmarkets')} /> : null;
        break;
      case 'panelchart':
        screen = chartMarket ? <PanelChartScreen market={chartMarket} now={now} onBack={() => go('chartmarkets')} /> : null;
        break;
      case 'profile': screen = <ProfileScreen onBack={back} />; break;
      case 'privacy': screen = <PrivacyScreen onBack={back} />; break;
      default: screen = <ResultsHomeScreen onMenu={() => setDrawer(true)} />;
    }
  } else switch (view) {
    case 'home':
      screen = <HomeScreen now={now} balance={balance} mobile={me.mobile} go={go} onMenu={() => setDrawer(true)} onSupport={() => setSupport(true)} onMarket={openMarket}
        onChart={(m) => { setChartMarket(m); setChartFrom('home'); go('panelchart'); }} />;
      break;
    case 'bids': screen = <BidsScreen onBack={back} onOpen={go} />; break;
    case 'funds': screen = <FundsScreen onBack={back} onOpen={go} />; break;
    case 'addmoney': screen = <AddMoneyScreen balance={balance} onBack={back} />; break;
    case 'withdraw': screen = <WithdrawScreen balance={balance} onBack={back} />; break;
    case 'Add Fund History': screen = <FundHistoryScreen kind="deposit" onBack={() => go('funds')} />; break;
    case 'Withdraw Fund History': screen = <FundHistoryScreen kind="withdraw" onBack={() => go('funds')} />; break;
    case 'games':
      screen = market ? <GameTypesScreen market={market} onBack={back} onPick={(g) => { setGame(g); go('play'); }} /> : null;
      break;
    case 'play':
      screen = market ? <GamePlayScreen key={`${market.id}-${game}`} market={market} game={game} now={now} balance={balance} onBack={() => go('games')} onAddMoney={() => go('addmoney')} /> : null;
      break;
    case 'starline': case 'jackpot': {
      const kind: SlotKind = view === 'jackpot' ? 'jackpot' : 'starline';
      screen = <SlotsScreen kind={kind} onBack={back} onPick={(s, games) => {
        setSlotKind(kind); setSlot(s); setSlotGames(games);
        if (games.length === 1) { setSlotGame(games[0]); go('slotplay'); } else go('slotgames');
      }} />;
      break;
    }
    case 'slotgames':
      screen = <SlotGamesScreen kind={slotKind} slot={slot} games={slotGames} onBack={() => go(slotKind)} onPick={(g) => { setSlotGame(g); go('slotplay'); }} />;
      break;
    case 'slotplay':
      screen = <SlotPlayScreen key={`${slotKind}-${slot}-${slotGame}`} kind={slotKind} slot={slot} game={slotGame} balance={balance}
        onBack={() => go(slotGames.length === 1 ? slotKind : 'slotgames')} onAddMoney={() => go('addmoney')} />;
      break;
    case 'chart': screen = <ChartHubScreen onBack={back} onOpen={go} />; break;
    case 'chartmarkets':
      screen = <ChartMarketsScreen onBack={() => go('chart')} onPick={(m, t) => { setChartMarket(m); setChartFrom('chartmarkets'); go(t === 'jodi' ? 'jodichart' : 'panelchart'); }} />;
      break;
    case 'jodichart':
      screen = chartMarket ? <JodiChartScreen market={chartMarket} now={now} onBack={() => go('chartmarkets')} /> : null;
      break;
    case 'panelchart':
      screen = chartMarket ? <PanelChartScreen market={chartMarket} now={now} onBack={() => go(chartFrom)} /> : null;
      break;
    case 'starlinechart': screen = <StarlineChartScreen now={now} onBack={() => go('chart')} />; break;
    case 'disawarchart': screen = <DisawarChartScreen now={now} onBack={() => go('chart')} />; break;
    case 'gamerate': screen = <GameRateScreen onBack={back} />; break;
    case 'timetable': screen = <TimeTableScreen onBack={back} />; break;
    case 'settings': screen = <SettingsScreen onBack={back} />; break;
    case 'Bid History': screen = <BidHistoryScreen onBack={() => go('bids')} />; break;
    case 'Starline Bid History': screen = <BidHistoryScreen kind="starline" onBack={() => go('bids')} />; break;
    case 'Disawar Bid History': screen = <BidHistoryScreen kind="jackpot" onBack={() => go('bids')} />; break;
    case 'livechat': screen = <LiveChatScreen onBack={back} />; break;
    case 'passbook': screen = <PassbookScreen onBack={back} />; break;
    case 'howtoplay': screen = <HowToPlayScreen onBack={back} />; break;
    case 'notice': screen = <NoticeScreen onBack={back} />; break;
    case 'notifications': screen = <NotificationsScreen onBack={back} />; break;
    default: screen = <PlaceholderScreen title={view} onBack={back} />;
  }

  const keepsInput = view === 'play' || view === 'slotplay'; // never wipe a bid being typed
  return (
    <AppDataContext.Provider value={data}>
      <div key={keepsInput ? 'keep' : refreshKey} style={{ display: 'contents' }}>{screen}</div>
      {(pull > 0 || refreshing) && (
        <div className="pull-ind" style={{ transform: `translate(-50%, ${refreshing ? 70 : Math.min(pull, 110) - 40}px)` }}>
          <RefreshCw size={22} className={refreshing ? 'spin' : ''} style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }} />
        </div>
      )}
      <Drawer
        open={drawer}
        user={{ name: me.name, mobile: me.mobile }}
        onClose={() => setDrawer(false)}
        onNavigate={go}
        resultsOnly={resultsOnly}
        onLogout={logout}
      />
      {support && <SupportModal onClose={() => setSupport(false)} onChat={() => { setSupport(false); go('livechat'); }} />}
      {closed && <ClosedModal onClose={() => setClosed(false)} />}
    </AppDataContext.Provider>
  );
}
