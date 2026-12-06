import type { Payment, Slot } from './types';

type PaymentLike = Pick<Payment, 'amount' | 'payer_slot' | 'ratio_1'>;

/** 支払っていない側の負担額（1円未満切り捨て。端数は支払った人が負担）。DB の other_share と同じ式。 */
export function otherShare(p: PaymentLike): number {
  const pct = p.payer_slot === 1 ? 100 - p.ratio_1 : p.ratio_1;
  return Math.floor((p.amount * pct) / 100);
}

/** 各 slot の負担額 */
export function burdens(p: PaymentLike): Record<Slot, number> {
  const other = otherShare(p);
  return p.payer_slot === 1
    ? { 1: p.amount - other, 2: other }
    : { 1: other, 2: p.amount - other };
}

export interface Balance {
  from: Slot;
  to: Slot;
  amount: number;
}

/** 精算額。null なら貸し借りなし。DB の pair_balance と同じ結果になる。 */
export function balanceOf(payments: PaymentLike[]): Balance | null {
  let net = 0; // > 0: slot 2 が slot 1 に払う
  for (const p of payments) {
    net += p.payer_slot === 1 ? otherShare(p) : -otherShare(p);
  }
  if (net === 0) return null;
  return net > 0 ? { from: 2, to: 1, amount: net } : { from: 1, to: 2, amount: -net };
}

/** 「自分の負担割合」⇔ ratio_1 の変換 */
export function toRatio1(myPct: number, mySlot: Slot): number {
  return mySlot === 1 ? myPct : 100 - myPct;
}
export function myPctOf(ratio1: number, mySlot: Slot): number {
  return mySlot === 1 ? ratio1 : 100 - ratio1;
}

export interface MonthSummary {
  month: string; // YYYY-MM
  total: number;
  paid: Record<Slot, number>;
  burden: Record<Slot, number>;
  byCategory: Record<string, number>;
  count: number;
}

export function summarizeByMonth(payments: Payment[]): Map<string, MonthSummary> {
  const map = new Map<string, MonthSummary>();
  for (const p of payments) {
    const month = p.paid_on.slice(0, 7);
    let s = map.get(month);
    if (!s) {
      s = { month, total: 0, paid: { 1: 0, 2: 0 }, burden: { 1: 0, 2: 0 }, byCategory: {}, count: 0 };
      map.set(month, s);
    }
    const b = burdens(p);
    s.total += p.amount;
    s.paid[p.payer_slot] += p.amount;
    s.burden[1] += b[1];
    s.burden[2] += b[2];
    s.byCategory[p.category] = (s.byCategory[p.category] ?? 0) + p.amount;
    s.count += 1;
  }
  return map;
}

/** 基準月から遡って n か月分の YYYY-MM（古い順） */
export function lastMonths(base: string, n: number): string[] {
  const [y, m] = base.split('-').map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}
