import type { ReactNode } from 'react';
import { SHORTCUT_URL } from '../lib/supabase';
import { CATEGORIES } from '../lib/types';

interface Props {
  token: string | null;
  copy: (text: string, label: string) => void;
}

function Step({ n, title, children }: { n: number; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="step">
      <span className="step-n">{n}</span>
      <div className="step-body">
        <p className="step-title">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** ショートカット編集画面の操作カードを絵で再現（実際の画面は使わない） */
function Card({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <div className="ac-card">
      <span className="ac-icon" style={{ background: icon }} />
      <div className="ac-text">{children}</div>
    </div>
  );
}
const V = ({ children, icon }: { children: ReactNode; icon?: string }) => (
  <span className="ac-var">{icon && <span className="ac-mini" style={{ background: icon }} />}{children}</span>
);
const ORANGE = '#F29A38', CYAN = '#4FC3E8', GREEN = '#4CC764', RED = '#EE4B4B', BOOK = '#F08A3C';

function ActionsMock() {
  return (
    <div className="ac" role="img" aria-label="できあがりの並び: リスト、リスト から選択、内容 で テキスト を要求、金額 で 数字 を要求、URLの内容を取得、message の値を取得、通知を表示">
      <div className="ac-card list">
        <div className="ac-head"><span className="ac-icon" style={{ background: ORANGE }} /><b>リスト</b></div>
        {CATEGORIES.map((c) => <div key={c.name} className="ac-item"><span className="ac-minus" />{c.name}</div>)}
      </div>
      <Card icon={CYAN}><V icon={ORANGE}>リスト</V> から選択</Card>
      <Card icon={CYAN}><V>内容</V> で <V>テキスト</V> を要求</Card>
      <Card icon={CYAN}><V>金額</V> で <V>数字</V> を要求</Card>
      <Card icon={GREEN}><V>https://…（コピーしたURL）</V> の内容を取得</Card>
      <Card icon={BOOK}><V icon={GREEN}>URLの内容</V> 内の <V>message</V> の <V>値</V> を取得</Card>
      <Card icon={RED}>通知 <V icon={BOOK}>辞書の値</V> を表示</Card>
    </div>
  );
}

/** 「URLの内容を取得」を開いたときの本文の見た目（トークンが写らないよう絵で再現） */
function BodyMock() {
  const Chip = ({ color, children }: { color: string; children: ReactNode }) => (
    <span className="mock-chip"><span className="mock-dot" style={{ background: color }} />{children}</span>
  );
  return (
    <div className="mock" role="img" aria-label="本文の設定の見本: 方法 POST、本文を要求 JSON、token・category・description・amount の4つ">
      <div className="mock-row"><span>方法</span><span className="mock-blue">POST</span></div>
      <div className="mock-row"><span>本文を要求</span><span className="mock-blue">JSON</span></div>
      <div className="mock-row"><span className="mock-key">token</span><span>wk_…（トークン）</span></div>
      <div className="mock-row"><span className="mock-key">category</span><Chip color="#5AC8FA">選択された項目</Chip></div>
      <div className="mock-row"><span className="mock-key">description</span><Chip color="#5AC8FA">指定入力</Chip></div>
      <div className="mock-row"><span className="mock-key">amount</span><Chip color="#5AC8FA">指定入力</Chip></div>
    </div>
  );
}

const B = ({ children }: { children: ReactNode }) => <b className="ui">{children}</b>;

/** 支払いを記録する iPhone ショートカットの作り方 */
export function ShortcutGuide({ token, copy }: Props) {
  return (
    <div className="shortcut-guide">
      <p className="small muted">
        できあがると、ホーム画面のアイコンを押す → カテゴリを選ぶ → 内容を入れる → 金額を入れる、で記録できます。
      </p>
      <div className="notice small">
        負担は自動で決まります: <b>食費は全額が相手の分</b>、<b>それ以外は割り勘</b>。払ったのは自分として記録します。内容は必ず入れてください（空だとエラーになります）。
      </div>

      <div className="shots">
        <p className="small"><b>できあがりの形</b>（上から順にこの並びになればOK）</p>
        <ActionsMock />
        <p className="small muted">操作は追加するといちばん下に入ります。順番が違ったら、カードを長押ししてドラッグで並べ替えてください。</p>
      </div>

      <ol className="step-list">
        <Step n={1} title={<>上の「トークンを発行」を押して、「トークンをコピー」</>}>
          <p className="small muted">トークンは発行した直後にしか表示されません。最後まで作り終えてから画面を閉じてください。</p>
        </Step>
        <Step n={2} title={<>「ショートカット」アプリを開き、右上の <B>＋</B> をタップ</>} />
        <Step n={3} title={<>下の検索欄に「リスト」と入れて <B>リスト</B> をタップ</>}>
          <p className="small muted">項目を次の5つにする（項目をタップして書き換え、足りない分は <B>新規項目を追加</B>）</p>
          <div className="code-box">{CATEGORIES.map((c) => c.name).join('\n')}</div>
        </Step>
        <Step n={4} title={<>検索欄に「リストから選択」と入れて <B>リストから選択</B> をタップ</>} />
        <Step n={5} title={<>検索欄に「入力を要求」と入れて <B>入力を要求</B> をタップ</>}>
          <p className="small muted">「プロンプト」に「内容」と入れる（種類は「テキスト」のまま）</p>
        </Step>
        <Step n={6} title={<>もう一度 <B>入力を要求</B> を追加</>}>
          <p className="small muted">青い「テキスト」をタップして <B>数字</B> に変え、「プロンプト」に「金額」と入れる</p>
        </Step>
        <Step n={7} title={<>検索欄に「URL」と入れて <B>URLの内容を取得</B> をタップ</>}>
          <p className="small muted">青い「URL」をタップして、このURLを貼り付ける</p>
          <button type="button" className="btn small" onClick={() => copy(SHORTCUT_URL, 'URL')}>URLをコピー</button>
        </Step>
        <Step n={8} title={<>「URLの内容を取得」の右の <B>&gt;</B> をタップして開く</>}>
          <ul className="small">
            <li>方法: <B>GET</B> をタップして <B>POST</B> に変える</li>
            <li>本文を要求: <B>JSON</B> のまま</li>
            <li>
              <B>新規フィールドを追加</B> → 種類を選ぶ → キーを打つ → 値を入れる、を4回。値は、欄をタップ → キーボードの上の <B>変数を選択</B> → 使う操作のカードをタップ、で選べます
              <table className="fields">
                <thead><tr><th>種類</th><th>キー</th><th>値</th></tr></thead>
                <tbody>
                  <tr><td>テキスト</td><td><code>token</code></td><td>1でコピーしたトークンを貼る</td></tr>
                  <tr><td>テキスト</td><td><code>category</code></td><td>4「リストから選択」の <B>選択された項目</B></td></tr>
                  <tr><td>テキスト</td><td><code>description</code></td><td>5「内容」の <B>指定入力</B></td></tr>
                  <tr><td>数字</td><td><code>amount</code></td><td>6「金額」の <B>指定入力</B></td></tr>
                </tbody>
              </table>
              {token && <button type="button" className="btn small inline" onClick={() => copy(token, 'トークン')}>トークンをコピー</button>}
            </li>
          </ul>
          <p className="small"><b>できあがりの見本</b></p>
          <BodyMock />
          <p className="small warn">値に「<b>0項目</b>」と出たら、種類が「配列」になっています。赤い − で消して、「<b>テキスト</b>」で追加し直してください。</p>
        </Step>
        <Step n={9} title={<>検索欄に「辞書」と入れて <B>辞書の値を取得</B> をタップ</>}>
          <p className="small muted">青い「キー」をタップして <code>message</code> と入れる</p>
        </Step>
        <Step n={10} title={<>検索欄に「通知」と入れて <B>通知を表示</B> をタップ</>}>
          <p className="small muted">最初から入っている文字を消して、キーボードの上の <B>辞書の値</B> をタップ</p>
        </Step>
        <Step n={11} title={<>いちばん上の名前をタップ → <B>名称変更</B> で「わりかん」にして <B>完了</B></>} />
        <Step n={12} title={<>ホーム画面に置く</>}>
          <p className="small muted">ショートカットの一覧で「わりかん」を長押し → <B>共有</B> → <B>ホーム画面に追加</B></p>
        </Step>
      </ol>

      <p className="small">試しに押して「✅ 電気 3,000円（割り勘）を登録しました」のような通知が出れば完成です。うまくいかないときは理由が通知に出ます。</p>

      <details className="guide">
        <summary>決まりと違う記録をしたいとき</summary>
        <ul className="small">
          <li><b>相手が払った</b>: テキスト <code>payer</code> = <code>other</code> を足す。ショートカットを複製して「わりかん（相手）」を作るのがかんたんです</li>
          <li><b>自分の分を決めたい</b>: 数字 <code>my_share</code> = 自分の分の金額を足すと、上の決まりより優先されます</li>
          <li>細かい調整はアプリの記録画面からもできます</li>
        </ul>
      </details>
    </div>
  );
}
