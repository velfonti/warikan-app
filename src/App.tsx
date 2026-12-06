import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { usePairData, usePeople } from './lib/usePairData';
import { Login } from './components/Login';
import { Onboarding } from './components/Onboarding';
import { Home } from './components/Home';
import { History } from './components/History';
import { Settings } from './components/Settings';
import { Summary } from './components/Summary';
import { Icon, type IconName } from './components/Icon';
import { ToastProvider } from './components/Toast';

const INVITE_KEY = 'warikan_invite';

// 招待リンク (?invite=xxx) はログインのリダイレクトをまたぐので保存しておく
function captureInvite() {
  const params = new URLSearchParams(location.search);
  const code = params.get('invite');
  if (code) {
    localStorage.setItem(INVITE_KEY, code);
    params.delete('invite');
    const qs = params.toString();
    history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);
  }
}
captureInvite();

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <ToastProvider>
      {session === undefined ? (
        <div className="center-screen"><div className="spinner" /></div>
      ) : session === null ? (
        <Login hasInvite={!!localStorage.getItem(INVITE_KEY)} />
      ) : (
        <SignedIn session={session} />
      )}
    </ToastProvider>
  );
}

type Tab = 'home' | 'history' | 'summary' | 'settings';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'ホーム', icon: 'home' },
  { id: 'history', label: '履歴', icon: 'list' },
  { id: 'summary', label: '集計', icon: 'chart' },
  { id: 'settings', label: '設定', icon: 'gear' },
];

function SignedIn({ session }: { session: Session }) {
  const { state, reload } = usePairData(session);
  const [tab, setTab] = useState<Tab>('home');
  const data = state.status === 'ready' ? state.data : null;
  const people = usePeople(data, session.user.id);

  if (state.status === 'loading') {
    return <div className="center-screen"><div className="spinner" /></div>;
  }
  if (state.status === 'error') {
    return (
      <div className="center-screen">
        <p className="error-text">読み込みに失敗しました: {state.message}</p>
        <button className="btn" onClick={() => void reload()}>再読み込み</button>
      </div>
    );
  }
  if (state.status === 'no-pair') {
    return (
      <Onboarding
        session={session}
        inviteKey={INVITE_KEY}
        onDone={() => void reload()}
      />
    );
  }

  const ctx = { data: state.data, people, reload, offline: state.offline };
  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo(0, 0);
  };
  return (
    <div className="app">
      <main className="app-main">
        {tab === 'home' && (
          <>
            <header className="top-bar">
              <span />
              <h1 className="quiet">わりかん</h1>
              {state.offline ? <span className="offline">オフライン</span> : <span />}
            </header>
            <Home {...ctx} onShowHistory={() => go('history')} onOpenSettings={() => go('settings')} />
          </>
        )}
        {tab === 'history' && <History {...ctx} />}
        {tab === 'summary' && <Summary {...ctx} />}
        {tab === 'settings' && <Settings {...ctx} session={session} />}
      </main>
      <nav className="tab-bar" aria-label="メニュー">
        {TABS.map((t) => (
          <button
            key={t.id}
            className="tab"
            aria-label={t.label}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => go(t.id)}
          >
            <Icon name={t.icon} size={22} />
          </button>
        ))}
      </nav>
    </div>
  );
}

export type ScreenProps = {
  data: import('./lib/usePairData').PairData;
  people: import('./lib/usePairData').People;
  reload: () => Promise<void>;
  offline: boolean;
};
