# スクリーンリーダーの読み上げを録る(NVDA / VoiceOver)

表を人と同じキーで動かして、スクリーンリーダーが読んだ文をそのまま録る台本です。[Guidepup](https://www.guidepup.dev/) で、Windows の NVDA(+ Chromium)と macOS の VoiceOver(+ WebKit = Playwright の Safari 相当)を動かします。Linux のコンテナでは動かないので、GitHub Actions の「Screen reader」(`.github/workflows/screen-reader.yml`)で回します。

- **回し方**: GitHub の Actions →「Screen reader」→「Run workflow」。`gh api -X POST repos/<所有者>/<リポジトリ>/actions/workflows/screen-reader.yml/dispatches -f ref=<ブランチ>` でも回せます(`-f 'inputs[grep]=edit'` で場面を絞る)。6〜10 分ほど。PR ごとには回しません。
- **結果の見方**: ジョブの要約(Summary)と成果物 `screen-reader-nvda` / `screen-reader-voiceover`(`<スクリーンリーダー>-<場面>.md` と `.json`)。成果物の置き場に届かない環境からは、同じ中身を注記(`gh api repos/…/check-runs/<ジョブの ID>/annotations`)で読めます(`annotate.mjs`)。
- **場面**: `app/main.tsx` の短い受注の表。`?s=edit|pinned|group|tree|big&lang=en`。`public/` には、VoiceOver の End キーの動きを切り分けるための、グリッドを使わないページもあります(形だけを写した `variants.html` と、ほかの表の `other.html`)。`tests/record.spec.mjs` の `cut` はその写しから一部を外す指定、`mac-jump-ja` は Mac の `⌘+矢印` で端へ移る場面です。手元で開くときは `pnpm exec vp dev --config audit/screen-reader/vite.config.ts`(port 5191)。
- **台本**: `tests/record.spec.mjs`。キーは OS のキーとして送るので、NVDA のモードの切り替え(ブラウズ / フォーカス)も本物と同じに起きます。
- `package.json` は npm で入れる単体のもの(pnpm の workspace の外)。版は固定で、Guidepup は Node 24 以上が要ります。
- 記録: `docs/audits/2026-12-31-accessibility/README.md`。