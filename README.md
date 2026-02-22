# autoantigravity

Antigravity IDE (Google) を Chrome DevTools Protocol (CDP) 経由で遠隔操作する CLI ユーティリティです。

現在は Windows での実機運用を前提に開発していますが、コードは macOS/Linux 対応を見据えて整理中です。

## できること

- Antigravity を CDP 有効で起動 (`autoag launch`)
- 対象ウィンドウへの接続
- 新規ウィンドウ作成
- 新規チャット開始
- モデル切り替え
- モード切り替え (`Fast` / `Planning` など)
- 入力欄へのテキスト注入
- 送信
- 応答完了待機
- 最新応答の読み取り

## 様子

![8c027a7e37ce267431498195cfd004cd](https://github.com/user-attachments/assets/e9fbeee4-449f-4bd7-aef2-d9aa38624329)


## 仕組み（概要）

- `http://127.0.0.1:9222/json` で CDP ターゲットを発見
- Workbench ターゲット (`workbench.html`) に WebSocket 接続
- `Runtime.evaluate` で DOM / iframe 内 UI を探索・操作
- Lexical 系エディタ対策として `document.execCommand('insertText')` を使用

UI セレクタに依存するため、Antigravity の UI 更新により調整が必要になる場合があります。

## 前提条件

- Antigravity がインストールされていること
- CDP ポート (`--remote-debugging-port=9222`) を付けて起動すること

`autoag launch` を使うと、CDP ポート付き起動を CLI から実行できます。

## インストール / 開発セットアップ

```bash
npm install
```

開発中に CLI を直接実行:

```bash
npm run autoag -- --help
```

## 使い方

ヘルプ:

```bash
autoag --help
```

Antigravity を CDP 有効で起動（推奨）:

```bash
autoag launch
```

テスト用ワークスペースを開いて起動:

```bash
autoag launch "C:\\Users\\yuiseki\\src\\autoantigravitytest"
```

Windows 既定パス以外の実行ファイルを使う:

```bash
autoag launch --exe "C:\\path\\to\\Antigravity.exe"
```

または環境変数:

```bash
set AUTOAG_ANTIGRAVITY_PATH=C:\path\to\Antigravity.exe
autoag launch
```

基本操作:

```bash
autoag model "Gemini 3 Flash"
autoag mode "Fast"
autoag input "こんにちは。"
autoag submit
autoag wait
autoag read
```

特定ウィンドウをタイトルで指定:

```bash
autoag --title "Antigravity" read
```

## npm scripts

- `npm run lint`: `src` / `src/__tests__` / `tests` / `scripts` の TypeScript 型チェック
- `npm run build`: `dist/` をクリーンして本体 CLI をビルド
- `npm run test`: ユニットテスト
- `npm run test:e2e`: E2E テスト一式
- `npm run test:e2e:windows`: Windows E2E
- `npm run test:e2e:macos`: macOS E2E（現状 placeholder）
- `npm run test:e2e:linux`: Linux E2E（現状 placeholder）

## ディレクトリ構成（主要）

- `src/`: 公開 CLI 本体 (`cli`, `actions`, `cdp`, `launch`, `platform`)
- `scripts/`: 調査・診断・試行錯誤用スクリプト（配布対象外）
- `tests/e2e/`: プラットフォーム別 E2E テスト
- `docs/`: ADR と CDP メモ

## 現在のサポート状況

- Windows: 実機前提で運用 / E2E テストあり
- macOS: 実装整理中（E2E placeholder）
- Linux: 実装整理中（E2E placeholder）

## 注意点

- Antigravity の UI 変更で `model` / `mode` / `submit` などの DOM 探索が壊れる可能性があります。
- CDP が有効でない状態では接続できません（`autoag launch` の利用を推奨）。

## Special Thanks

- [harunamitrader/antigravity-discord-bot](https://github.com/harunamitrader/antigravity-discord-bot) を大いに参考にしました。
