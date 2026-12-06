import { useEffect, useState } from 'react';
import { launchUrl, lookupApp, safeUrl, searchApps, shortcutNameOf, shortcutUrl, storeIdOf, type StoreApp } from '../lib/apps';
import { errorMessage } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { AppLink } from '../lib/types';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { useToast } from './Toast';

const MAX_APPS = 6;

/** 精算画面から開くアプリの設定（一人ずつ） */
export function AppsSettings({ apps, userId, offline, reload }: { apps: AppLink[]; userId: string; offline: boolean; reload: () => Promise<void> }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (next: AppLink[], msg: string) => {
    setBusy(true);
    const { error } = await supabase.from('members').update({ apps: next }).eq('user_id', userId);
    setBusy(false);
    if (error) {
      toast(`❌ ${errorMessage(error)}`);
      return false;
    }
    toast(msg);
    await reload();
    return true;
  };

  const add = async (a: StoreApp) => {
    if (apps.some((x) => x.store_url === a.store_url)) return toast('もう登録されています');
    if (await save([...apps, { name: a.name, store_url: a.store_url, icon: a.icon }], `✅ ${a.name} を追加しました`)) setAdding(false);
  };

  return (
    <section className="card">
      <h2>精算で開くアプリ</h2>
      <p className="muted small">精算画面にボタンが出て、すぐ開けます。自分の iPhone で使うアプリを登録してください（相手とは別々）。</p>

      {apps.length > 0 && (
        <ul className="rows lined well">
          {apps.map((a, i) => (
            <li key={a.store_url + i}>
              <button className="row-btn" disabled={offline} onClick={() => setEditing(i)} aria-label={`${a.name} の設定`}>
                <AppIcon app={a} />
                <span className="row-main">
                  <span className="row-desc">{a.name}</span>
                  <span className="row-sub">{a.open_url ? (shortcutNameOf(a.open_url) ? `ショートカット「${shortcutNameOf(a.open_url)}」で開く` : '直接開く') : 'App Store から開く'}</span>
                </span>
                <Icon name="right" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {apps.length < MAX_APPS && (
        <button className="btn" disabled={offline} onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} />アプリを追加
        </button>
      )}

      {adding && <AddAppModal busy={busy} onPick={(a) => void add(a)} onClose={() => setAdding(false)} />}
      {editing !== null && apps[editing] && (
        <EditAppModal
          app={apps[editing]}
          busy={busy}
          onSave={async (a) => {
            if (await save(apps.map((x, i) => (i === editing ? a : x)), '✅ 保存しました')) setEditing(null);
          }}
          onRemove={async () => {
            if (await save(apps.filter((_, i) => i !== editing), '🗑 削除しました')) setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

export function AppIcon({ app, size = 36 }: { app: AppLink; size?: number }) {
  const icon = safeUrl(app.icon);
  return icon?.startsWith('https://') ? (
    <img className="app-icon" src={icon} alt="" width={size} height={size} />
  ) : (
    <span className="app-icon placeholder" style={{ width: size, height: size }}><Icon name="bank" /></span>
  );
}

function AddAppModal({ busy, onPick, onClose }: { busy: boolean; onPick: (a: StoreApp) => void; onClose: () => void }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<StoreApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = term.trim();
    if (!t) return setResults(null);
    let alive = true;
    const timer = setTimeout(async () => {
      setError(null);
      try {
        const id = storeIdOf(t);
        const found = id ? [await lookupApp(id)].filter((x): x is StoreApp => !!x) : await searchApps(t);
        if (alive) setResults(found);
      } catch {
        if (alive) setError('検索できませんでした。通信を確認してください');
      }
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [term]);

  return (
    <Modal title="アプリを追加" onClose={onClose}>
      <label className="search-box">
        <Icon name="search" />
        <input type="search" autoFocus aria-label="アプリ名" placeholder="アプリ名（例: 東京スター銀行）" value={term} onChange={(e) => setTerm(e.target.value)} />
      </label>
      <p className="muted small">App Store のリンクを貼り付けても追加できます。</p>
      {error && <p className="error-text">{error}</p>}
      {results && results.length === 0 && <p className="empty">見つかりませんでした</p>}
      {results && results.length > 0 && (
        <ul className="rows lined well">
          {results.map((a) => (
            <li key={a.store_url}>
              <button className="row-btn" disabled={busy} onClick={() => onPick(a)}>
                <AppIcon app={a} />
                <span className="row-main">
                  <span className="row-desc">{a.name}</span>
                  <span className="row-sub">{a.seller}</span>
                </span>
                <Icon name="plus" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

type OpenWay = 'store' | 'shortcut' | 'url';

function EditAppModal({ app, busy, onSave, onRemove, onClose }: {
  app: AppLink; busy: boolean; onSave: (a: AppLink) => void; onRemove: () => void; onClose: () => void;
}) {
  const sc = shortcutNameOf(app.open_url);
  const [name, setName] = useState(app.name);
  const [way, setWay] = useState<OpenWay>(app.open_url ? (sc !== null ? 'shortcut' : 'url') : 'store');
  const [shortcut, setShortcut] = useState(sc ?? '');
  const [url, setUrl] = useState(sc === null ? app.open_url ?? '' : '');

  const openUrl = way === 'shortcut' ? (shortcut.trim() ? shortcutUrl(shortcut) : null) : way === 'url' ? safeUrl(url) : null;
  const ok = name.trim() !== '' && (way === 'store' || openUrl !== null);
  const preview = launchUrl({ ...app, open_url: openUrl ?? undefined });

  return (
    <Modal title="アプリの設定" onClose={onClose}>
      <label className="field-label">
        表示名
        <input className="field-input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
      </label>

      <div className="field-label">
        開き方
        <div className="split three" role="group" aria-label="開き方">
          <button type="button" className="pick" aria-pressed={way === 'store'} onClick={() => setWay('store')}>App Store</button>
          <button type="button" className="pick" aria-pressed={way === 'shortcut'} onClick={() => setWay('shortcut')}>ショートカット</button>
          <button type="button" className="pick" aria-pressed={way === 'url'} onClick={() => setWay('url')}>URL</button>
        </div>
      </div>

      {way === 'store' && <p className="muted small">App Store のページが開きます。アプリが入っていれば「開く」を押してください。</p>}
      {way === 'shortcut' && (
        <>
          <label className="field-label">
            ショートカット名
            <input className="field-input" value={shortcut} maxLength={60} placeholder="例: 銀行を開く" onChange={(e) => setShortcut(e.target.value)} />
          </label>
          <div className="steps">
            <p className="small">ワンタップでアプリが直接開くようになります。先に iPhone でショートカットを1つ作ります。</p>
            <ol>
              <li>iPhone の「<b>ショートカット</b>」アプリを開く</li>
              <li>右上の「<b>＋</b>」をタップ</li>
              <li>下の検索欄に「<b>Appを開く</b>」と入れて、出てきた「Appを開く」をタップ</li>
              <li>青い文字の「<b>App</b>」をタップして、開きたいアプリ（{app.name}）を選ぶ</li>
              <li>上の名前（「Appを開く」）をタップ →「<b>名称変更</b>」で名前を付ける（例: 銀行を開く）</li>
              <li>「<b>完了</b>」をタップ</li>
              <li>ここの「ショートカット名」に、付けた名前を<b>そのまま</b>入れて保存</li>
            </ol>
            <p className="muted small">はじめて開くときに「ショートカットを開きますか」と聞かれたら「開く」を押してください。下の「試しに開く」で確かめられます。</p>
          </div>
        </>
      )}
      {way === 'url' && (
        <label className="field-label">
          URL（アプリの URL スキームなど）
          <input className="field-input" value={url} placeholder="例: paypay://" inputMode="url" autoCapitalize="off" onChange={(e) => setUrl(e.target.value)} />
        </label>
      )}

      {preview && (
        <a className="btn small" href={preview} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />試しに開く</a>
      )}

      <div className="modal-actions">
        <button className="btn danger" disabled={busy} onClick={onRemove}><Icon name="trash" size={16} />削除</button>
        <button
          className="btn primary"
          disabled={!ok || busy}
          onClick={() => onSave({ ...app, name: name.trim(), open_url: openUrl ?? undefined })}
        >
          保存
        </button>
      </div>
    </Modal>
  );
}
