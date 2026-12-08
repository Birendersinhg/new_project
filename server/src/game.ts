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
