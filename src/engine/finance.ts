/** Money is held in ₹ lakh (1 crore = 100 lakh), rounded to ₹1,000 (0.01 lakh) to avoid float drift. */
export const r2 = (x: number) => Math.round(x * 100) / 100;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const CRORE = 100;

export function fmtMoney(lakh: number, dp = 2): string {
  const neg = lakh < 0;
  const a = Math.abs(lakh);
  let s: string;
  if (a >= 100000) s = `₹${(a / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
  else if (a >= 100) s = `₹${(a / 100).toFixed(dp)} cr`;
  else if (a >= 1) s = `₹${a.toFixed(a >= 10 ? 1 : dp)} L`;
  else s = `₹${(a * 100).toFixed(0)}k`;
  return neg ? `-${s}` : s;
}
export const fmtPct = (x: number, dp = 1) => `${(x * 100).toFixed(dp)}%`;

/** post = investment / equity (equity as decimal). */
export function postMoney(amount: number, equity: number): number {
  if (!(equity > 0)) return Infinity;
  return amount / equity;
}
/** pre = post - investment. */
export function preMoney(amount: number, equity: number): number {
  return postMoney(amount, equity) - amount;
}
export function equityFor(amount: number, post: number): number {
  return post > 0 ? amount / post : 0;
}

export type Validation = { ok: true } | { ok: false; reason: string };
export function validateInvestment(cash: number, amount: number, equity: number, maxEquity = 0.49): Validation {
  if (!Number.isFinite(amount) || !Number.isFinite(equity)) return { ok: false, reason: 'Enter valid numbers.' };
  if (amount <= 0) return { ok: false, reason: 'Investment must be greater than zero.' };
  if (equity <= 0 || equity > 1) return { ok: false, reason: 'Equity must be between 0% and 100%.' };
  if (equity > maxEquity) return { ok: false, reason: `Founders will not sell more than ${Math.round(maxEquity * 100)}% in a single round.` };
  if (amount > cash + 1e-9) return { ok: false, reason: 'Insufficient available capital.' };
  return { ok: true };
}

export type Cap = Record<string, number>;
export const capTotal = (cap: Cap) => Object.values(cap).reduce((a, b) => a + b, 0);

/** Issue new shares: every existing holder is diluted pro-rata; new holders get `amount / (pre + amount)` in total. */
export function issueShares(cap: Cap, buyers: { id: string; amount: number }[], pre: number): Cap {
  const total = buyers.reduce((a, b) => a + b.amount, 0);
  if (total <= 0) return cap;
  const newPct = total / (pre + total);
  const out: Cap = {};
  for (const k of Object.keys(cap)) out[k] = cap[k] * (1 - newPct);
  for (const b of buyers) out[b.id] = (out[b.id] ?? 0) + newPct * (b.amount / total);
  return out;
}
export function normaliseCap(cap: Cap): Cap {
  const t = capTotal(cap);
  const out: Cap = {};
  for (const k of Object.keys(cap)) out[k] = cap[k] / t;
  return out;
}
