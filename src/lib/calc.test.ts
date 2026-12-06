import { describe, expect, it } from 'vitest';
import {
  balanceOf, burdens, detectMode, halfShare1, lastMonths, myShareFor, myShareOf, share1From, shiftMonth, summarizeByMonth,
} from './calc';
import type { Payment, Slot } from './types';

const pay = (amount: number, payer_slot: Slot, share_1: number, paid_on = '2026-12-01', category = '食費'): Payment => ({
  id: crypto.randomUUID(), pair_id: 'p', paid_on, description: '', amount, category,
  payer_slot, share_1, settlement_id: null, created_by: null, created_at: '', updated_at: '',
});

describe('halfShare1', () => {
  it('puts the odd yen on the payer', () => {
    expect(halfShare1(1001, 1)).toBe(501);
    expect(halfShare1(1001, 2)).toBe(500);
    expect(halfShare1(1000, 2)).toBe(500);
  });
});

describe('burdens', () => {
  it('splits by stored yen amount', () => {
    expect(burdens(pay(3000, 1, 1800))).toEqual({ 1: 1800, 2: 1200 });
  });
});

describe('balanceOf', () => {
  it('nets both directions', () => {
    // slot2 が 1001 を半分 (slot1 負担 500)、slot1 が 3000 で slot1 負担 1800 (slot2 負担 1200) → slot2 が slot1 に 700
    expect(balanceOf([pay(1001, 2, 500), pay(3000, 1, 1800)])).toEqual({ from: 2, to: 1, amount: 700 });
  });
  it('returns null when even', () => {
    expect(balanceOf([])).toBeNull();
    expect(balanceOf([pay(1000, 1, 500), pay(1000, 2, 500)])).toBeNull();
  });
  it('ignores what the payer bears alone', () => {
    expect(balanceOf([pay(800, 1, 800)])).toBeNull();
    expect(balanceOf([pay(800, 1, 0)])).toEqual({ from: 2, to: 1, amount: 800 });
  });
});

describe('split input', () => {
  it('computes my share for each mode', () => {
    expect(myShareFor('half', 1001, 1, 1, 0)).toBe(501); // 自分が払った → 端数は自分
    expect(myShareFor('half', 1001, 2, 1, 0)).toBe(500);
    expect(myShareFor('half', 1001, 2, 2, 0)).toBe(501); // slot 2 の自分が払った
    expect(myShareFor('mine', 3000, 1, 2, 0)).toBe(3000);
    expect(myShareFor('theirs', 3000, 1, 2, 0)).toBe(0);
    expect(myShareFor('custom', 3000, 1, 1, 1800)).toBe(1800);
    expect(myShareFor('custom', 3000, 1, 1, 5000)).toBe(3000); // 金額を超えない
  });
  it('round-trips through share_1 for both slots', () => {
    for (const mySlot of [1, 2] as Slot[]) {
      const s1 = share1From(1800, 3000, mySlot);
      expect(myShareOf({ amount: 3000, share_1: s1 }, mySlot)).toBe(1800);
    }
  });
  it('detects the input mode of a saved payment', () => {
    expect(detectMode(pay(1001, 1, 501), 1)).toBe('half');
    expect(detectMode(pay(3000, 1, 3000), 1)).toBe('mine');
    expect(detectMode(pay(3000, 1, 3000), 2)).toBe('theirs');
    expect(detectMode(pay(3000, 1, 1800), 2)).toBe('custom');
  });
});

describe('summarizeByMonth', () => {
  it('aggregates totals, payers, burdens and categories', () => {
    const s = summarizeByMonth([
      pay(1001, 2, 500, '2026-11-03'),
      pay(3000, 1, 1800, '2026-11-20', '光熱費'),
      pay(500, 1, 250, '2026-12-01'),
    ]);
    const nov = s.get('2026-11')!;
    expect(nov.total).toBe(4001);
    expect(nov.paid).toEqual({ 1: 3000, 2: 1001 });
    expect(nov.burden).toEqual({ 1: 2300, 2: 1701 });
    expect(nov.byCategory).toEqual({ 食費: 1001, 光熱費: 3000 });
    expect(s.get('2026-12')!.count).toBe(1);
  });
});

describe('months', () => {
  it('crosses year boundaries', () => {
    expect(lastMonths('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});
