// Admin changes to single bids: edit the number or points of a winner, or delete a winner.
// Works for market bids and for Starline / Jackpot (Disawar) slot bids.
import { changeBalance, db, tx } from './db.ts';
import { canonicalNumber, gameKind, settle, settleSlot, type SlotKind } from './game.ts';
import { HttpError, int, requireAuth, route, type Ctx } from './http.ts';

const admin = (ctx: Ctx) => requireAuth(ctx, 'admin');

/** The bid number typed by the admin, changed into the app's own form (e.g. "821" -> "128"). */
function bidNumber(game: string, value: unknown): string {
  const raw = String(value ?? '').replace(/\s+/g, '');
  if (!raw) throw new HttpError(400, 'Enter a bid number');
  let canon: string | null = null;
  try {
    canon = canonicalNumber(gameKind(game), raw);
  } catch {
    canon = null;
  }
  if (!canon) throw new HttpError(400, `Enter a valid ${game} number`);
  return canon;
}

/** Moves the stake difference to the wallet: a higher bid takes more points, a lower bid gives points back. */
function moveStake(userId: number, oldPoints: number, points: number, label: string) {
  const diff = points - oldPoints;
  if (diff > 0) {
    const { balance } = db.prepare('SELECT balance FROM users WHERE id = ?').get(userId) as { balance: number };
    if (balance < diff) throw new HttpError(400, `The user has ${balance} points, which is not enough for ${points} points`);
    changeBalance(userId, -diff, `Stake raised: ${label} bid points ${oldPoints} to ${points}`);
  } else if (diff < 0) {
    changeBalance(userId, -diff, `Stake lowered: ${label} bid points ${oldPoints} to ${points}`);
  }
}

/** Takes back a payout when the bid is deleted; if the user already spent it, the balance stops at 0. */
function takeBackWin(userId: number, winAmount: number, remark: string) {
  if (!(winAmount > 0)) return;
  const { balance } = db.prepare('SELECT balance FROM users WHERE id = ?').get(userId) as { balance: number };
  const take = Math.min(balance, winAmount);
  if (take > 0) changeBalance(userId, -take, remark);
}

/**
 * Changes the number and points of one market bid, then settles the market again. The stake was taken
 * from the wallet when the bid was placed, so the difference moves with the new points. Settlement only
 * pays or reverses the win difference. The app's bid history reads the same row, so the user sees the
 * new number and points there too.
 */
route('PUT', '/api/admin/bids', async (ctx) => {
  admin(ctx);
  const id = int(ctx.body.id, 'Bid');
  const points = int(ctx.body.points, 'Points');
  if (points <= 0) throw new HttpError(400, 'Points must be more than 0');
  const bid = db.prepare('SELECT user_id, market_id, date, game, number, points, status FROM bids WHERE id = ?').get(id) as
    { user_id: number; market_id: number; date: string; game: string; number: string; points: number; status: string } | undefined;
  if (!bid) throw new HttpError(404, 'Bid not found');
  if (bid.status === 'reverted') throw new HttpError(400, 'A reverted bid cannot be changed');
  const number = bidNumber(bid.game, ctx.body.number ?? bid.number);
  tx(() => {
    moveStake(bid.user_id, bid.points, points, `${bid.game} ${number}`);
    db.prepare('UPDATE bids SET points = ?, number = ? WHERE id = ?').run(points, number, id);
  });
  return { points, number, settled: await settle(bid.market_id, bid.date) };
});

/** Deletes one market bid and takes back any win paid on it, so the user is no longer listed as a winner. */
route('DELETE', '/api/admin/bids', (ctx) => {
  admin(ctx);
  const id = int(ctx.query.get('id'), 'Bid');
  const bid = db.prepare('SELECT id, user_id, game, number, win_amount FROM bids WHERE id = ?').get(id) as
    { id: number; user_id: number; game: string; number: string; win_amount: number } | undefined;
  if (!bid) throw new HttpError(404, 'Bid not found');
  tx(() => {
    takeBackWin(bid.user_id, bid.win_amount, `Win removed: ${bid.game} ${bid.number} bid deleted`);
    db.prepare('DELETE FROM bids WHERE id = ?').run(id);
  });
  return { deleted: id };
});

// ---------- Starline / Jackpot (Disawar) slot bids ----------

/** Changes the number and points of one slot bid, then settles that slot again. */
route('PUT', '/api/admin/slot-bids', (ctx) => {
  admin(ctx);
  const id = int(ctx.body.id, 'Bid');
  const points = int(ctx.body.points, 'Points');
  if (points <= 0) throw new HttpError(400, 'Points must be more than 0');
  const bid = db.prepare('SELECT user_id, kind, date, slot, game, number, points, status FROM slot_bids WHERE id = ?').get(id) as
    { user_id: number; kind: string; date: string; slot: string; game: string; number: string; points: number; status: string } | undefined;
  if (!bid) throw new HttpError(404, 'Bid not found');
  if (bid.status === 'reverted') throw new HttpError(400, 'A reverted bid cannot be changed');
  const number = bidNumber(bid.game, ctx.body.number ?? bid.number);
  const label = `${bid.kind === 'starline' ? 'Starline' : 'Jackpot'} ${bid.slot} ${bid.game} ${number}`;
  const settled = tx(() => {
    moveStake(bid.user_id, bid.points, points, label);
    db.prepare('UPDATE slot_bids SET points = ?, number = ? WHERE id = ?').run(points, number, id);
    return settleSlot(bid.kind as SlotKind, bid.date, bid.slot);
  });
  return { points, number, settled };
});

/** Deletes one slot bid and takes back any win paid on it. */
route('DELETE', '/api/admin/slot-bids', (ctx) => {
  admin(ctx);
  const id = int(ctx.query.get('id'), 'Bid');
  const bid = db.prepare('SELECT id, user_id, kind, slot, game, number, win_amount FROM slot_bids WHERE id = ?').get(id) as
    { id: number; user_id: number; kind: string; slot: string; game: string; number: string; win_amount: number } | undefined;
  if (!bid) throw new HttpError(404, 'Bid not found');
  const label = `${bid.kind === 'starline' ? 'Starline' : 'Jackpot'} ${bid.slot} ${bid.game} ${bid.number}`;
  tx(() => {
    takeBackWin(bid.user_id, bid.win_amount, `Win removed: ${label} bid deleted`);
    db.prepare('DELETE FROM slot_bids WHERE id = ?').run(id);
  });
  return { deleted: id };
});
