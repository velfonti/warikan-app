// 外貨と為替レート。金額の計算・精算・集計はすべて円で行い、外貨は記録と表示のために持つ。

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

export const JPY: CurrencyInfo = { code: 'JPY', name: '日本円', symbol: '¥', decimals: 0 };

export const CURRENCIES: CurrencyInfo[] = [
  JPY,
  { code: 'USD', name: '米ドル', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'ユーロ', symbol: '€', decimals: 2 },
  { code: 'GBP', name: '英ポンド', symbol: '£', decimals: 2 },
  { code: 'KRW', name: '韓国ウォン', symbol: '₩', decimals: 0 },
  { code: 'TWD', name: '台湾ドル', symbol: 'NT$', decimals: 0 },
  { code: 'CNY', name: '人民元', symbol: '元', decimals: 2 },
  { code: 'HKD', name: '香港ドル', symbol: 'HK$', decimals: 2 },
  { code: 'THB', name: 'タイバーツ', symbol: '฿', decimals: 2 },
  { code: 'SGD', name: 'シンガポールドル', symbol: 'S$', decimals: 2 },
  { code: 'VND', name: 'ベトナムドン', symbol: '₫', decimals: 0 },
  { code: 'PHP', name: 'フィリピンペソ', symbol: '₱', decimals: 2 },
  { code: 'MYR', name: 'マレーシアリンギット', symbol: 'RM', decimals: 2 },
  { code: 'IDR', name: 'インドネシアルピア', symbol: 'Rp', decimals: 0 },
  { code: 'AUD', name: '豪ドル', symbol: 'A$', decimals: 2 },
  { code: 'NZD', name: 'NZドル', symbol: 'NZ$', decimals: 2 },
  { code: 'CAD', name: 'カナダドル', symbol: 'C$', decimals: 2 },
  { code: 'CHF', name: 'スイスフラン', symbol: 'CHF', decimals: 2 },
];

export function currencyInfo(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? { code, name: code, symbol: code, decimals: 2 };
}

export function formatForeign(amount: number, code: string): string {
  const c = currencyInfo(code);
  return `${c.symbol}${amount.toLocaleString('ja-JP', { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals })}`;
}

/** 外貨額 × レート を円に（四捨五入） */
export function toYen(foreign: number, rate: number): number {
  return Math.round(foreign * rate);
}

export interface Rate {
  rate: number; // 1 外貨 = rate 円
  date: string; // レートの日付（休日は直前の営業日）
}

// 欧州中央銀行の公表値（Frankfurter）。載っていない通貨は fawazahmed0/currency-api。
const ECB = new Set(['USD', 'EUR', 'GBP', 'KRW', 'CNY', 'HKD', 'THB', 'SGD', 'PHP', 'MYR', 'IDR', 'AUD', 'NZD', 'CAD', 'CHF']);
const cache = new Map<string, Promise<Rate>>();

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function fromEcb(code: string, date: string | 'latest'): Promise<Rate> {
  const j = (await getJson(`https://api.frankfurter.dev/v1/${date}?base=${code}&symbols=JPY`)) as { date: string; rates: { JPY?: number } };
  if (!j.rates?.JPY) throw new Error('no rate');
  return { rate: j.rates.JPY, date: j.date };
}

async function fromCommunity(code: string, date: string | 'latest'): Promise<Rate> {
  const c = code.toLowerCase();
  const j = (await getJson(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/${c}.min.json`)) as Record<string, unknown> & { date: string };
  const rate = (j[c] as Record<string, number> | undefined)?.jpy;
  if (!rate) throw new Error('no rate');
  return { rate, date: j.date };
}

/** その日の 1 外貨あたりの円。今日や未来の日付は最新の値。 */
export function fetchRate(code: string, date: string, today: string): Promise<Rate> {
  const day = date >= today ? 'latest' : date;
  const key = `${code}:${day}`;
  let p = cache.get(key);
  if (!p) {
    const tries = ECB.has(code)
      ? [() => fromEcb(code, day), () => fromCommunity(code, day), () => fromCommunity(code, 'latest')]
      : [() => fromCommunity(code, day), () => fromCommunity(code, 'latest')];
    p = (async () => {
      let last: unknown;
      for (const t of tries) {
        try {
          return await t();
        } catch (e) {
          last = e;
        }
      }
      throw last;
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

const PREF_KEY = 'warikan_currency';
export const savedCurrency = () => localStorage.getItem(PREF_KEY) ?? 'JPY';
export const saveCurrency = (code: string) => localStorage.setItem(PREF_KEY, code);
