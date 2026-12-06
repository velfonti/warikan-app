export type Slot = 1 | 2;

// 色は淡い背景で検証済み（隣り合う色が色覚によらず見分けられる順）。[明るい側, 濃い側]
export const CATEGORIES = [
  { name: '食費', icon: 'food', colors: ['#3BE0A6', '#10B981'] },
  { name: '消耗品費', icon: 'cart', colors: ['#A395EA', '#7B6AD0'] },
  { name: '家賃', icon: 'home', colors: ['#F7C15A', '#E59A1A'] },
  { name: '光熱費', icon: 'bolt', colors: ['#45BDF2', '#0E8FD6'] },
  { name: 'その他', icon: 'box', colors: ['#B7C1CE', '#8995A6'] },
] as const;
export type Category = (typeof CATEGORIES)[number]['name'];
export type CategoryInfo = (typeof CATEGORIES)[number];

export function categoryInfo(name: string): CategoryInfo {
  return CATEGORIES.find((c) => c.name === name) ?? CATEGORIES[4];
}
export function categoryGradient(name: string): string {
  const [a, b] = categoryInfo(name).colors;
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export interface Pair {
  id: string;
  invite_code: string;
  created_at: string;
}

export interface Member {
  pair_id: string;
  slot: Slot;
  user_id: string;
  display_name: string;
  joined_at: string;
  apps?: AppLink[];
}

/** 精算画面から開くアプリ */
export interface AppLink {
  name: string;
  store_url: string; // App Store のページ（入っていれば「開く」が出る）
  open_url?: string; // 直接開く URL（shortcuts://run-shortcut?name=… や paypay:// など）
  icon?: string;
}

export interface Payment {
  id: string;
  pair_id: string;
  paid_on: string; // YYYY-MM-DD
  description: string;
  amount: number;
  category: string;
  payer_slot: Slot;
  share_1: number; // slot 1 が負担する金額（円）。slot 2 は amount - share_1
  currency?: string; // 'JPY' または外貨。amount は常に円
  foreign_amount?: number | null;
  fx_rate?: number | null;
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
  'paid_on' | 'description' | 'amount' | 'category' | 'payer_slot' | 'share_1'
> & { currency: string; foreign_amount: number | null; fx_rate: number | null };
