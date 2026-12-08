/**
 * Decorative "recent top-ups" list for the Add Money screen: 2-3 names with an amount.
 *
 * The pick is derived from the date, so the same day always shows the same names (no flicker on
 * re-render) and the list changes at local midnight. There are CYCLE_DAYS different days; after
 * that the same sets repeat. Amounts are always at least 300. Nothing here touches real data.
 */
export interface RecentTopUp {
  name: string;
  amount: number;
}

const NAMES = [
  'Rahul', 'Vivek', 'Amit', 'Suraj', 'Pooja', 'Rohit', 'Ankit', 'Deepak', 'Sandeep', 'Vikas',
  'Neha', 'Priya', 'Manish', 'Sunil', 'Arjun', 'Karan', 'Nitin', 'Ravi', 'Ajay', 'Sachin',
  'Vishal', 'Pankaj', 'Anjali', 'Kavita', 'Rakesh', 'Tarun', 'Gaurav', 'Manoj', 'Shivam', 'Harsh',
];

/** Amount = 300 plus one of these, so the smallest figure shown is ₹300. */
const EXTRAS = [0, 100, 200, 300, 400, 500, 700, 900, 1200, 1700, 2000, 2700, 3000, 4000, 4700];

/** Days before the whole pattern starts again. */
export const CYCLE_DAYS = 14;

const MS_PER_DAY = 86_400_000;

/** Small deterministic PRNG (mulberry32): one seed always gives the same sequence. */
function random(seed: number): () => number {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Days since the epoch on the phone's own calendar, so the list flips at local midnight. */
function localDay(now: Date): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / MS_PER_DAY);
}

export function recentTopUps(now: Date = new Date()): RecentTopUp[] {
  const day = ((localDay(now) % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS;
  const next = random(day + 1);
  const count = next() < 0.4 ? 3 : 2;
  const pool = [...NAMES];
  const list: RecentTopUp[] = [];
  for (let i = 0; i < count; i++) {
    const [name] = pool.splice(Math.floor(next() * pool.length), 1);
    list.push({ name, amount: 300 + EXTRAS[Math.floor(next() * EXTRAS.length)] });
  }
  return list;
}
