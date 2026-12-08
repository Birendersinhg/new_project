/**
 * Decorative "recent top-ups" list for the Add Money screen: two names with an amount.
 *
 * The names come from a fixed shuffle of the pool below, shown two at a time and advancing once
 * every minute. When the whole shuffle has been shown (about an hour) it starts again from the
 * top, so the same cycle repeats for ever. The pick is derived from the clock, so re-renders in
 * the same minute always show the same pair and there is no flicker. Amounts are always at least
 * 300 and stay with their name. Nothing here touches real data.
 */
export interface RecentTopUp {
  name: string;
  amount: number;
}

const NAMES = [
  'Rahul', 'Vivek', 'Amit', 'Suraj', 'Pooja', 'Rohit', 'Ankit', 'Deepak', 'Sandeep', 'Vikas',
  'Neha', 'Priya', 'Manish', 'Sunil', 'Arjun', 'Karan', 'Nitin', 'Ravi', 'Ajay', 'Sachin',
  'Vishal', 'Pankaj', 'Anjali', 'Kavita', 'Rakesh', 'Tarun', 'Gaurav', 'Manoj', 'Shivam', 'Harsh',
  'Abhishek', 'Aditya', 'Akash', 'Akshay', 'Alok', 'Aman', 'Amol', 'Anand', 'Anil', 'Ankita',
  'Anup', 'Ashish', 'Ashok', 'Avinash', 'Balaji', 'Bhavesh', 'Chandan', 'Chetan', 'Dinesh', 'Divya',
  'Farhan', 'Ganesh', 'Gopal', 'Harish', 'Hemant', 'Imran', 'Jagdish', 'Jatin', 'Jayesh', 'Jitendra',
  'Kamal', 'Karthik', 'Kiran', 'Kuldeep', 'Lakshmi', 'Lalit', 'Mahesh', 'Meena', 'Mohan', 'Mukesh',
  'Nanda', 'Naresh', 'Naveen', 'Neeraj', 'Nikhil', 'Nilesh', 'Omkar', 'Paras', 'Pradeep', 'Prakash',
  'Pranav', 'Prashant', 'Pratik', 'Prem', 'Puneet', 'Raghav', 'Rajat', 'Rajesh', 'Raju', 'Ramesh',
  'Randeep', 'Ranjit', 'Rohan', 'Sagar', 'Sahil', 'Salman', 'Sameer', 'Sangeeta', 'Sanjay', 'Santosh',
  'Sarita', 'Satish', 'Saurabh', 'Shalini', 'Shankar', 'Sharad', 'Shashi', 'Shilpa', 'Shruti', 'Siddharth',
  'Sohan', 'Sonal', 'Sonali', 'Sourabh', 'Srikant', 'Subhash', 'Sudhir', 'Sujit', 'Sumit', 'Suman',
  'Suresh', 'Swati', 'Tanmay', 'Tejas', 'Uday', 'Umesh', 'Usha', 'Varun', 'Ved', 'Vijay',
  'Vinay', 'Vinod', 'Vipin', 'Vishnu', 'Yogesh', 'Yash', 'Zaid', 'Rekha', 'Radha', 'Sneha',
  'Nisha', 'Ritu', 'Poonam', 'Preeti', 'Madhu', 'Megha', 'Payal', 'Sapna', 'Archana', 'Aarti',
  'Bharti', 'Chitra', 'Damini', 'Ekta', 'Gauri', 'Ishita', 'Jaya', 'Kanchan', 'Lata', 'Mamta',
  'Nidhi', 'Pallavi', 'Rashmi', 'Seema', 'Shweta', 'Trupti', 'Vandana', 'Varsha',
];

/** Amount = 300 plus one of these, so every figure shown is above ₹300. */
const EXTRAS = [100, 200, 300, 400, 500, 700, 900, 1200, 1700, 2000, 2700, 3000, 4000, 4700];

/** How long each pair stays on screen. */
export const ROTATE_MS = 60_000;

/** Names shown at once. */
export const PER_SLOT = 2;

/** Small deterministic PRNG (mulberry32): one seed always gives the same sequence. */
function random(seed: number): () => number {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One fixed shuffle of the whole pool; every cycle walks this same order again. */
const ORDER: string[] = (() => {
  const list = [...NAMES];
  const next = random(0x5eed);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
})();

/** Amount that belongs to a name, so a name always shows the same figure when it comes round. */
const AMOUNT_OF = new Map<string, number>(ORDER.map((name, i) => {
  const next = random(i * 977 + 31);
  return [name, 300 + EXTRAS[Math.floor(next() * EXTRAS.length)]];
}));

/** Minutes before the whole shuffled pool has been shown and the cycle starts again. */
export const CYCLE_MINUTES = Math.ceil(ORDER.length / PER_SLOT);

export function recentTopUps(now: Date = new Date()): RecentTopUp[] {
  const minutes = Math.floor(now.getTime() / ROTATE_MS);
  const slot = ((minutes % CYCLE_MINUTES) + CYCLE_MINUTES) % CYCLE_MINUTES;
  const list: RecentTopUp[] = [];
  for (let i = 0; i < PER_SLOT; i++) {
    const name = ORDER[(slot * PER_SLOT + i) % ORDER.length];
    list.push({ name, amount: AMOUNT_OF.get(name) ?? 300 });
  }
  return list;
}
