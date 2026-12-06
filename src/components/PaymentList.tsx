import { useState } from 'react';
import { detectMode, myShareOf } from '../lib/calc';
import { formatForeign } from '../lib/fx';
import { errorMessage, formatShortDate, formatYen } from '../lib/format';
import { supabase } from '../lib/supabase';
import { categoryGradient, categoryInfo, type Payment, type PaymentInput } from '../lib/types';
import type { People } from '../lib/usePairData';
import { Icon } from './Icon';
import { ConfirmModal, Modal } from './Modal';
import { PaymentForm } from './PaymentForm';
import { useToast } from './Toast';

interface Props {
  payments: Payment[];
  people: People;
  reload: () => Promise<void>;
  offline: boolean;
  /** cards: 1件ずつ浮き出し / lined: へこんだ枠の中に線で区切って並べる */
  look: 'cards' | 'lined';
}

export function PaymentList({ payments, people, reload, offline, look }: Props) {
  const [editing, setEditing] = useState<Payment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const save = async (input: PaymentInput) => {
    if (!editing) return false;
    setBusy(true);
    const { error } = await supabase.from('payments').update(input).eq('id', editing.id);
    setBusy(false);
    if (error) {
      toast(`❌ ${errorMessage(error)}`);
      return false;
    }
    toast('✅ 更新しました');
    setEditing(null);
    await reload();
    return true;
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
      <ul className={`rows ${look}`}>
        {payments.map((p) => {
          const settled = !!p.settlement_id;
          const cat = categoryInfo(p.category);
          const split = detectMode(p, people.mySlot);
          const splitText =
            split === 'half' ? '' :
            split === 'mine' ? ` · ${people.nameOf(people.mySlot)}だけ` :
            split === 'theirs' ? ` · ${people.nameOf(people.otherSlot)}だけ` :
            ` · ${people.nameOf(people.mySlot)}の分 ${formatYen(myShareOf(p, people.mySlot))}`;
          return (
            <li key={p.id} className={settled ? 'settled' : undefined}>
              <button
                className="row-btn"
                onClick={() => setEditing(p)}
                disabled={settled || offline}
                aria-label={settled ? undefined : `${p.description || p.category} ${formatYen(p.amount)} を編集`}
              >
                <span className="cat-chip" style={{ background: categoryGradient(cat.name) }}>
                  <Icon name={cat.icon} />
                </span>
                <span className="row-main">
                  <span className="row-desc">{p.description || p.category}</span>
                  <span className="row-sub">{formatShortDate(p.paid_on)} · {people.nameOf(p.payer_slot)}{splitText}</span>
                </span>
                <span className="row-amount">
                  {formatYen(p.amount)}
                  {p.currency && p.currency !== 'JPY' && p.foreign_amount != null && <small>{formatForeign(Number(p.foreign_amount), p.currency)}</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {editing && !deleting && (
        <Modal title="支払いを編集" onClose={() => setEditing(null)}>
          <PaymentForm people={people} initial={editing} submitLabel="保存" busy={busy} onSubmit={save} />
          <button className="btn danger full" onClick={() => setDeleting(true)}>この支払いを削除</button>
        </Modal>
      )}
      {editing && deleting && (
        <ConfirmModal
          title="削除しますか？"
          message={<p>「{editing.description || editing.category}」{formatYen(editing.amount)} を削除します。</p>}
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
