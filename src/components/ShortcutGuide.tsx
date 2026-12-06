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

const B = ({ children }: { children: ReactNode }) => <b className="ui">{children}</b>;

/** 支払いを記録する iPhone ショートカットの作り方（金額だけのかんたん版＋足せる項目） */
export function ShortcutGuide({ token, copy }: Props) {
  return (
    <div className="shortcut-guide">
      <p className="small muted">
        できあがると、ホーム画面のアイコンを押す → 金額を入れる → 記録完了の通知、だけで記録できます（カテゴリは食費、払ったのは自分、半分ずつ）。
      </p>

      <ol className="step-list">
        <Step n={1} title={<>上の「トークンを発行」を押して、「トークンをコピー」</>}>
          <p className="small muted">トークンは発行した直後にしか表示されません。最後まで作り終えてから画面を閉じてください。</p>
        </Step>
        <Step n={2} title={<>「ショートカット」アプリを開き、右上の <B>＋</B> をタップ</>} />
        <Step n={3} title={<>下の検索欄に「入力を要求」と入れて <B>入力を要求</B> をタップ</>}>
          <p className="small muted">青い「テキスト」をタップして <B>数字</B> に変え、「プロンプト」に「金額」と入れる</p>
        </Step>
        <Step n={4} title={<>検索欄に「URL」と入れて <B>URLの内容を取得</B> をタップ</>}>
          <p className="small muted">青い「URL」をタップして、このURLを貼り付ける</p>
          <button type="button" className="btn small" onClick={() => copy(SHORTCUT_URL, 'URL')}>URLをコピー</button>
        </Step>
        <Step n={5} title={<>「URLの内容を取得」の右の <B>&gt;</B> をタップして開く</>}>
          <ul className="small">
            <li>方法: <B>GET</B> をタップして <B>POST</B> に変える</li>
            <li>本文を要求: <B>JSON</B> のまま</li>
            <li>
              <B>新規フィールドを追加</B> →「テキスト」→ キーに <code>token</code>、値に1でコピーしたトークンを貼る
              {token && <button type="button" className="btn small inline" onClick={() => copy(token, 'トークン')}>トークンをコピー</button>}
            </li>
            <li>
              <B>新規フィールドを追加</B> →「数字」→ キーに <code>amount</code>、値はキーボードの上に出る <B>指定入力</B> をタップ
            </li>
          </ul>
        </Step>
        <Step n={6} title={<>検索欄に「辞書」と入れて <B>辞書の値を取得</B> をタップ</>}>
          <p className="small muted">青い「キー」をタップして <code>message</code> と入れる</p>
        </Step>
        <Step n={7} title={<>検索欄に「通知」と入れて <B>通知を表示</B> をタップ</>}>
          <p className="small muted">最初から入っている文字を消して、キーボードの上の <B>辞書の値</B> をタップ</p>
        </Step>
        <Step n={8} title={<>いちばん上の名前をタップ → <B>名称変更</B> で「わりかん」にして <B>完了</B></>} />
        <Step n={9} title={<>ホーム画面に置く</>}>
          <p className="small muted">ショートカットの一覧で「わりかん」を長押し → <B>共有</B> → <B>ホーム画面に追加</B></p>
        </Step>
      </ol>

      <p className="small">試しに押して「✅ 食費 ◯円 を登録しました」と通知が出れば完成です。エラーのときは理由が通知に出ます。</p>

      <details className="guide">
        <summary>もっと入れたいとき（内容・カテゴリ・相手が払った）</summary>
        <p className="small muted">5 の「新規フィールドを追加」で項目を足します。値に使う入力は、3 と同じように「URLの内容を取得」より前に追加しておきます。</p>
        <ul className="small">
          <li>
            <b>内容</b>: 「入力を要求」（テキスト、プロンプト「内容」）を足して、テキスト <code>description</code> = その入力の <B>指定入力</B>
          </li>
          <li>
            <b>カテゴリを選ぶ</b>（押すたびに一覧から選べるようになります）
            <ol className="sub-steps">
              <li>ショートカットの一覧で「わりかん」の右上の <B>…</B> をタップして編集を開く</li>
              <li>検索欄に「リスト」と入れて <B>リスト</B> をタップ。項目を下の5つにする（項目をタップして書き換え、足りない分は <B>新規項目を追加</B>）</li>
              <li>検索欄に「リストから選択」と入れて <B>リストから選択</B> をタップ</li>
              <li>いま足した2つを、それぞれ長押しして <B>いちばん上</B> までドラッグ（「リスト」→「リストから選択」の順）</li>
              <li>「URLの内容を取得」の本文で <B>新規フィールドを追加</B> →「テキスト」→ キーに <code>category</code>、値はキーボードの上の <B>選択された項目</B></li>
            </ol>
            <div className="code-box">{CATEGORIES.map((c) => c.name).join('\n')}</div>
          </li>
          <li>
            <b>相手が払った</b>: テキスト <code>payer</code> = <code>other</code>。ショートカットを複製して「わりかん（相手）」を作るのがかんたんです（省略すると自分）
          </li>
          <li>
            <b>自分の分</b>: 数字 <code>my_share</code> = 自分の分の金額（省略すると半分）
          </li>
        </ul>
      </details>
    </div>
  );
}
