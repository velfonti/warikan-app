import { useState } from 'react';
import { myPctOf, toRatio1 } from '../lib/calc';
import { todayISO } from '../lib/format';
import { CATEGORIES, type Payment, type PaymentInput, type Slot } from '../lib/types';
import type { People } from '../lib/usePairData';

interface Props {
  people: People;
  defaultRatio1: number;
  initial?: Payment;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (input: PaymentInput) => void | Promise<void>;
}

export function PaymentForm({ people, defaultRatio1, initial, submitLabel, busy, onSubmit }: Props) {
  const { mySlot, otherSlot, nameOf } = people;
  const defaultMyPct = myPctOf(defaultRatio1, mySlot);

  const [desc, setDesc] = useState(initial?.description ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState(initial?.category ?? '食費');
  const [payer, setPayer] = useState<Slot>(initial?.payer_slot ?? mySlot);
  const [myPct, setMyPct] = useState(initial ? myPctOf(initial.ratio_1, mySlot) : defaultMyPct);
  const [paidOn, setPaidOn] = useState(initial?.paid_on ?? todayISO());
  const [showCustom, setShowCustom] = useState(false);

  const amountNum = Number(amount.replace(/[,，\s]/g, ''));
  const valid = Number.isInteger(amountNum) && amountNum > 0 && amountNum <= 10_000_000;

  const presets = [
    { label: `いつもの ${defaultMyPct}:${100 - defaultMyPct}`, pct: defaultMyPct },
    ...(defaultMyPct !== 50 ? [{ label: '半分ずつ', pct: 50 }] : []),
    { label: '全額自分持ち', pct: 100 },
    { label: '全額相手持ち', pct: 0 },
  ];
  const isPreset = presets.some((p) => p.pct === myPct);

  const submit = async () => {
    if (!valid || busy) return;
    await onSubmit({
      paid_on: paidOn,
      description: desc.trim(),
      amount: amountNum,
      category,
      payer_slot: payer,
      ratio_1: toRatio1(myPct, mySlot),
    });
    if (!initial) {
      setDesc('');
      setAmount('');
      setMyPct(defaultMyPct);
      setShowCustom(false);
    }
  };

  return (
    <form className="payment-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="segmented">
        {[mySlot, otherSlot].map((s) => (
          <button type="button" key={s} className={payer === s ? 'active' : ''} onClick={() => setPayer(s)}>
            {nameOf(s)}が払った
          </button>
        ))}
      </div>

      <div className="row">
        <input
          className="amount-input"
          inputMode="numeric"
          placeholder="金額"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d,]/g, ''))}
          aria-label="金額"
        />
        <span className="unit">円</span>
      </div>

      <input placeholder="内容（例: スーパー）" value={desc} maxLength={100} onChange={(e) => setDesc(e.target.value)} aria-label="内容" />

      <div className="chips">
        {CATEGORIES.map((c) => (
          <button type="button" key={c.name} className={`chip ${category === c.name ? 'active' : ''}`} onClick={() => setCategory(c.name)}>
            {c.emoji} {c.name}
          </button>
        ))}
      </div>

      <div className="ratio">
        <span className="field-label">負担割合（{nameOf(mySlot)}:{nameOf(otherSlot)}）</span>
        <div className="chips">
          {presets.map((p) => (
            <button type="button" key={p.label} className={`chip ${myPct === p.pct && !showCustom ? 'active' : ''}`} onClick={() => { setMyPct(p.pct); setShowCustom(false); }}>
              {p.label}
            </button>
          ))}
          <button type="button" className={`chip ${showCustom || !isPreset ? 'active' : ''}`} onClick={() => setShowCustom(true)}>
            指定…
          </button>
        </div>
        {(showCustom || !isPreset) && (
          <div className="ratio-custom">
            <input type="range" min={0} max={100} step={5} value={myPct} onChange={(e) => setMyPct(Number(e.target.value))} aria-label="自分の負担割合" />
            <span className="ratio-value">{myPct}:{100 - myPct}</span>
          </div>
        )}
      </div>

      <label className="field inline">
        <span>日付</span>
        <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
      </label>

      <button className="btn primary large" type="submit" disabled={!valid || busy}>
        {submitLabel}
      </button>
    </form>
  );
}
