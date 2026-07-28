# ブラウザ操作ツールの対応表

このスキルはブラウザを自動操作するツールを必要とするが、**特定の1ツールに依存しない。**
以下のいずれかが使えればよい。

1. **Playwright MCP**（既定・優先）
2. **Chrome DevTools MCP**
3. **playwright-cli**（Bash 経由。MCP サーバーの設定が不要なため、MCP が使えない環境の代替になる）

優先順位を 1 → 2 → 3 とする理由は、Playwright MCP と playwright-cli は Chromium 以外
（Firefox・WebKit）にも対応するのに対し、Chrome DevTools MCP は CDP ベースで Chromium 系
専用のため。複数利用できる場合はより広く対応する手段を優先する。

SKILL.md および `references/playwright-workflow.md` は **Playwright MCP のツール名を
代表例として**記述している。Chrome DevTools MCP や playwright-cli を使う場合は、以下の
対応表に従って読み替える。

## 操作の対応表

| 操作 | Playwright MCP | Chrome DevTools MCP | playwright-cli（Bash） |
| --- | --- | --- | --- |
| ページ遷移 | `browser_navigate` | `navigate_page --url` | `playwright-cli goto <url>` |
| 戻る | `browser_navigate_back` | `navigate_page --type back` | `playwright-cli go-back` |
| アクセシビリティツリー取得 | `browser_snapshot` | `take_snapshot` | `playwright-cli snapshot` |
| クリック | `browser_click` | `click` | `playwright-cli click <ref>` |
| 文字入力 | `browser_type` | `fill`（または `type_text`） | `playwright-cli fill <ref> "<text>"` |
| ホバー | `browser_hover` | `hover` | `playwright-cli hover <ref>` |
| キー入力 | `browser_press_key` | `press_key` | `playwright-cli press <key>` |
| JS 評価 | `browser_evaluate` | `evaluate_script` | `playwright-cli eval "<code>"` |
| ビューポート変更 | `browser_resize` | `resize_page`（または `emulate --viewport`） | `playwright-cli resize <w> <h>` |
| スクリーンショット | `browser_take_screenshot`（`filename=` 必須） | `take_screenshot`（`filePath=` 必須） | `playwright-cli screenshot --filename=<path>` |
| ダイアログ処理 | `browser_handle_dialog` | `handle_dialog` | `playwright-cli dialog-accept` / `dialog-dismiss` |

要素の参照方法（Playwright 系の `ref`、Chrome DevTools MCP の `uid`）は名前が違うだけで
同じ役割（直前のスナップショットで得た要素ハンドル）を指す。以降このスキルでは、
これらをまとめて「参照 ID」と呼ぶことがある。

## 利用可能なツールの確認方法

- **Playwright MCP / Chrome DevTools MCP**: 利用可能なツール一覧に、上記対応表にある
  ツール名（`browser_navigate` など、または `navigate_page` など）が含まれるかで判断する。
- **playwright-cli**: Bash で以下のいずれかが通るかを確認する。

  ```
  playwright-cli --version
  npx --no-install playwright --version   # ローカルインストール版がある場合
  ```

  通らない場合は `npm install -g @playwright/cli@latest` の案内をユーザーに示す
  （SKILL.md の「前提の確認」を参照）。

## ツールごとの注意点

### Playwright MCP

このスキルが最も多く動作確認している既定の手段。`references/playwright-workflow.md` の
記述はこのツールを基準にしている。

### Chrome DevTools MCP

- `list_console_messages` に `types: ["issue"]` を渡すと、Chrome 自身が検出する
  ネイティブのアクセシビリティ関連 issue（低コントラスト、ラベル欠落など）が取得できる。
  axe-core とは別エンジンによる検出なので、**手順4（axe-core）の補助として**併用してよい
  （必須の手順ではない。headless 環境では検出されないことがある点に注意）。
- `emulate` でビューポート・配色スキーム・ネットワーク条件・CPU スロットリングをまとめて
  指定できる。RFL-01（200%ズーム相当）や RFL-05（モバイル表示）の設定を宣言的に書ける。
- Chromium 系ブラウザのみのサポートである点に注意する。対象の利用者が特定ブラウザに
  偏っている場合は、その制約をレポートの「実施しなかった手順」に記載する。

### playwright-cli

- `run-code --filename=<script.js>` で、開いている `page` オブジェクトに対して
  ファイルベースの Node コードを実行できる。**同梱の `assets/axe.min.js`
  （約570KB）を、現在のページ状態を保ったまま注入したいとき、`browser_evaluate` /
  `evaluate_script` のようなチャット経由のツール呼び出しでサイズ制限に当たる問題を
  構造的に避けられる。** playwright-cli を使っている場合は、モーダルを開いた状態などの
  axe-core 再実行（`references/playwright-workflow.md` の「方法 B」）でこちらを優先する。
- `route` によるネットワークモッキングで、実際のバックエンドを操作せずにエラー画面・
  空状態を再現できる。手順3（状態バリエーションの列挙）で挙げたエラー表示・空状態のうち、
  破壊的操作なしには再現できないものに使える。
- `state-save` / `state-load` や `--persistent` プロファイルは、`auth-and-safety.md`
  が多要素認証への対応として挙げている「利用者が手動でログインした状態のブラウザを使う」を
  具体的に実現する手段になる。
