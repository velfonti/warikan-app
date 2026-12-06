import { useMemo, useState } from 'react';
import type { ScreenProps } from '../App';
import { balanceOf } from '../lib/calc';
import { errorMessage, formatDateTime, formatYen } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { PaymentInput } from '../lib/types';
import { ConfirmModal } from './Modal';
import { PaymentForm } from './PaymentForm';
import { PaymentList } from './PaymentList';
import { useToast } from './Toast';

export function Home({ data, people, reload, offline, onShowHistory }: ScreenProps & { onShowHistory: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'settle' | 'undo' | null>(null);

  const open = useMemo(() => data.payments.filter((p) => !p.settlement_id), [data.payments]);
  const balance = useMemo(() => balanceOf(open), [open]);
  const openTotal = open.reduce((s, p) => s + p.amount, 0);
  const lastSettlement = data.settlements[0];

  const add = async (input: PaymentInput) => {
    setBusy(true);
    const { error } = await supabase.from('payments').insert({ ...input, pair_id: data.pair.id });
    setBusy(false);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast(`✅ ${input.description || input.category} ${formatYen(input.amount)} を登録しました`);
    await reload();
  };

  const settle = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('settle', {
      expected_amount: balance?.amount ?? 0,
      expected_from: balance?.from ?? null,
    });
    setBusy(false);
    setConfirm(null);
    if (error) {
      toast(`❌ ${errorMessage(error)}`);
      await reload();
      return;
    }
    toast('🎉 精算しました');
    await reload();
  };

  // 確認画面には最新の残高を出す
  const openSettle = async () => {
    setBusy(true);
    await reload();
    setBusy(false);
    setConfirm('settle');
  };

  const undo = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('undo_last_settlement');
    setBusy(false);
    setConfirm(null);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('↩️ 直前の精算を取り消しました');
    await reload();
  };

  const balanceText = balance
    ? <><strong>{people.nameOf(balance.from)}</strong> → <strong>{people.nameOf(balance.to)}</strong></>
    : <>貸し借りなし</>;

  return (
    <div className="screen">
      <section className="card balance-card">
        <p className="balance-label">精算するには</p>
        <p className="balance-who">{balanceText}</p>
        <p className="balance-amount">{formatYen(balance?.amount ?? 0)}</p>
        <p className="muted small">未精算 {open.length}件 · 合計 {formatYen(openTotal)}</p>
        <div className="balance-actions">
          <button className="btn" disabled={offline || busy || open.length === 0} onClick={() => void openSettle()}>精算した</button>
          {lastSettlement && (
            <button className="btn ghost small" disabled={offline} onClick={() => setConfirm('undo')}>直前の精算を取り消す</button>
          )}
        </div>
      </section>

      {!people.hasPartner && (
        <p className="notice">まだ相手が参加していません。設定画面の招待リンクを送ってください。</p>
      )}

      <section className="card">
        <h2>支払いを記録</h2>
        {offline ? (
          <p className="muted">オフラインのため登録できません</p>
        ) : (
          <PaymentForm people={people} defaultRatio1={data.pair.default_ratio_1} submitLabel="記録する" busy={busy} onSubmit={add} />
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>未精算の支払い</h2>
          <button className="link-btn" onClick={onShowHistory}>すべての履歴 ›</button>
        </div>
        <PaymentList
          payments={open.slice(0, 20)}
          people={people}
          defaultRatio1={data.pair.default_ratio_1}
          reload={reload}
          offline={offline}
          emptyText="未精算の支払いはありません"
        />
      </section>

      {confirm === 'settle' && (
        <ConfirmModal
          title="精算を記録しますか？"
          message={
            <>
              <p>{balance ? <>{people.nameOf(balance.from)} → {people.nameOf(balance.to)} <strong>{formatYen(balance.amount)}</strong></> : '貸し借りはありません'}</p>
              <p className="muted small">未精算の {open.length}件を締めて、残高をゼロに戻します。</p>
            </>
          }
          confirmLabel="精算した"
          busy={busy}
          onConfirm={() => void settle()}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'undo' && lastSettlement && (
        <ConfirmModal
          title="直前の精算を取り消しますか？"
          message={<p>{formatDateTime(lastSettlement.settled_at)} の精算（{formatYen(lastSettlement.amount)}）を取り消し、その期間の支払いを未精算に戻します。</p>}
          confirmLabel="取り消す"
          danger
          busy={busy}
          onConfirm={() => void undo()}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
