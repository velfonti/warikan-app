import { useMemo, useState } from 'react';
import type { ScreenProps } from '../App';
import { errorMessage, formatShortDate, formatYen, jstDate, todayISO } from '../lib/format';
import { supabase } from '../lib/supabase';
import { CATEGORIES, type Payment } from '../lib/types';
import { ConfirmModal } from './Modal';
import { MonthBar } from './MonthBar';
import { PaymentList } from './PaymentList';
import { Icon } from './Icon';
import { useToast } from './Toast';

interface Group {
  key: string;
  title: string;
  payments: Payment[];
  undoable: boolean;
}

export function History({ data, people, reload, offline }: ScreenProps) {
  const toast = useToast();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [busy, setBusy] = useState(false);

  const q = query.trim().toLowerCase();
  const groups = useMemo<Group[]>(() => {
    // 検索中は月をまたいで探す
    const hits = data.payments.filter((p) => {
      if (!q && !p.paid_on.startsWith(month)) return false;
      if (category && p.category !== category) return false;
      if (q && !p.description.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
    const out: Group[] = [];
    const open = hits.filter((p) => !p.settlement_id);
    if (open.length) out.push({ key: 'open', title: '未精算', payments: open, undoable: false });
    data.settlements.forEach((s, i) => {
      const ps = hits.filter((p) => p.settlement_id === s.id);
      if (ps.length) out.push({ key: s.id, title: `${formatShortDate(jstDate(s.settled_at))} に精算`, payments: ps, undoable: i === 0 });
    });
    return out;
  }, [data.payments, data.settlements, month, category, q]);

  const last = data.settlements[0];
  const undo = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('undo_last_settlement');
    setBusy(false);
    setConfirmUndo(false);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('↩️ 直前の精算を取り消しました');
    await reload();
  };

  return (
    <>
      <MonthBar month={month} onChange={setMonth} label={q ? '検索結果' : undefined} />
      <div className="screen">
        <div className="section" style={{ gap: 16 }}>
          <label className="search-box">
            <Icon name="search" />
            <input type="search" aria-label="検索" placeholder="検索" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="chip-row" role="group" aria-label="カテゴリ">
            <button className="chip" aria-pressed={category === ''} onClick={() => setCategory('')}>
              <span className="dot" style={{ background: 'var(--ink)' }} />すべて
            </button>
            {CATEGORIES.map((c) => (
              <button key={c.name} className="chip" aria-pressed={category === c.name} onClick={() => setCategory(category === c.name ? '' : c.name)}>
                <span className="dot" style={{ background: c.colors[1] }} />{c.name}
              </button>
            ))}
          </div>
        </div>

        {groups.length === 0 && <p className="empty">該当する支払いはありません</p>}

        {groups.map((g) => (
          <section key={g.key} className="section">
            <div className="section-head">
              <h2>{g.title}</h2>
              <span className="aside">
                {formatYen(g.payments.reduce((s, p) => s + p.amount, 0))}
                {g.undoable && !offline && (
                  <> · <button className="link-btn" onClick={() => setConfirmUndo(true)}>取り消す</button></>
                )}
              </span>
            </div>
            <div className="well">
              <PaymentList payments={g.payments} people={people} reload={reload} offline={offline} look="lined" />
            </div>
          </section>
        ))}
      </div>

      {confirmUndo && last && (
        <ConfirmModal
          title="直前の精算を取り消しますか？"
          message={<p>{formatShortDate(jstDate(last.settled_at))} の精算（{formatYen(last.amount)}）を取り消して、その分の支払いを未精算に戻します。</p>}
          confirmLabel="取り消す"
          danger
          busy={busy}
          onConfirm={() => void undo()}
          onClose={() => setConfirmUndo(false)}
        />
      )}
    </>
  );
}
