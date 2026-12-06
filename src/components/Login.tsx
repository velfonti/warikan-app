import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/format';
import { Icon } from './Icon';

export function Login({ hasInvite }: { hasInvite: boolean }) {
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + import.meta.env.BASE_URL },
    });
    if (error) setError(errorMessage(error));
  };

  return (
    <div className="center-screen login">
      <div className="logo"><Icon name="yen" size={44} width={2.4} /></div>
      <h1>わりかん</h1>
      <p className="muted">ふたりの支払いを記録して、まとめて精算</p>
      {hasInvite && <p className="notice">招待リンクを受け取りました。ログインするとペアに参加できます。</p>}
      <button className="btn primary large" onClick={() => void signIn()}>
        Google でログイン
      </button>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
