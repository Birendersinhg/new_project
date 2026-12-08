// Admin changes to single bids: edit the points of a winner, or delete a winner.
import { changeBalance, db, tx } from './db.ts';
import { settle } from './game.ts';
import { HttpError, int, requireAuth, route, type Ctx } from './http.ts';

const admin = (ctx: Ctx) => requireAuth(ctx, 'admin');

/**
 * Changes the points of one bid, then settles the market again. The stake was taken from the wallet
 * when the bid was placed, so the difference moves with the new points. Settlement only pays or
 * reverses the win difference. The app's bid history reads the same row, so the user sees the new
 * points there too.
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
  const diff = points - bid.points;
  const label = `${bid.game} ${bid.number}`;
  tx(() => {
    if (diff > 0) {
      const { balance } = db.prepare('SELECT balance FROM users WHERE id = ?').get(bid.user_id) as { balance: number };
      if (balance < diff) throw new HttpError(400, `The user has ${balance} points, which is not enough for ${points} points`);
      changeBalance(bid.user_id, -diff, `Stake raised: ${label} bid points ${bid.points} to ${points}`);
    } else if (diff < 0) {
      changeBalance(bid.user_id, -diff, `Stake lowered: ${label} bid points ${bid.points} to ${points}`);
    }
    db.prepare('UPDATE bids SET points = ? WHERE id = ?').run(points, id);
  });
  return { points, settled: await settle(bid.market_id, bid.date) };
});

/** Deletes one bid and takes back any win paid on it, so the user is no longer listed as a winner. */
route('DELETE', '/api/admin/bids', (ctx) => {
  admin(ctx);
  const id = int(ctx.query.get('id'), 'Bid');
  const bid = db.prepare('SELECT id, user_id, game, number, win_amount FROM bids WHERE id = ?').get(id) as
    { id: number; user_id: number; game: string; number: string; win_amount: number } | undefined;
  if (!bid) throw new HttpError(404, 'Bid not found');
  tx(() => {
    if (bid.win_amount > 0) {
      const { balance } = db.prepare('SELECT balance FROM users WHERE id = ?').get(bid.user_id) as { balance: number };
      const take = Math.min(balance, bid.win_amount);
      if (take > 0) changeBalance(bid.user_id, -take, `Win removed: ${bid.game} ${bid.number} bid deleted`);
    }
    db.prepare('DELETE FROM bids WHERE id = ?').run(id);
  });
  return { deleted: id };
});
