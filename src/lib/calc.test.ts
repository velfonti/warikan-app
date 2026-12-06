import { describe, expect, it } from 'vitest';
import { balanceOf, burdens, lastMonths, myPctOf, otherShare, summarizeByMonth, toRatio1 } from './calc';
import type { Payment } from './types';

const pay = (amount: number, payer_slot: 1 | 2, ratio_1: number, paid_on = '2026-12-01', category = '食費'): Payment => ({
  id: crypto.randomUUID(), pair_id: 'p', paid_on, description: '', amount, category,
  payer_slot, ratio_1, settlement_id: null, created_by: null, created_at: '', updated_at: '',
});

describe('otherShare / burdens', () => {
  it('splits 50:50 with the remainder on the payer', () => {
    expect(otherShare(pay(1001, 2, 50))).toBe(500);
    expect(burdens(pay(1001, 2, 50))).toEqual({ 1: 500, 2: 501 });
    expect(burdens(pay(1001, 1, 50))).toEqual({ 1: 501, 2: 500 });
  });
  it('handles uneven ratios', () => {
    // slot1 負担 60%、slot1 が 3000 円払った → slot2 は 1200
    expect(burdens(pay(3000, 1, 60))).toEqual({ 1: 1800, 2: 1200 });
    // slot1 負担 60%、slot2 が 999 円払った → slot1 は floor(599.4)=599
    expect(burdens(pay(999, 2, 60))).toEqual({ 1: 599, 2: 400 });
  });
  it('handles all-on-one-side', () => {
    expect(burdens(pay(800, 1, 0))).toEqual({ 1: 0, 2: 800 });
    expect(burdens(pay(800, 1, 100))).toEqual({ 1: 800, 2: 0 });
  });
});

describe('balanceOf', () => {
  it('matches the database test case', () => {
    // DB のテストと同じ: slot2 が 1001 (50:50)、slot1 が 3000 (slot1 60%) → slot2 が slot1 に 700
    expect(balanceOf([pay(1001, 2, 50), pay(3000, 1, 60)])).toEqual({ from: 2, to: 1, amount: 700 });
  });
  it('returns null when even', () => {
    expect(balanceOf([])).toBeNull();
    expect(balanceOf([pay(1000, 1, 50), pay(1000, 2, 50)])).toBeNull();
  });
  it('points from slot 1 to slot 2 when slot 1 owes', () => {
    expect(balanceOf([pay(2000, 2, 50)])).toEqual({ from: 1, to: 2, amount: 1000 });
  });
});

describe('ratio conversion', () => {
  it('round-trips for both slots', () => {
    expect(toRatio1(60, 1)).toBe(60);
    expect(toRatio1(60, 2)).toBe(40);
    expect(myPctOf(toRatio1(30, 2), 2)).toBe(30);
  });
});

describe('summarizeByMonth', () => {
  it('aggregates totals, payers, burdens and categories', () => {
    const s = summarizeByMonth([
      pay(1001, 2, 50, '2026-11-03'),
      pay(3000, 1, 60, '2026-11-20', '光熱費'),
      pay(500, 1, 50, '2026-12-01'),
    ]);
    const nov = s.get('2026-11')!;
    expect(nov.total).toBe(4001);
    expect(nov.paid).toEqual({ 1: 3000, 2: 1001 });
    expect(nov.burden).toEqual({ 1: 2300, 2: 1701 });
    expect(nov.byCategory).toEqual({ 食費: 1001, 光熱費: 3000 });
    expect(s.get('2026-12')!.count).toBe(1);
  });
});

describe('lastMonths', () => {
  it('crosses year boundaries', () => {
    expect(lastMonths('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });
});
