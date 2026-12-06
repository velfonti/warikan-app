import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { ScreenProps } from '../App';
import { errorMessage } from '../lib/format';
import { supabase } from '../lib/supabase';
import { AppsSettings } from './AppsSettings';
import { ConfirmModal } from './Modal';
import { ShortcutGuide } from './ShortcutGuide';
import { useToast } from './Toast';

export function Settings({ data, people, reload, offline, session }: ScreenProps & { session: Session }) {
  const toast = useToast();
  const { mySlot, otherSlot, nameOf, mine, hasPartner } = people;

  const [name, setName] = useState(mine?.display_name ?? '');
  const [hasToken, setHasToken] = useState<boolean | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [confirmToken, setConfirmToken] = useState(false);

  useEffect(() => setName(mine?.display_name ?? ''), [mine?.display_name]);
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
      } catch {
        /* キャンセル */
      }
      return;
    }
    await copy(inviteUrl, '招待リンク');
  };

  const saveName = async () => {
    const { error } = await supabase.from('members').update({ display_name: name.trim() }).eq('user_id', session.user.id);
    if (error) return toast(`❌ ${errorMessage(error)}`);
    toast('✅ 表示名を保存しました');
    await reload();
  };

  const issueToken = async () => {
    setConfirmToken(false);
    const { data: t, error } = await supabase.rpc('regenerate_api_token');
    if (error) return toast(`❌ ${errorMessage(error)}`);
    setToken(t as string);
    setHasToken(true);
  };

  return (
    <>
      <header className="top-bar">
        <span />
        <h1 className="quiet">設定</h1>
        <span />
      </header>
      <div className="screen">
        <section className="card">
          <h2>表示名</h2>
          <div className="row-inline">
            <input className="field-input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="自分" disabled={offline} aria-label="表示名" />
            <button className="btn" disabled={offline || !name.trim() || name.trim() === (mine?.display_name ?? '')} onClick={() => void saveName()}>保存</button>
          </div>
          <p className="muted small">{session.user.email} でログイン中</p>
        </section>

        <AppsSettings apps={mine?.apps ?? []} userId={session.user.id} offline={offline} reload={reload} />

        <section className="card">
          <h2>ペア</h2>
          {hasPartner ? (
            <p>{nameOf(mySlot)} と {nameOf(otherSlot)} のペアです。</p>
          ) : (
            <>
              <p>このリンクを相手に送ってください。開いてログインすると参加できます。</p>
              <div className="code-box">{inviteUrl}</div>
              <button className="btn primary" onClick={() => void shareInvite()}>招待リンクを送る</button>
            </>
          )}
        </section>

        <section className="card">
          <h2>iPhone のショートカットで記録</h2>
          <p className="muted small">ホーム画面のアイコンから、アプリを開かずに記録できます。2人それぞれの iPhone で作ります。</p>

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

          <details className="guide" open={!!token || hasToken === false}>
            <summary>ショートカットの作り方</summary>
            <ShortcutGuide token={token} copy={(t, l) => void copy(t, l)} />
          </details>
        </section>

        <button className="btn full" onClick={() => void supabase.auth.signOut()}>ログアウト</button>
      </div>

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
    </>
  );
}
