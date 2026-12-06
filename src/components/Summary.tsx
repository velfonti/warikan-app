import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ScreenProps } from '../App';
import { lastMonths, summarizeByMonth } from '../lib/calc';
import { formatMonth, formatYen, todayISO } from '../lib/format';
import { CATEGORIES } from '../lib/types';

// カテゴリ色は固定（カテゴリごとに常に同じ色）。暗い背景向けに検証済み。
const CATEGORY_COLORS: Record<string, string> = {
  食費: '#338ced',
  消耗品費: '#e76624',
  家賃: '#00a888',
  光熱費: '#d28e05',
  その他: '#e24d8b',
};

export function Summary({ data, people }: ScreenProps) {
  const thisMonth = todayISO().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [showTable, setShowTable] = useState(false);

  const byMonth = useMemo(() => summarizeByMonth(data.payments), [data.payments]);
  const months = useMemo(() => {
    const set = new Set([thisMonth, ...byMonth.keys()]);
    return [...set].sort().reverse();
  }, [byMonth, thisMonth]);

  const s = byMonth.get(month);
  const trend = lastMonths(month, 12).map((m) => ({
    month: m,
    label: `${Number(m.slice(5))}月`,
    total: byMonth.get(m)?.total ?? 0,
  }));
  const cats = CATEGORIES.map((c) => ({ ...c, amount: s?.byCategory[c.name] ?? 0 })).filter((c) => c.amount > 0);
  const maxCat = Math.max(1, ...cats.map((c) => c.amount));
  const { mySlot, otherSlot, nameOf } = people;

  return (
    <div className="screen">
      <section className="card">
        <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="月を選ぶ">
          {months.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
        </select>
        <p className="hero-number">{formatYen(s?.total ?? 0)}</p>
        <p className="muted small">{formatMonth(month)}の支出合計 · {s?.count ?? 0}件</p>

        <table className="person-table">
          <thead>
            <tr><th></th><th>払った額</th><th>負担した額</th></tr>
          </thead>
          <tbody>
            {[mySlot, otherSlot].map((slot) => (
              <tr key={slot}>
                <th>{nameOf(slot)}</th>
                <td>{formatYen(s?.paid[slot] ?? 0)}</td>
                <td>{formatYen(s?.burden[slot] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>カテゴリ別</h2>
        {cats.length === 0 ? (
          <p className="empty">この月の支払いはありません</p>
        ) : (
          <ul className="cat-bars">
            {cats.sort((a, b) => b.amount - a.amount).map((c) => (
              <li key={c.name} title={`${c.name} ${formatYen(c.amount)}`}>
                <div className="cat-bar-head">
                  <span><span className="swatch" style={{ background: CATEGORY_COLORS[c.name] }} />{c.emoji} {c.name}</span>
                  <span>{formatYen(c.amount)} <span className="muted small">{Math.round((c.amount / (s?.total || 1)) * 100)}%</span></span>
                </div>
                <div className="cat-bar-track">
                  <div className="cat-bar-fill" style={{ width: `${(c.amount / maxCat) * 100}%`, background: CATEGORY_COLORS[c.name] }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>12か月の支出合計</h2>
          <button className="link-btn" onClick={() => setShowTable((v) => !v)}>{showTable ? 'グラフで見る' : '表で見る'}</button>
        </div>
        {showTable ? (
          <table className="trend-table">
            <tbody>
              {[...trend].reverse().map((t) => (
                <tr key={t.month}><th>{formatMonth(t.month)}</th><td>{formatYen(t.total)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={trend} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke="#262a3d" />
                <XAxis dataKey="label" tick={{ fill: '#8a8fa8', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                <YAxis
                  tick={{ fill: '#8a8fa8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(v: number) => (v >= 10000 ? `${Math.round(v / 1000) / 10}万` : String(v))}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.06)' }}
                  contentStyle={{ background: '#1d2133', border: '1px solid #2e3349', borderRadius: 8, color: '#e8eaf3' }}
                  labelFormatter={(_l, p) => (p?.[0] ? formatMonth((p[0].payload as { month: string }).month) : '')}
                  formatter={(v) => [formatYen(Number(v)), '支出合計']}
                />
                <Bar dataKey="total" fill="#338ced" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
