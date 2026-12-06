import { useMemo, useState } from 'react';
import type { ScreenProps } from '../App';
import { lastMonths, summarizeByMonth } from '../lib/calc';
import { formatYen, todayISO } from '../lib/format';
import { categoryInfo } from '../lib/types';
import { MonthBar } from './MonthBar';

// 輪の並び: 青と紫が隣り合いにくい順
const RING_ORDER = ['食費', '消耗品費', '家賃', 'その他', '光熱費'];
const R = 80;
const C = 2 * Math.PI * R;
const GAP = 6;
const STROKE = 18;

const man = (v: number) => (v === 0 ? '—' : v >= 10000 ? `${(v / 10000).toFixed(1)}万` : v.toLocaleString('ja-JP'));

export function Summary({ data, people }: ScreenProps) {
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const byMonth = useMemo(() => summarizeByMonth(data.payments), [data.payments]);
  const s = byMonth.get(month);
  const total = s?.total ?? 0;

  const cats = RING_ORDER.map((name) => ({ name, value: s?.byCategory[name] ?? 0, color: categoryInfo(name).colors[1] }))
    .filter((c) => c.value > 0);
  const single = cats.length === 1;
  let acc = 0;
  const segs = cats.map((c) => {
    const len = (c.value / total) * C;
    const seg = single
      ? { color: c.color, dash: `${C} ${C}`, offset: 0 }
      : { color: c.color, dash: `${Math.max(len - GAP - STROKE, 1).toFixed(1)} ${C.toFixed(1)}`, offset: -(acc + STROKE / 2 + GAP / 2) };
    acc += len;
    return seg;
  });
  const pct = (v: number) => `${Math.round((v / total) * 100)}%`;
  const legend = [...cats].sort((a, b) => b.value - a.value);
  const ringLabel = total
    ? `カテゴリ別の支出。${legend.map((c) => `${c.name}${pct(c.value)}`).join('、')}`
    : 'この月の支出はありません';

  const months = lastMonths(month, 6);
  const values = months.map((m) => byMonth.get(m)?.total ?? 0);
  const max = Math.max(1, ...values);

  return (
    <>
      <MonthBar month={month} onChange={setMonth} />
      <div className="screen" style={{ gap: 20 }}>
        <section className="card donut-card" aria-label="カテゴリ別">
          <div className="donut">
            <svg role="img" aria-label={ringLabel} width="200" height="200" viewBox="0 0 200 200">
              <circle cx="100" cy="100" r={R} fill="none" stroke="#DDE3EA" strokeWidth={STROKE} />
              {segs.map((g, i) => (
                <circle key={i} cx="100" cy="100" r={R} fill="none" stroke={g.color} strokeWidth={STROKE}
                  strokeLinecap={single ? 'butt' : 'round'} strokeDasharray={g.dash} strokeDashoffset={g.offset} />
              ))}
            </svg>
            <div className="donut-center">
              <span>支出合計</span>
              <span>{formatYen(total)}</span>
            </div>
          </div>
          {legend.length > 0 ? (
            <ul className="legend">
              {legend.map((c) => (
                <li key={c.name} title={formatYen(c.value)}>
                  <span className="sw" style={{ background: c.color }} />
                  <span className="name">{c.name}</span>
                  <span className="val">{pct(c.value)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty" style={{ padding: 0 }}>この月の支払いはありません</p>
          )}
        </section>

        <section className="tiles" aria-label="ふたりの負担">
          <div className="tile">
            <p className="v" style={{ color: 'var(--ink)' }}>{formatYen(s?.burden[people.mySlot] ?? 0)}</p>
            <p className="l">{people.nameOf(people.mySlot)} 負担</p>
          </div>
          <div className="tile">
            <p className="v" style={{ color: 'var(--other)' }}>{formatYen(s?.burden[people.otherSlot] ?? 0)}</p>
            <p className="l">{people.nameOf(people.otherSlot)} 負担</p>
          </div>
        </section>

        <section className="card" aria-label="月ごとの推移" style={{ gap: 14, padding: '20px 20px 16px' }}>
          <div className="section-head" style={{ padding: 0 }}><h2>6か月の推移</h2></div>
          <div className="bars" role="img" aria-label={months.map((m, i) => `${Number(m.slice(5))}月${values[i].toLocaleString('ja-JP')}円`).join('、')}>
            {months.map((m, i) => (
              <div key={m} className={`bar ${m === month ? 'current' : ''}`}>
                <div className="bar-track">
                  <div className="bar-fill" style={{ height: values[i] ? `${Math.max((values[i] / max) * 100, 9)}%` : 0 }} />
                </div>
                <span className="v">{man(values[i])}</span>
                <span className="l">{Number(m.slice(5))}月</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
