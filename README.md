# わりかん

ふたり専用の割り勘アプリ（PWA）。支払いを記録して、まとめて精算します。

- 公開先: https://velfonti.github.io/warikan-app/
- 要件: [docs/requirements.md](docs/requirements.md)

## 構成

| | |
|---|---|
| フロント | Vite + React + TypeScript（`src/`）、vite-plugin-pwa、Recharts |
| データ | Supabase（プロジェクト `warikan`、東京リージョン） |
| スキーマ | `supabase/migrations/`（テーブル・RLS・関数） |
| 公開 | GitHub Actions → GitHub Pages（`main` に push すると公開） |

計算ロジック（`src/lib/calc.ts`）はデータベースの `other_share` / `pair_balance` と同じ式です。片方を変えるときはもう片方も変えてください。

## 開発

```sh
npm install
npm run dev      # http://localhost:5173/warikan-app/
npm test         # 計算ロジックのテスト
npm run build
```

## 初回セットアップ（手作業）

### 1. Google ログイン用の OAuth クライアントを作る（Google Cloud Console）
1. https://console.cloud.google.com/ でプロジェクトを作成（既存のものでも可）。
2. 「API とサービス」→「OAuth 同意画面」: ユーザーの種類は「外部」。アプリ名「わりかん」、サポートメールを入力。
   公開ステータスが「テスト」のままなら、「テストユーザー」に2人の Gmail アドレスを追加する。
3. 「認証情報」→「認証情報を作成」→「OAuth クライアント ID」
   - 種類: ウェブ アプリケーション
   - 承認済みのリダイレクト URI: `https://yrwhduuslkipmlnfoplf.supabase.co/auth/v1/callback`
4. 表示された「クライアント ID」と「クライアント シークレット」を控える。

### 2. Supabase の設定（ダッシュボード → プロジェクト `warikan`）
1. Authentication → Sign In / Providers → **Google** を有効にし、上の ID とシークレットを貼り付けて保存。
2. Authentication → URL Configuration
   - Site URL: `https://velfonti.github.io/warikan-app/`
   - Redirect URLs に追加: `https://velfonti.github.io/warikan-app/`、`http://localhost:5173/warikan-app/`
3. （任意）Sign In / Providers → Email を無効にする（Google だけで使うため）。

### 3. GitHub Pages の公開元を切り替える
リポジトリの Settings → Pages → Build and deployment → Source を **GitHub Actions** にする。

### 4. `main` にマージする
マージすると Actions がテスト・ビルドして公開します。v1 の画面は v2 に置き換わります（v1 のコードは git の履歴に残っています）。
