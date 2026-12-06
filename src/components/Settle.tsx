import { useEffect, useState } from 'react';
import type { Balance } from '../lib/calc';
import { errorMessage, formatShortDate, formatYen } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { Payment } from '../lib/types';
import type { People } from '../lib/usePairData';
import { Icon } from './Icon';
import { useToast } from './Toast';

// 東京スター銀行「スターダイレクトアプリ」。入っていれば App Store のページに「開く」が出る。
export const BANK_APP_URL = 'https://apps.apple.com/jp/app/id1600388981';

interface Props {
  open: Payment[];
  balance: Balance | null;
  people: People;
  offline: boolean;
  onClose: () => void;
  reload: () => Promise<void>;
}

export function Settle({ open, balance, people, offline, onClose, reload }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const total = open.reduce((s, p) => s + p.amount, 0);
  const dates = open.map((p) => p.paid_on).sort();
  const period = dates.length === 0 ? '—'
    : dates[0] === dates[dates.length - 1] ? formatShortDate(dates[0])
    : `${formatShortDate(dates[0])} 〜 ${formatShortDate(dates[dates.length - 1])}`;

  const copyAmount = async () => {
    if (!balance) return;
    try {
      await navigator.clipboard.writeText(String(balance.amount));
      toast(`📋 ${balance.amount} をコピーしました`);
    } catch {
      toast('❌ コピーできませんでした');
    }
  };

  const done = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('settle', {
      expected_amount: balance?.amount ?? 0,
      expected_from: balance?.from ?? null,
    });
    setBusy(false);
    if (error) {
      toast(`❌ ${errorMessage(error)}`);
      await reload();
      return;
    }
    await reload();
    toast('🎉 精算を記録しました');
    onClose();
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="精算">
      <div className="overlay-inner">
        <header className="top-bar">
          <button className="round-btn" aria-label="閉じる" onClick={onClose}><Icon name="close" /></button>
          <h1 className="quiet">精算</h1>
          <span />
        </header>

        <main className="settle-main">
          <section className="settle-amount" aria-label="精算額">
            {balance ? (
              <>
                <p className="who">{people.nameOf(balance.from)} → {people.nameOf(balance.to)}</p>
                <p className="big">{formatYen(balance.amount)}</p>
                <button className="btn small" onClick={() => void copyAmount()}>
                  <Icon name="copy" size={16} />金額をコピー
                </button>
              </>
            ) : (
              <>
                <p className="who">ふたりの負担はちょうど同じです</p>
                <p className="big">貸し借りなし</p>
              </>
            )}
          </section>

          <section className="section" aria-label="内訳">
            <div className="section-head"><h2>内訳</h2></div>
            <dl className="well facts">
              <div><dt>期間</dt><dd>{period}</dd></div>
              <div><dt>件数</dt><dd>{open.length}件</dd></div>
              <div><dt>合計</dt><dd>{formatYen(total)}</dd></div>
            </dl>
          </section>

          <div className="settle-actions">
            {balance && (
              <a className="btn large" href={BANK_APP_URL} target="_blank" rel="noopener noreferrer">
                <Icon name="bank" size={20} />銀行アプリを開く
              </a>
            )}
            <button className="btn primary large" disabled={busy || offline || open.length === 0} onClick={() => void done()}>
              {balance ? '振り込んだ' : '精算済みにする'}
            </button>
            {offline && <p className="muted small" style={{ textAlign: 'center' }}>オフラインのため記録できません</p>}
          </div>
        </main>
      </div>
    </div>
  );
}
