import { lazy, Suspense, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { usePairData, usePeople } from './lib/usePairData';
import { Login } from './components/Login';
import { Onboarding } from './components/Onboarding';
import { Home } from './components/Home';
import { History } from './components/History';
import { Settings } from './components/Settings';
import { ToastProvider } from './components/Toast';

const Summary = lazy(() => import('./components/Summary').then((m) => ({ default: m.Summary })));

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
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'ホーム', icon: '🏠' },
  { id: 'history', label: '履歴', icon: '📋' },
  { id: 'summary', label: '集計', icon: '📊' },
  { id: 'settings', label: '設定', icon: '⚙️' },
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
  return (
    <div className="app">
      <header className="app-header">
        <h1>わりかん</h1>
        {state.offline && <span className="offline-badge">オフライン</span>}
      </header>
      <main className="app-main">
        {tab === 'home' && <Home {...ctx} onShowHistory={() => setTab('history')} />}
        {tab === 'history' && <History {...ctx} />}
        {tab === 'summary' && (
          <Suspense fallback={<div className="center-screen"><div className="spinner" /></div>}>
            <Summary {...ctx} />
          </Suspense>
        )}
        {tab === 'settings' && <Settings {...ctx} session={session} />}
      </main>
      <nav className="tab-bar">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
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
