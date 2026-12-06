import { useEffect, useRef, useState } from 'react';
import { detectMode, myShareFor, share1From, type SplitMode } from '../lib/calc';
import { formatYen, todayISO } from '../lib/format';
import { CURRENCIES, currencyInfo, fetchRate, savedCurrency, toYen, type Rate } from '../lib/fx';
import { CATEGORIES, categoryGradient, type Payment, type PaymentInput, type Slot } from '../lib/types';
import type { People } from '../lib/usePairData';
import { Icon } from './Icon';
import { Modal } from './Modal';

interface Props {
  people: People;
  initial?: Payment;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (input: PaymentInput) => boolean | void | Promise<boolean | void>;
  /** 新規記録では通貨を画面右上で選ぶので外から渡す。省略時（編集）はフォーム内のボタンで選ぶ */
  currency?: string;
}

const SPLITS: { mode: SplitMode; label: string }[] = [
  { mode: 'half', label: '割り勘' },
  { mode: 'mine', label: '自分の分' },
  { mode: 'theirs', label: '相手の分' },
  { mode: 'custom', label: '金額で' },
];

const toNum = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/[,，\s]/g, '')));
const withCommas = (s: string) => {
  const digits = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits ? Number(digits).toLocaleString('ja-JP') : '';
};
/** 小数つきの入力（外貨）。整数部はカンマ区切り */
const withCommasDecimal = (s: string, decimals: number) => {
  if (decimals === 0) return withCommas(s);
  const clean = s.replace(/[^\d.]/g, '');
  const [int, ...rest] = clean.split('.');
  const intPart = int.replace(/^0+(?=\d)/, '');
  const head = intPart ? Number(intPart).toLocaleString('ja-JP') : rest.length ? '0' : '';
  return rest.length ? `${head}.${rest.join('').slice(0, decimals)}` : head;
};
const yenText = (n: number) => (Number.isInteger(n) ? n.toLocaleString('ja-JP') : '');

function dateLabel(iso: string) {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日${iso === todayISO() ? '（今日）' : ''}`;
}

type RateState = { status: 'idle' } | { status: 'loading' } | { status: 'ok'; rate: Rate } | { status: 'error' };

export function PaymentForm({ people, initial, submitLabel, busy, onSubmit, currency: outerCurrency }: Props) {
  const { mySlot, otherSlot, nameOf } = people;
  const shareRef = useRef<HTMLInputElement>(null);

  const initialCurrency = initial?.currency ?? (initial ? 'JPY' : savedCurrency());
  const [ownCurrency, setOwnCurrency] = useState(initialCurrency);
  const currency = outerCurrency ?? ownCurrency;
  const cur = currencyInfo(currency);
  const foreign = currency !== 'JPY';

  const [payer, setPayer] = useState<Slot>(initial?.payer_slot ?? mySlot);
  // 外貨のときは外貨額、円のときは円の額
  const [amount, setAmount] = useState(() => {
    if (!initial) return '';
    if (initial.currency && initial.currency !== 'JPY' && initial.foreign_amount != null) {
      return withCommasDecimal(String(initial.foreign_amount), currencyInfo(initial.currency).decimals);
    }
    return initial.amount.toLocaleString('ja-JP');
  });
  // 外貨のときの円の額（手で直した場合だけ使う）
  const [yenManual, setYenManual] = useState<string | null>(() =>
    initial && initial.currency && initial.currency !== 'JPY' && initial.fx_rate == null ? yenText(initial.amount) : null,
  );
  const [rate, setRate] = useState<RateState>(() =>
    initial?.fx_rate ? { status: 'ok', rate: { rate: Number(initial.fx_rate), date: '' } } : { status: 'idle' },
  );
  const [desc, setDesc] = useState(initial?.description ?? '');
  const [category, setCategory] = useState(initial?.category ?? '食費');
  const [mode, setMode] = useState<SplitMode>(initial ? detectMode(initial, mySlot) : 'half');
  const [custom, setCustom] = useState(() => {
    if (!initial) return '';
    const mine = mySlot === 1 ? initial.share_1 : initial.amount - initial.share_1;
    return mine.toLocaleString('ja-JP');
  });
  const [paidOn, setPaidOn] = useState(initial?.paid_on ?? todayISO());
  const [pickCurrency, setPickCurrency] = useState(false);

  // 通貨か日付が変わったら、その日のレートを取り直す（編集で開いた直後は保存済みのレートを使う）
  const firstRun = useRef(!!initial?.fx_rate);
  // 通貨を変えたら金額は入れ直し
  const prevCurrency = useRef(currency);
  useEffect(() => {
    if (prevCurrency.current === currency) return;
    prevCurrency.current = currency;
    firstRun.current = false;
    setYenManual(null);
    setAmount('');
  }, [currency]);
  useEffect(() => {
    if (!foreign) return setRate({ status: 'idle' });
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    let alive = true;
    setRate({ status: 'loading' });
    fetchRate(currency, paidOn, todayISO()).then(
      (r) => alive && setRate({ status: 'ok', rate: r }),
      () => alive && setRate({ status: 'error' }),
    );
    return () => { alive = false; };
  }, [currency, paidOn, foreign]);

  const enteredNum = toNum(amount);
  const foreignOk = foreign && Number.isFinite(enteredNum) && enteredNum > 0 && enteredNum < 1e12;
  const autoYen = foreignOk && rate.status === 'ok' ? toYen(enteredNum, rate.rate.rate) : NaN;
  const amountNum = !foreign ? enteredNum : yenManual !== null ? toNum(yenManual) : autoYen;
  const amountOk = Number.isInteger(amountNum) && amountNum > 0 && amountNum <= 10_000_000;

  const customNum = toNum(custom);
  const myShare = mode === 'custom'
    ? customNum
    : amountOk ? myShareFor(mode, amountNum, payer, mySlot, 0) : NaN;
  const shareOk = mode !== 'custom' || (Number.isInteger(customNum) && customNum >= 0 && (!amountOk || customNum <= amountNum));
  const valid = amountOk && shareOk && Number.isInteger(myShare) && (!foreign || foreignOk);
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

  const chooseCurrency = (code: string) => {
    setPickCurrency(false);
    setOwnCurrency(code);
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
      currency,
      foreign_amount: foreign ? Math.round(enteredNum * 100) / 100 : null,
      fx_rate: foreign && yenManual === null && rate.status === 'ok' ? rate.rate.rate : null,
    });
    if (!initial && ok !== false) {
      setAmount('');
      setYenManual(null);
      setDesc('');
      setMode('half');
      setCustom('');
      setPaidOn(todayISO());
    }
  };

  const rateText =
    rate.status === 'loading' ? 'レートを取得中…'
    : rate.status === 'error' ? 'レートを取得できませんでした。円の金額を入れてください'
    : rate.status === 'ok' ? `1 ${currency} = ${rate.rate.rate.toLocaleString('ja-JP', { maximumFractionDigits: 4 })}円（${rate.rate.date ? `${Number(rate.rate.date.slice(5, 7))}/${Number(rate.rate.date.slice(8, 10))} の値` : '記録時のレート'}）`
    : '';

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

      <div className="amount-group">
        <label className="amount-box">
          <span className="yen">{cur.symbol}</span>
          <input
            aria-label={foreign ? `金額（${cur.name}）` : '金額'}
            inputMode={foreign && cur.decimals > 0 ? 'decimal' : 'numeric'}
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(foreign ? withCommasDecimal(e.target.value, cur.decimals) : withCommas(e.target.value))}
          />
        </label>
        {foreign && (
          <div className="fx-row">
            <label className={`money-input small ${yenManual !== null ? 'active' : ''}`}>
              <span className="yen">¥</span>
              <input
                aria-label="円の金額"
                inputMode="numeric"
                placeholder="0"
                value={yenManual ?? yenText(autoYen)}
                onChange={(e) => setYenManual(withCommas(e.target.value))}
              />
            </label>
            <span className="fx-note">
              {yenManual !== null ? (
                <>円の額を手入力 · <button type="button" className="link-btn" onClick={() => setYenManual(null)}>レートで計算</button></>
              ) : rateText}
            </span>
          </div>
        )}
      </div>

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
              value={mode === 'custom' ? custom : yenText(myShare)}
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

      <div className="form-foot">
        <label className="date-pick">
          <Icon name="calendar" size={16} />
          {dateLabel(paidOn)}
          <input type="date" aria-label="日付" value={paidOn} max="2100-12-31" onChange={(e) => e.target.value && setPaidOn(e.target.value)} />
        </label>
        {outerCurrency === undefined && (
          <button
            type="button"
            className={`round-btn small ${foreign ? 'on' : ''}`}
            aria-label={`通貨: ${cur.name}（変更）`}
            onClick={() => setPickCurrency(true)}
          >
            <Icon name="globe" />
          </button>
        )}
      </div>

      <button className="btn primary large" type="submit" disabled={!valid || busy}>
        {submitLabel}
      </button>

      {pickCurrency && <CurrencyPicker current={currency} onPick={chooseCurrency} onClose={() => setPickCurrency(false)} />}
    </form>
  );
}

export function CurrencyPicker({ current, onPick, onClose }: { current: string; onPick: (code: string) => void; onClose: () => void }) {
  return (
    <Modal title="通貨" onClose={onClose}>
      <p className="muted small">外貨は、支払った日のレートで円に換算して記録します。選んだ通貨は、円に戻すまで次の記録でも使います。</p>
      <div className="currency-grid">
        {CURRENCIES.map((c) => (
          <button type="button" key={c.code} className="pick" aria-pressed={c.code === current} onClick={() => onPick(c.code)}>
            <span className="cc">{c.code}</span>
            <span className="cn">{c.name}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
