import { shiftMonth } from '../lib/calc';
import { formatMonth, todayISO } from '../lib/format';
import { Icon } from './Icon';

/** ‹ 2026年12月 › 。今月より先には進めない */
export function MonthBar({ month, onChange, label }: { month: string; onChange: (m: string) => void; label?: string }) {
  const atLatest = month >= todayISO().slice(0, 7);
  return (
    <header className="top-bar">
      <button className="round-btn" aria-label="前の月" onClick={() => onChange(shiftMonth(month, -1))}>
        <Icon name="left" />
      </button>
      <h1>{label ?? formatMonth(month)}</h1>
      <button className="round-btn" aria-label="次の月" disabled={atLatest} onClick={() => onChange(shiftMonth(month, 1))}>
        <Icon name="right" />
      </button>
    </header>
  );
}
