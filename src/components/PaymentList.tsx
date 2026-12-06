import { useState } from 'react';
import { burdens } from '../lib/calc';
import { errorMessage, formatDate, formatYen } from '../lib/format';
import { supabase } from '../lib/supabase';
import { categoryEmoji, type Payment, type PaymentInput } from '../lib/types';
import type { People } from '../lib/usePairData';
import { ConfirmModal, Modal } from './Modal';
import { PaymentForm } from './PaymentForm';
import { useToast } from './Toast';

interface Props {
  payments: Payment[];
  people: People;
  defaultRatio1: number;
  reload: () => Promise<void>;
  offline: boolean;
  emptyText?: string;
}

export function PaymentList({ payments, people, defaultRatio1, reload, offline, emptyText }: Props) {
  const [editing, setEditing] = useState<Payment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (payments.length === 0) return <p className="empty">{emptyText ?? 'まだ支払いはありません'}</p>;

  const save = async (input: PaymentInput) => {
    if (!editing) return;
    setBusy(true);
    const { error } = await supabase.from('payments').update(input).eq('id', editing.id);
    setBusy(false);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('✅ 更新しました');
    setEditing(null);
    await reload();
  };

  const remove = async () => {
    if (!editing) return;
    setBusy(true);
    const { error } = await supabase.from('payments').delete().eq('id', editing.id);
    setBusy(false);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('🗑 削除しました');
    setDeleting(false);
    setEditing(null);
    await reload();
  };

  return (
    <>
      <ul className="payment-list">
        {payments.map((p) => {
          const b = burdens(p);
          const ratioLabel = p.ratio_1 === 50 ? '' : `${people.nameOf(1)}${p.ratio_1}% / ${people.nameOf(2)}${100 - p.ratio_1}%`;
          return (
            <li key={p.id}>
              <button
                className="payment-item"
                onClick={() => !p.settlement_id && !offline && setEditing(p)}
                disabled={!!p.settlement_id || offline}
              >
                <span className="pi-icon">{categoryEmoji(p.category)}</span>
                <span className="pi-main">
                  <span className="pi-desc">{p.description || p.category}</span>
                  <span className="pi-sub">
                    {formatDate(p.paid_on)} · {people.nameOf(p.payer_slot)}が支払い
                    {ratioLabel && <> · {ratioLabel}</>}
                    {p.settlement_id && <span className="settled-tag">精算済み</span>}
                  </span>
                </span>
                <span className="pi-amount">
                  {formatYen(p.amount)}
                  <span className="pi-share">{people.nameOf(people.mySlot)}負担 {formatYen(b[people.mySlot])}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {editing && !deleting && (
        <Modal title="支払いを編集" onClose={() => setEditing(null)}>
          <PaymentForm people={people} defaultRatio1={defaultRatio1} initial={editing} submitLabel="保存" busy={busy} onSubmit={save} />
          <button className="btn danger ghost full" onClick={() => setDeleting(true)}>この支払いを削除</button>
        </Modal>
      )}
      {editing && deleting && (
        <ConfirmModal
          title="削除しますか？"
          message={<>「{editing.description || editing.category}」{formatYen(editing.amount)} を削除します。</>}
          confirmLabel="削除"
          danger
          busy={busy}
          onConfirm={() => void remove()}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
}
