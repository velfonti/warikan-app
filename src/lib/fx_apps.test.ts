import { describe, expect, it } from 'vitest';
import { launchUrl, safeUrl, shortcutNameOf, shortcutUrl, storeIdOf } from './apps';
import { formatForeign, toYen } from './fx';

describe('fx', () => {
  it('converts to whole yen', () => {
    expect(toYen(25, 161.05)).toBe(4026);
    expect(toYen(12.5, 150)).toBe(1875);
  });
  it('formats foreign amounts with the currency decimals', () => {
    expect(formatForeign(25, 'USD')).toBe('$25.00');
    expect(formatForeign(12000, 'KRW')).toBe('₩12,000');
  });
});

describe('apps', () => {
  it('only allows https and app schemes', () => {
    expect(safeUrl('https://apps.apple.com/jp/app/id1')).toBe('https://apps.apple.com/jp/app/id1');
    expect(safeUrl('paypay://')).toBe('paypay://');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl(' JavaScript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeUrl('http://example.com')).toBeNull();
    expect(safeUrl('nope')).toBeNull();
  });
  it('round-trips shortcut names', () => {
    const u = shortcutUrl('銀行を開く');
    expect(shortcutNameOf(u)).toBe('銀行を開く');
    expect(shortcutNameOf('paypay://')).toBeNull();
  });
  it('prefers the direct url, else the store page', () => {
    expect(launchUrl({ name: 'a', store_url: 'https://apps.apple.com/jp/app/id1', open_url: 'paypay://' })).toBe('paypay://');
    expect(launchUrl({ name: 'a', store_url: 'https://apps.apple.com/jp/app/id1', open_url: 'javascript:x' })).toBe('https://apps.apple.com/jp/app/id1');
  });
  it('reads the id from an App Store link', () => {
    expect(storeIdOf('https://apps.apple.com/jp/app/%E3%82%B9/id1600388981?l=en')).toBe('1600388981');
  });
});
