import type { Payment, Slot } from './types';

type PaymentLike = Pick<Payment, 'amount' | 'payer_slot' | 'share_1'>;

/** 各 slot の負担額 */
export function burdens(p: PaymentLike): Record<Slot, number> {
  return { 1: p.share_1, 2: p.amount - p.share_1 };
}

/** 支払っていない側の負担額（立て替えてもらった額） */
export function otherShare(p: PaymentLike): number {
  return burdens(p)[p.payer_slot === 1 ? 2 : 1];
}

/** 半分ずつのときの slot 1 の負担。1円の端数は払った人が持つ。DB の half_share_1 と同じ式。 */
export function halfShare1(amount: number, payer: Slot): number {
  const half = Math.floor(amount / 2);
  return payer === 1 ? amount - half : half;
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

// ── 負担の入力 ─────────────────────────────────────────
export type SplitMode = 'half' | 'mine' | 'theirs' | 'custom';

/** 自分の分（円） */
export function myShareOf(p: Pick<Payment, 'amount' | 'share_1'>, mySlot: Slot): number {
  return mySlot === 1 ? p.share_1 : p.amount - p.share_1;
}

/** 入力から自分の分を求める */
export function myShareFor(mode: SplitMode, amount: number, payer: Slot, mySlot: Slot, custom: number): number {
  switch (mode) {
    case 'half':
      return myShareOf({ amount, share_1: halfShare1(amount, payer) }, mySlot);
    case 'mine':
      return amount;
    case 'theirs':
      return 0;
    case 'custom':
      return Math.min(Math.max(custom, 0), amount);
  }
}

export function share1From(myShare: number, amount: number, mySlot: Slot): number {
  return mySlot === 1 ? myShare : amount - myShare;
}

/** 保存済みの支払いが、どの入力方法に当たるか */
export function detectMode(p: PaymentLike, mySlot: Slot): SplitMode {
  if (p.share_1 === halfShare1(p.amount, p.payer_slot)) return 'half';
  const mine = myShareOf(p, mySlot);
  if (mine === p.amount) return 'mine';
  if (mine === 0) return 'theirs';
  return 'custom';
}

// ── 集計 ───────────────────────────────────────────────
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

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
