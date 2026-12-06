import { useMemo, useState } from 'react';
import type { ScreenProps } from '../App';
import { balanceOf } from '../lib/calc';
import { errorMessage, formatYen } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { PaymentInput } from '../lib/types';
import { currencyInfo, saveCurrency, savedCurrency } from '../lib/fx';
import { Icon } from './Icon';
import { CurrencyPicker, PaymentForm } from './PaymentForm';
import { PaymentList } from './PaymentList';
import { Settle } from './Settle';
import { useToast } from './Toast';

export function Home({ data, people, reload, offline, onShowHistory, onOpenSettings }: ScreenProps & { onShowHistory: () => void; onOpenSettings: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [settling, setSettling] = useState(false);
  const [currency, setCurrency] = useState(savedCurrency);
  const [pickCurrency, setPickCurrency] = useState(false);
  const foreign = currency !== 'JPY';

  const open = useMemo(() => data.payments.filter((p) => !p.settlement_id), [data.payments]);
  const balance = useMemo(() => balanceOf(open), [open]);

  const add = async (input: PaymentInput) => {
    setBusy(true);
    const { error } = await supabase.from('payments').insert({ ...input, pair_id: data.pair.id });
    setBusy(false);
    if (error) {
      toast(`❌ ${errorMessage(error)}`);
      return false;
    }
    toast(`✅ ${input.description || input.category} ${formatYen(input.amount)} を記録しました`);
    await reload();
    return true;
  };

  // 精算画面には最新の残高を出す
  const openSettle = async () => {
    setBusy(true);
    await reload();
    setBusy(false);
    setSettling(true);
  };

  return (
    <>
    <header className="top-bar">
      {offline ? <span className="offline">オフライン</span> : <span />}
      <h1 className="quiet">わりかん</h1>
      <button
        className={`round-btn ${foreign ? 'on' : ''}`}
        aria-label={`通貨: ${currencyInfo(currency).name}（変更）`}
        onClick={() => setPickCurrency(true)}
      >
        <Icon name="globe" />
      </button>
    </header>
    <div className="screen">
      <section className="balance" aria-label="精算">
        <div className="grow">
          {balance ? (
            <>
              <p className="who">{people.nameOf(balance.from)} → {people.nameOf(balance.to)}</p>
              <p className="amount">{formatYen(balance.amount)}</p>
            </>
          ) : (
            <>
              <p className="who">{open.length ? `未精算 ${open.length}件` : '未精算はありません'}</p>
              <p className="amount">貸し借りなし</p>
            </>
          )}
        </div>
        {open.length > 0 && (
          <button className="btn accent" disabled={busy} onClick={() => void openSettle()}>精算</button>
        )}
      </section>

      {!people.hasPartner && (
        <p className="notice">相手がまだ参加していません。設定の招待リンクを送ってください。</p>
      )}

      {offline ? (
        <p className="notice">オフラインのため記録できません。つながると自動で戻ります。</p>
      ) : (
        <PaymentForm people={people} submitLabel="記録する" busy={busy} onSubmit={add} currency={currency} />
      )}

      {open.length > 0 && (
        <section className="section" aria-label="最近の記録">
          <div className="section-head">
            <h2>最近</h2>
            <button className="link-btn" onClick={onShowHistory}>すべて見る</button>
          </div>
          <PaymentList payments={open.slice(0, 5)} people={people} reload={reload} offline={offline} look="cards" />
        </section>
      )}

      {settling && (
        <Settle
          open={open}
          balance={balance}
          people={people}
          offline={offline}
          onClose={() => setSettling(false)}
          onOpenSettings={() => { setSettling(false); onOpenSettings(); }}
          reload={reload}
        />
      )}

      {pickCurrency && (
        <CurrencyPicker
          current={currency}
          onPick={(c) => { setCurrency(c); saveCurrency(c); setPickCurrency(false); }}
          onClose={() => setPickCurrency(false)}
        />
      )}
    </div>
    </>
  );
}
