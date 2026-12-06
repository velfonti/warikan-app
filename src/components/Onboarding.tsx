import { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/format';

export function Onboarding({ session, inviteKey, onDone }: { session: Session; inviteKey: string; onDone: () => void }) {
  const invite = localStorage.getItem(inviteKey);
  const googleName = (session.user.user_metadata?.full_name as string | undefined)?.split(/\s+/)[0] ?? '';
  const [name, setName] = useState(googleName.slice(0, 20));
  const [code, setCode] = useState(invite ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => PromiseLike<{ error: unknown }>) => {
    setBusy(true);
    setError(null);
    const { error } = await fn();
    setBusy(false);
    if (error) {
      setError(errorMessage(error));
      return;
    }
    localStorage.removeItem(inviteKey);
    onDone();
  };

  const create = () => run(() => supabase.rpc('create_pair', { display_name: name.trim() }));
  const join = () => {
    const c = extractCode(code);
    if (!c) return setError('招待リンクを貼り付けてください');
    return run(() => supabase.rpc('join_pair', { invite_code: c, display_name: name.trim() }));
  };

  return (
    <div className="center-screen onboarding">
      <h1>はじめに</h1>
      <label className="field-label" style={{ width: '100%', textAlign: 'left' }}>
        あなたの表示名
        <input className="field-input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="例: たろう" />
      </label>

      {invite ? (
        <section className="card">
          <h2>招待されたペアに参加</h2>
          <button className="btn primary large" disabled={busy} onClick={() => void join()}>参加する</button>
        </section>
      ) : (
        <>
          <section className="card">
            <h2>新しくペアを作る</h2>
            <p className="muted small">作ったあと、設定画面の招待リンクを相手に送ります。</p>
            <button className="btn primary large" disabled={busy} onClick={() => void create()}>ペアを作る</button>
          </section>
          <section className="card">
            <h2>招待リンクで参加する</h2>
            <input className="field-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="招待リンクを貼り付け" />
            <button className="btn large" disabled={busy || !code} onClick={() => void join()}>参加する</button>
          </section>
        </>
      )}
      {error && <p className="error-text">{error}</p>}
      <button className="btn small" onClick={() => void supabase.auth.signOut()}>ログアウト</button>
    </div>
  );
}

function extractCode(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.searchParams.get('invite');
  } catch {
    return s;
  }
}
