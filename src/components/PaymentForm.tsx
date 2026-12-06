import { useRef, useState } from 'react';
import { detectMode, myShareFor, share1From, type SplitMode } from '../lib/calc';
import { formatYen, todayISO } from '../lib/format';
import { CATEGORIES, categoryGradient, type Payment, type PaymentInput, type Slot } from '../lib/types';
import type { People } from '../lib/usePairData';
import { Icon } from './Icon';

interface Props {
  people: People;
  initial?: Payment;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (input: PaymentInput) => boolean | void | Promise<boolean | void>;
}

const SPLITS: { mode: SplitMode; label: string }[] = [
  { mode: 'half', label: '半分' },
  { mode: 'mine', label: '自分だけ' },
  { mode: 'theirs', label: '相手だけ' },
  { mode: 'custom', label: '金額で' },
];

const toNum = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/[,，\s]/g, '')));
const withCommas = (s: string) => {
  const digits = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits ? Number(digits).toLocaleString('ja-JP') : '';
};

function dateLabel(iso: string) {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日${iso === todayISO() ? '（今日）' : ''}`;
}

export function PaymentForm({ people, initial, submitLabel, busy, onSubmit }: Props) {
  const { mySlot, otherSlot, nameOf } = people;
  const shareRef = useRef<HTMLInputElement>(null);

  const [payer, setPayer] = useState<Slot>(initial?.payer_slot ?? mySlot);
  const [amount, setAmount] = useState(initial ? initial.amount.toLocaleString('ja-JP') : '');
  const [desc, setDesc] = useState(initial?.description ?? '');
  const [category, setCategory] = useState(initial?.category ?? '食費');
  const [mode, setMode] = useState<SplitMode>(initial ? detectMode(initial, mySlot) : 'half');
  const [custom, setCustom] = useState(() => {
    if (!initial) return '';
    const mine = mySlot === 1 ? initial.share_1 : initial.amount - initial.share_1;
    return mine.toLocaleString('ja-JP');
  });
  const [paidOn, setPaidOn] = useState(initial?.paid_on ?? todayISO());

  const amountNum = toNum(amount);
  const amountOk = Number.isInteger(amountNum) && amountNum > 0 && amountNum <= 10_000_000;
  const customNum = toNum(custom);
  const myShare = mode === 'custom'
    ? customNum
    : amountOk ? myShareFor(mode, amountNum, payer, mySlot, 0) : NaN;
  const shareOk = mode !== 'custom' || (Number.isInteger(customNum) && customNum >= 0 && (!amountOk || customNum <= amountNum));
  const valid = amountOk && shareOk && Number.isInteger(myShare);
  const otherShare = valid ? amountNum - myShare : NaN;

  const pickMode = (m: SplitMode) => {
    if (m === 'custom') {
      if (mode !== 'custom') setCustom(Number.isInteger(myShare) ? myShare.toLocaleString('ja-JP') : '');
      setMode('custom');
      requestAnimationFrame(() => shareRef.current?.focus());
    } else {
      setMode(m);
    }
  };

  const submit = async () => {
    if (!valid || busy) return;
    const ok = await onSubmit({
      paid_on: paidOn,
      description: desc.trim(),
      amount: amountNum,
      category,
      payer_slot: payer,
      share_1: share1From(myShare, amountNum, mySlot),
    });
    if (!initial && ok !== false) {
      setAmount('');
      setDesc('');
      setMode('half');
      setCustom('');
      setPaidOn(todayISO());
    }
  };

  return (
    <form className="card record" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="toggle" role="group" aria-label="払った人">
        {[mySlot, otherSlot].map((s) => (
          <button type="button" key={s} className="pick" aria-pressed={payer === s} onClick={() => setPayer(s)}>
            {payer === s && <Icon name="check" size={16} width={3} />}
            {nameOf(s)}が払った
          </button>
        ))}
      </div>

      <label className="amount-box">
        <span className="yen">¥</span>
        <input
          aria-label="金額"
          inputMode="numeric"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(withCommas(e.target.value))}
        />
      </label>

      <input className="field-input" aria-label="内容" placeholder="内容（任意）" value={desc} maxLength={100} onChange={(e) => setDesc(e.target.value)} />

      <div className="cats" role="group" aria-label="カテゴリ">
        {CATEGORIES.map((c) => {
          const on = category === c.name;
          return (
            <button
              type="button"
              key={c.name}
              className="cat"
              aria-pressed={on}
              onClick={() => setCategory(c.name)}
              style={on ? { background: categoryGradient(c.name), boxShadow: `0 6px 14px ${c.colors[1]}66` } : undefined}
            >
              <span className="cat-icon" style={on ? undefined : { color: c.colors[1] }}>
                <Icon name={c.icon} />
              </span>
              {c.name}
            </button>
          );
        })}
      </div>

      <div className="split" role="group" aria-label="負担">
        {SPLITS.map((s) => (
          <button type="button" key={s.mode} className="pick" aria-pressed={mode === s.mode} onClick={() => pickMode(s.mode)}>
            {s.label}
          </button>
        ))}
      </div>

      <div className="shares">
        <label className="field-label">
          自分の分
          <span className={`money-input ${mode === 'custom' ? 'active' : ''} ${shareOk ? '' : 'invalid'}`}>
            <span className="yen">¥</span>
            <input
              ref={shareRef}
              aria-label="自分の分"
              inputMode="numeric"
              placeholder="0"
              value={mode === 'custom' ? custom : Number.isInteger(myShare) ? myShare.toLocaleString('ja-JP') : ''}
              onChange={(e) => { setMode('custom'); setCustom(withCommas(e.target.value)); }}
            />
          </span>
        </label>
        <div className="field-label">
          {nameOf(otherSlot)}の分
          <span className="money-value" aria-live="polite">
            <span className="yen">¥</span>{Number.isInteger(otherShare) ? otherShare.toLocaleString('ja-JP') : '—'}
          </span>
        </div>
      </div>
      {!shareOk && <p className="field-error">自分の分は {amountOk ? formatYen(amountNum) : '金額'} 以下にしてください</p>}

      <label className="date-pick">
        <Icon name="calendar" size={16} />
        {dateLabel(paidOn)}
        <input type="date" aria-label="日付" value={paidOn} max="2100-12-31" onChange={(e) => e.target.value && setPaidOn(e.target.value)} />
      </label>

      <button className="btn primary large" type="submit" disabled={!valid || busy}>
        {submitLabel}
      </button>
    </form>
  );
}
