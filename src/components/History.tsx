import { useMemo, useState } from 'react';
import type { ScreenProps } from '../App';
import { formatDateTime, formatMonth, formatYen } from '../lib/format';
import { CATEGORIES } from '../lib/types';
import { PaymentList } from './PaymentList';

type Period = 'open' | 'all' | string; // string = settlement id

export function History({ data, people, reload, offline }: ScreenProps) {
  const [period, setPeriod] = useState<Period>('all');
  const [month, setMonth] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');

  const months = useMemo(
    () => [...new Set(data.payments.map((p) => p.paid_on.slice(0, 7)))].sort().reverse(),
    [data.payments],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.payments.filter((p) => {
      if (period === 'open' && p.settlement_id) return false;
      if (period !== 'open' && period !== 'all' && p.settlement_id !== period) return false;
      if (month && !p.paid_on.startsWith(month)) return false;
      if (category && p.category !== category) return false;
      if (q && !p.description.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.payments, period, month, category, query]);

  const total = filtered.reduce((s, p) => s + p.amount, 0);
  const settlement = data.settlements.find((s) => s.id === period);

  return (
    <div className="screen">
      <section className="card filters">
        <div className="row">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="期間">
            <option value="all">すべての期間</option>
            <option value="open">未精算</option>
            {data.settlements.map((s) => (
              <option key={s.id} value={s.id}>{formatDateTime(s.settled_at)} に精算した分</option>
            ))}
          </select>
          <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="月">
            <option value="">すべての月</option>
            {months.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </select>
        </div>
        <div className="search">
          <input type="search" placeholder="🔍 内容で検索" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="検索" />
        </div>
        <div className="chips">
          <button className={`chip ${category === '' ? 'active' : ''}`} onClick={() => setCategory('')}>すべて</button>
          {CATEGORIES.map((c) => (
            <button key={c.name} className={`chip ${category === c.name ? 'active' : ''}`} onClick={() => setCategory(c.name)}>
              {c.emoji} {c.name}
            </button>
          ))}
        </div>
      </section>

      {settlement && (
        <section className="card period-card">
          <p>
            精算額: {settlement.from_slot && settlement.to_slot
              ? <>{people.nameOf(settlement.from_slot)} → {people.nameOf(settlement.to_slot)} <strong>{formatYen(settlement.amount)}</strong></>
              : '貸し借りなし'}
          </p>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>{filtered.length}件</h2>
          <span className="muted">合計 {formatYen(total)}</span>
        </div>
        <PaymentList
          payments={filtered}
          people={people}
          defaultRatio1={data.pair.default_ratio_1}
          reload={reload}
          offline={offline}
          emptyText="該当する支払いはありません"
        />
        {data.payments.some((p) => p.settlement_id) && (
          <p className="muted small">精算済みの支払いは編集・削除できません（直前の精算を取り消すと編集できます）。</p>
        )}
      </section>
    </div>
  );
}
