// Bid validation and result settlement. Uses the app's own matka rules so both sides always agree.
import { GAME_KIND, ankOf, normalizePana, panaKind, type GameKind } from '../../app/src/matka.ts';
import { changeBalance, db, getSetting, tx } from './db.ts';

export type Rates = Record<'single' | 'jodi' | 'sp' | 'dp' | 'tp' | 'half' | 'full', number>;
export const getRates = (): Rates => JSON.parse(getSetting('rates')) as Rates;

/** Games that need both sessions' results, so they can only be played before the market opens. */
export const OPEN_ONLY: GameKind[] = ['jodi', 'half', 'full'];

export function gameKind(game: string): GameKind {
  const kind = GAME_KIND[game];
  if (!kind) throw new Error(`Unknown game: ${game}`);
  return kind;
}

const isDigit = (s: string) => /^\d$/.test(s);
const pana = (s: string) => {
  const p = normalizePana(s);
  return p && panaKind(p) ? p : null;
};

/** Returns the canonical bid number for this game, or null if it is not a valid number for it. */
export function canonicalNumber(kind: GameKind, number: string): string | null {
  const n = String(number).trim();
  switch (kind) {
    case 'single': return isDigit(n) ? n : null;
    case 'jodi': return /^\d{2}$/.test(n) ? n : null;
    case 'sp': case 'dp': case 'tp': {
      const p = pana(n);
      return p && panaKind(p) === { sp: 'SP', dp: 'DP', tp: 'TP' }[kind] ? p : null;
    }
    case 'spdptp': return pana(n);
    case 'spmotor': { const p = pana(n); return p && panaKind(p) === 'SP' ? p : null; }
    case 'dpmotor': { const p = pana(n); return p && panaKind(p) === 'DP' ? p : null; }
    case 'half': {
      const [x, y] = n.split('-');
      if (x && y && isDigit(x) && pana(y)) return `${x}-${pana(y)}`;
      if (x && y && pana(x) && isDigit(y)) return `${pana(x)}-${y}`;
      return null;
    }
    case 'full': {
      const [x, y] = n.split('-');
      return x && y && pana(x) && pana(y) ? `${pana(x)}-${pana(y)}` : null;
    }
  }
}

interface ResultRow { open_pana: string | null; close_pana: string | null }
interface BidRow { id: number; user_id: number; game: string; session: string | null; number: string; points: number; status: string; win_amount: number }

/** Win amount for a bid, null while the result it depends on is not declared, 0 if it lost. */
export function outcome(bid: Pick<BidRow, 'game' | 'session' | 'number' | 'points'>, r: ResultRow | undefined, rates: Rates): number | null {
  const kind = gameKind(bid.game);
  const O = r?.open_pana ?? null, C = r?.close_pana ?? null;
  const pay = (key: keyof Rates) => Math.floor((bid.points * rates[key]) / 10);
  const sessionPana = bid.session === 'Open' ? O : C;

  switch (kind) {
    case 'single':
      if (!sessionPana) return null;
      return bid.number === ankOf(sessionPana) ? pay('single') : 0;
    case 'sp': case 'dp': case 'tp': case 'spdptp': case 'spmotor': case 'dpmotor': {
      if (!sessionPana) return null;
      const key = ({ SP: 'sp', DP: 'dp', TP: 'tp' } as const)[panaKind(bid.number)!];
      return bid.number === sessionPana ? pay(key) : 0;
    }
    case 'jodi':
      if (!O || !C) return null;
      return bid.number === ankOf(O) + ankOf(C) ? pay('jodi') : 0;
    case 'half': {
      if (!O || !C) return null;
      const [x, y] = bid.number.split('-');
      const win = x.length === 1 ? x === ankOf(O) && y === C : x === O && y === ankOf(C);
      return win ? pay('half') : 0;
    }
    case 'full': {
      if (!O || !C) return null;
      const [x, y] = bid.number.split('-');
      return x === O && y === C ? pay('full') : 0;
    }
  }
}

/** Bids settled per transaction, so a big market never holds the write lock for long. */
export const SETTLE_BATCH = 500;

/**
 * Brings every bid of a market/date in line with its current result. Safe to run any number of times:
 * declaring, correcting or deleting a result only pays or reverses the difference.
 *
 * Commits in batches of SETTLE_BATCH bids and yields to the event loop between them, so a market with
 * thousands of bids no longer freezes the API while it settles. Callers must NOT wrap this in tx().
 */
export async function settle(marketId: number, date: string): Promise<{ won: number; lost: number; pending: number }> {
  const result = db.prepare('SELECT open_pana, close_pana FROM results WHERE market_id = ? AND date = ?').get(marketId, date) as ResultRow | undefined;
  const market = db.prepare('SELECT name FROM markets WHERE id = ?').get(marketId) as { name: string };
  const bids = db.prepare('SELECT id, user_id, game, session, number, points, status, win_amount FROM bids WHERE market_id = ? AND date = ? AND status != \'reverted\'')
    .all(marketId, date) as unknown as BidRow[];
  const rates = getRates();
  const count = { won: 0, lost: 0, pending: 0 };

  for (let start = 0; start < bids.length; start += SETTLE_BATCH) {
    const batch = bids.slice(start, start + SETTLE_BATCH);
    // A batch is all-or-nothing: if paying one bid fails, that batch rolls back and can be re-run later.
    const done = tx(() => {
      const update = db.prepare('UPDATE bids SET status = ?, win_amount = ? WHERE id = ?');
      const tally = { won: 0, lost: 0, pending: 0 };
      for (const bid of batch) {
        const win = outcome(bid, result, rates);
        const status = win === null ? 'pending' : win > 0 ? 'won' : 'lost';
        const amount = win ?? 0;
        tally[status as keyof typeof tally]++;
        if (status === bid.status && amount === bid.win_amount) continue;
        // Reverse any earlier payout first, then pay the new one. Reversal may take the balance to what it was.
        if (bid.win_amount > 0) reverseWin(bid.user_id, bid.win_amount, `Result corrected: ${market.name} ${bid.game} ${bid.number}`);
        if (amount > 0) changeBalance(bid.user_id, amount, `Win: ${market.name} ${bid.game} ${bid.number}`);
        update.run(status, amount, bid.id);
      }
      return tally;
    });
    count.won += done.won;
    count.lost += done.lost;
    count.pending += done.pending;
    // Hand the thread back so other requests are served between batches.
    if (start + SETTLE_BATCH < bids.length) await new Promise((resolve) => setImmediate(resolve));
  }
  return count;
}

/** Takes back a payout; if the user already spent it, the balance stops at 0 rather than failing the correction. */
function reverseWin(userId: number, amount: number, remark: string) {
  const { balance } = db.prepare('SELECT balance FROM users WHERE id = ?').get(userId) as { balance: number };
  const take = Math.min(balance, amount);
  if (take > 0) changeBalance(userId, -take, remark);
}

// ---------- Starline and Jackpot (Gali Disawar) time slots ----------
export type SlotKind = 'starline' | 'jackpot';
export const STARLINE_SLOTS = ['10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM',
  '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM', '9:00 PM', '10:00 PM', '11:00 PM'];
export const JACKPOT_SLOTS = ['10:30 AM', '11:30 AM', '12:30 PM', '1:30 PM', '2:30 PM', '3:30 PM', '4:30 PM',
  '5:00 PM', '5:30 PM', '6:30 PM', '7:30 PM', '8:30 PM', '9:30 PM', '10:30 PM', '11:30 PM'];
export const slotsOf = (kind: SlotKind) => (kind === 'starline' ? STARLINE_SLOTS : JACKPOT_SLOTS);
export const SLOT_GAMES: Record<SlotKind, string[]> = {
  starline: ['Single Digit', 'Single Pana', 'Double Pana', 'Triple Pana'],
  jackpot: ['Jodi'],
};

/** "1:30 PM" -> minutes since midnight. */
export const slotMinutes = (slot: string): number => {
  const [time, ap] = slot.split(' ');
  const [h, m] = time.split(':').map(Number);
  return ((h % 12) + (ap === 'PM' ? 12 : 0)) * 60 + m;
};

export type SlotRates = Record<'starSingle' | 'starSp' | 'starDp' | 'starTp' | 'jackpotJodi', number>;
export const getSlotRates = (): SlotRates => JSON.parse(getSetting('slot_rates')) as SlotRates;

const SLOT_RATE_KEY: Record<string, keyof SlotRates> = {
  'Single Digit': 'starSingle', 'Single Pana': 'starSp', 'Double Pana': 'starDp', 'Triple Pana': 'starTp', Jodi: 'jackpotJodi',
};

/** Win amount for a slot bid; null while the slot has no result, 0 if it lost. `result` is the slot's pana (Starline) or jodi (Jackpot). */
export function slotOutcome(game: string, number: string, points: number, result: string | undefined, rates: SlotRates): number | null {
  if (!result) return null;
  const hit = game === 'Single Digit' ? number === ankOf(result) : number === result;
  return hit ? Math.floor((points * rates[SLOT_RATE_KEY[game]]) / 10) : 0;
}

interface SlotBidRow { id: number; user_id: number; game: string; number: string; points: number; status: string; win_amount: number }

/** Brings every bid of one slot in line with its current result, paying or reversing only the difference. Run inside a transaction. */
export function settleSlot(kind: SlotKind, date: string, slot: string): { won: number; lost: number; pending: number } {
  const table = kind === 'starline' ? 'starline_results' : 'disawar_results';
  const col = kind === 'starline' ? 'pana' : 'jodi';
  const row = db.prepare(`SELECT ${col} AS value FROM ${table} WHERE date = ? AND slot = ?`).get(date, slot) as { value: string } | undefined;
  const bids = db.prepare("SELECT id, user_id, game, number, points, status, win_amount FROM slot_bids WHERE kind = ? AND date = ? AND slot = ? AND status != 'reverted'")
    .all(kind, date, slot) as unknown as SlotBidRow[];
  const rates = getSlotRates();
  const label = `${kind === 'starline' ? 'Starline' : 'Jackpot'} ${slot}`;
  const update = db.prepare('UPDATE slot_bids SET status = ?, win_amount = ? WHERE id = ?');
  const count = { won: 0, lost: 0, pending: 0 };
  for (const bid of bids) {
    const win = slotOutcome(bid.game, bid.number, bid.points, row?.value, rates);
    const status = win === null ? 'pending' : win > 0 ? 'won' : 'lost';
    const amount = win ?? 0;
    count[status as keyof typeof count]++;
    if (status === bid.status && amount === bid.win_amount) continue;
    if (bid.win_amount > 0) reverseWin(bid.user_id, bid.win_amount, `Result corrected: ${label} ${bid.game} ${bid.number}`);
    if (amount > 0) changeBalance(bid.user_id, amount, `Win: ${label} ${bid.game} ${bid.number}`);
    update.run(status, amount, bid.id);
  }
  return count;
}
