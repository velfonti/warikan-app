import type { AppLink } from './types';

const BLOCKED = new Set(['javascript:', 'data:', 'vbscript:', 'file:', 'blob:', 'about:']);

/** href に入れてよい URL か（https とアプリの URL スキームだけ） */
export function safeUrl(url: string | undefined): string | null {
  if (!url) return null;
  const u = url.trim();
  const m = /^([a-z][a-z0-9+.-]*:)/i.exec(u);
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  if (BLOCKED.has(scheme) || scheme === 'http:') return null;
  return u;
}

export const shortcutUrl = (name: string) => `shortcuts://run-shortcut?name=${encodeURIComponent(name.trim())}`;

export function shortcutNameOf(url: string | undefined): string | null {
  if (!url?.startsWith('shortcuts://run-shortcut')) return null;
  try {
    return new URL(url.replace('shortcuts://', 'https://x/')).searchParams.get('name');
  } catch {
    return null;
  }
}

/** タップで開く URL。直接開く設定があればそれ、なければ App Store のページ */
export const launchUrl = (a: AppLink) => safeUrl(a.open_url) ?? safeUrl(a.store_url);

export interface StoreApp {
  name: string;
  seller: string;
  icon: string;
  store_url: string;
}

/** App Store（日本）でアプリを名前で探す */
export async function searchApps(term: string): Promise<StoreApp[]> {
  const url = `https://itunes.apple.com/search?country=jp&entity=software&limit=8&term=${encodeURIComponent(term)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = (await r.json()) as { results: { trackId: number; trackName: string; sellerName: string; artworkUrl100: string }[] };
  return j.results.map((x) => ({
    name: x.trackName,
    seller: x.sellerName,
    icon: x.artworkUrl100,
    store_url: `https://apps.apple.com/jp/app/id${x.trackId}`,
  }));
}

/** App Store の URL を貼り付けたとき用: id を取り出す */
export function storeIdOf(text: string): string | null {
  return /apps\.apple\.com\/.*?id(\d{6,})/.exec(text)?.[1] ?? null;
}

export async function lookupApp(id: string): Promise<StoreApp | null> {
  const r = await fetch(`https://itunes.apple.com/lookup?country=jp&id=${id}`);
  if (!r.ok) return null;
  const j = (await r.json()) as { results: { trackId: number; trackName: string; sellerName: string; artworkUrl100: string }[] };
  const x = j.results[0];
  return x ? { name: x.trackName, seller: x.sellerName, icon: x.artworkUrl100, store_url: `https://apps.apple.com/jp/app/id${x.trackId}` } : null;
}
