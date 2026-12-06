import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { ScreenProps } from '../App';
import { myPctOf, toRatio1 } from '../lib/calc';
import { errorMessage } from '../lib/format';
import { SHORTCUT_ENDPOINT, SUPABASE_PUBLISHABLE_KEY, supabase } from '../lib/supabase';
import { CATEGORIES } from '../lib/types';
import { ConfirmModal } from './Modal';
import { useToast } from './Toast';

export function Settings({ data, people, reload, offline, session }: ScreenProps & { session: Session }) {
  const toast = useToast();
  const { mySlot, otherSlot, nameOf, mine, hasPartner } = people;

  const [name, setName] = useState(mine?.display_name ?? '');
  const [myPct, setMyPct] = useState(myPctOf(data.pair.default_ratio_1, mySlot));
  const [hasToken, setHasToken] = useState<boolean | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [confirmToken, setConfirmToken] = useState(false);

  useEffect(() => setName(mine?.display_name ?? ''), [mine?.display_name]);
  useEffect(() => setMyPct(myPctOf(data.pair.default_ratio_1, mySlot)), [data.pair.default_ratio_1, mySlot]);
  useEffect(() => {
    void supabase.rpc('has_api_token').then(({ data }) => setHasToken(!!data));
  }, []);

  const inviteUrl = `${location.origin}${import.meta.env.BASE_URL}?invite=${data.pair.invite_code}`;

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`📋 ${label}をコピーしました`);
    } catch {
      toast('❌ コピーできませんでした');
    }
  };

  const shareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'わりかん', text: 'わりかんアプリに招待します', url: inviteUrl });
        return;
      } catch {
        /* キャンセル時はコピーにフォールバックしない */
        return;
      }
    }
    await copy(inviteUrl, '招待リンク');
  };

  const saveName = async () => {
    const { error } = await supabase.from('members').update({ display_name: name.trim() }).eq('user_id', session.user.id);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('✅ 表示名を保存しました');
    await reload();
  };

  const saveRatio = async () => {
    const { error } = await supabase.from('pairs').update({ default_ratio_1: toRatio1(myPct, mySlot) }).eq('id', data.pair.id);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('✅ いつもの負担割合を保存しました');
    await reload();
  };

  const issueToken = async () => {
    setConfirmToken(false);
    const { data: t, error } = await supabase.rpc('regenerate_api_token');
    if (error) return toast(`❌ ${errorMessage(error)}`);
    setToken(t as string);
    setHasToken(true);
  };

  const ratioChanged = toRatio1(myPct, mySlot) !== data.pair.default_ratio_1;

  return (
    <div className="screen">
      <section className="card">
        <h2>表示名</h2>
        <div className="row">
          <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="自分" disabled={offline} />
          <button className="btn" disabled={offline || name.trim() === (mine?.display_name ?? '')} onClick={() => void saveName()}>保存</button>
        </div>
        <p className="muted small">{session.user.email} でログイン中</p>
      </section>

      <section className="card">
        <h2>いつもの負担割合</h2>
        <p className="muted small">支払いを記録するときの初期値です（{nameOf(mySlot)}:{nameOf(otherSlot)}）。</p>
        <div className="ratio-custom">
          <input type="range" min={0} max={100} step={5} value={myPct} onChange={(e) => setMyPct(Number(e.target.value))} disabled={offline} aria-label="自分の負担割合" />
          <span className="ratio-value">{myPct}:{100 - myPct}</span>
        </div>
        <button className="btn" disabled={offline || !ratioChanged} onClick={() => void saveRatio()}>保存</button>
      </section>

      <section className="card">
        <h2>ペア</h2>
        {hasPartner ? (
          <p>{nameOf(mySlot)} と {nameOf(otherSlot)} のペアです。</p>
        ) : (
          <>
            <p>相手を招待してください。このリンクを開いてログインすると参加できます。</p>
            <div className="code-box">{inviteUrl}</div>
            <button className="btn primary" onClick={() => void shareInvite()}>招待リンクを送る</button>
          </>
        )}
      </section>

      <section className="card">
        <h2>iPhone のショートカットで記録</h2>
        <p className="muted small">
          ホーム画面のショートカットから、アプリを開かずに記録できます。トークンは2人それぞれの iPhone で別々に発行してください。
        </p>

        {token ? (
          <>
            <p className="notice">このトークンは今だけ表示されます。ショートカットに貼り付けてください。</p>
            <div className="code-box">{token}</div>
            <button className="btn primary" onClick={() => void copy(token, 'トークン')}>トークンをコピー</button>
          </>
        ) : (
          <button className="btn" disabled={offline || hasToken === null} onClick={() => (hasToken ? setConfirmToken(true) : void issueToken())}>
            {hasToken ? 'トークンを作り直す' : 'トークンを発行'}
          </button>
        )}

        <details className="guide">
          <summary>ショートカットの作り方</summary>
          <ol>
            <li>「ショートカット」アプリで新規ショートカットを作り、名前を「わりかん」にします。</li>
            <li>
              「<b>リストから選択</b>」を追加し、リストに次を入れます:
              <div className="code-box small">{CATEGORIES.map((c) => c.name).join(' / ')}</div>
            </li>
            <li>「<b>入力を要求</b>」（種類: 数字、プロンプト: 金額）を追加します。</li>
            <li>「<b>入力を要求</b>」（種類: テキスト、プロンプト: 内容）を追加します。空欄でも記録できます。</li>
            <li>
              「<b>リストから選択</b>」を追加し、リストに「自分」「相手」を入れます（いつも自分が払うならこの手順は省いて OK）。
            </li>
            <li>
              「<b>URLの内容を取得</b>」を追加し、次のように設定します。
              <ul>
                <li>URL: <span className="code-inline" onClick={() => void copy(SHORTCUT_ENDPOINT, 'URL')}>{SHORTCUT_ENDPOINT}</span></li>
                <li>方法: POST</li>
                <li>
                  ヘッダ: <code>apikey</code> = <span className="code-inline" onClick={() => void copy(SUPABASE_PUBLISHABLE_KEY, 'apikey')}>{SUPABASE_PUBLISHABLE_KEY}</span>
                </li>
                <li>
                  本文を要求（JSON）:
                  <ul>
                    <li><code>token</code>（テキスト）: 上で発行したトークン</li>
                    <li><code>amount</code>（数字）: 「金額」の入力結果</li>
                    <li><code>description</code>（テキスト）: 「内容」の入力結果</li>
                    <li><code>category</code>（テキスト）: 1つ目の「選択された項目」</li>
                    <li><code>payer</code>（テキスト）: 2つ目の「選択された項目」（省略すると自分）</li>
                  </ul>
                </li>
              </ul>
            </li>
            <li>「<b>辞書の値を取得</b>」（キー: <code>message</code>）→「<b>通知を表示</b>」を追加します。登録結果やエラーが通知されます。</li>
            <li>ショートカットの共有メニューから「<b>ホーム画面に追加</b>」します。</li>
          </ol>
          <p className="muted small">
            負担割合はいつもの割合になります。変えたいときは <code>ratio</code>（数字、自分の負担 %）を本文に足してください。
          </p>
        </details>
      </section>

      <section className="card">
        <button className="btn ghost full" onClick={() => void supabase.auth.signOut()}>ログアウト</button>
      </section>

      {confirmToken && (
        <ConfirmModal
          title="トークンを作り直しますか？"
          message={<p>今のトークンは使えなくなります。ショートカットに新しいトークンを貼り直してください。</p>}
          confirmLabel="作り直す"
          danger
          onConfirm={() => void issueToken()}
          onClose={() => setConfirmToken(false)}
        />
      )}
    </div>
  );
}
