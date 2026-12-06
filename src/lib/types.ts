export type Slot = 1 | 2;

export const CATEGORIES = [
  { name: '食費', emoji: '🍽' },
  { name: '消耗品費', emoji: '🛒' },
  { name: '家賃', emoji: '🏠' },
  { name: '光熱費', emoji: '💡' },
  { name: 'その他', emoji: '📦' },
] as const;
export type Category = (typeof CATEGORIES)[number]['name'];

export function categoryEmoji(name: string): string {
  return CATEGORIES.find((c) => c.name === name)?.emoji ?? '📦';
}

export interface Pair {
  id: string;
  default_ratio_1: number;
  invite_code: string;
  created_at: string;
}

export interface Member {
  pair_id: string;
  slot: Slot;
  user_id: string;
  display_name: string;
  joined_at: string;
}

export interface Payment {
  id: string;
  pair_id: string;
  paid_on: string; // YYYY-MM-DD
  description: string;
  amount: number;
  category: string;
  payer_slot: Slot;
  ratio_1: number; // slot 1 が負担する割合（%）
  settlement_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Settlement {
  id: string;
  pair_id: string;
  settled_at: string;
  amount: number;
  from_slot: Slot | null;
  to_slot: Slot | null;
  created_by: string | null;
}

export type PaymentInput = Pick<
  Payment,
  'paid_on' | 'description' | 'amount' | 'category' | 'payer_slot' | 'ratio_1'
>;
