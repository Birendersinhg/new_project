import { useEffect, useState, type ComponentType } from 'react';
import Layout from './Layout';
import Login from './Login';
import Dashboard from './pages/Dashboard';
import { UserList, UserDetails, ReferralReport } from './pages/Users';
import { DeclareResult, DisawarResult, GameNames, GameRates, StarlineResult } from './pages/Games';
import * as Reports from './pages/Reports';
import * as WalletPages from './pages/Wallet';
import * as Numbers from './pages/Numbers';
import { Notifications } from './pages/Notifications';
import { SupportChat } from './pages/SupportChat';
import * as SettingsPages from './pages/Settings';
import type { Go, PageParams, PageProps } from './types';
import { api, getToken, setToken, setUnauthorizedHandler } from './api';

const PAGES: Record<string, ComponentType<PageProps>> = {
  dashboards: Dashboard,
  user_management: UserList,
  'user-details': UserDetails,
  referrals: ReferralReport,
  declare_result: DeclareResult,
  starline_result: StarlineResult,
  disawar_result: DisawarResult,
  report_bid_history: Reports.BidHistory,
  report_sell: Reports.SellReport,
  report_winning: Reports.WinningReport,
  report_bid_win: Reports.BidWinReport,
  report_deposit: Reports.DepositReport,
  report_withdraw: Reports.WithdrawReport,
  report_auto_deposit: Reports.AutoDepositHistory,
  report_add_fund: Reports.AddFundReport,
  deposits: WalletPages.FundRequest,
  withdrawals: WalletPages.WithdrawRequest,
  add_fund_wallet: WalletPages.AddFund,
  bid_revert: WalletPages.BidRevert,
  game_names: GameNames,
  rates: GameRates,
  num_single: Numbers.SingleDigit,
  num_jodi: Numbers.JodiDigit,
  num_single_pana: Numbers.SinglePana,
  num_double_pana: Numbers.DoublePana,
  num_triple_pana: Numbers.TriplePana,
  num_half_sangam: Numbers.HalfSangam,
  num_full_sangam: Numbers.FullSangam,
  auto_active: SettingsPages.AutoActive,
  settings: SettingsPages.MainSettings,
  contact_settings: SettingsPages.ContactSettings,
  sliders: SettingsPages.SliderImages,
  how_to_play: SettingsPages.HowToPlay,
  notifications: Notifications,
  support_chat: SupportChat,
};

const readTab = () => new URLSearchParams(location.search).get('tab') || 'dashboards';

export default function App() {
  const [authed, setAuthed] = useState(() => !!getToken());
  const [tab, setTab] = useState(readTab);
  const [params, setParams] = useState<PageParams>({});

  // The phone's Back button goes back one page. The first entry is a guard, so Back on the first
  // page stays in the admin instead of closing it.
  useEffect(() => {
    history.replaceState({ guard: true }, '');
    history.pushState({}, '', location.search || '?tab=dashboards');
    const onPop = (e: PopStateEvent) => {
      if (e.state?.guard) { history.forward(); return; }
      setTab(readTab());
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const go: Go = (t, p = {}) => {
    setParams(p);
    setTab(t);
    if (t !== tab) history.pushState({}, '', `?tab=${t}`);
    scrollTo(0, 0);
  };
  const login = (token: string) => { setToken(token); setAuthed(true); };
  const logout = () => { api('POST', '/auth/logout').catch(() => {}); setToken(null); setAuthed(false); };
  useEffect(() => setUnauthorizedHandler(() => setAuthed(false)), []);

  if (!authed) return <Login onLogin={login} />;
  const Page = PAGES[tab] || Dashboard;
  return (
    <Layout tab={tab} go={go} onLogout={logout}>
      <Page go={go} params={params} />
    </Layout>
  );
}
