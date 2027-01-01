// 監査ハーネスの dev サーバーに、/lazy が後から読む基本の部品(コピーと貼り付け・エディタの画面)と、エディタの機能(日付と時刻・検索できる選択)を止めておく・失敗させる口を足します
//   (t-lazy-early.mjs)。page.route の無い Firefox(geckodriver)/ WebKitGTK でも回せるように、サーバーの側で止めます。時間で遅らせると
//   ページを開くのが遅いブラウザでは開く前に届いてしまうので、台本が合図するまで返しません。
//   /__parts?mode=hold(止めておく)→ /__parts?mode=pass(止めていた分も返し、後はそのまま)。mode=fail は 503 を返します。
import type { Plugin } from 'vite';

const PART_RE = /\/(?:clipboardPart|cellEditorPart|dateTimeEditors|selectSearch)\.ts(?:\?|$)/;

export const slowParts = (): Plugin => ({
  name: 'ssg-harness-slow-parts',
  configureServer(server) {
    let mode = 'pass';
    let held: (() => void)[] = [];
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/__parts') {
        mode = url.searchParams.get('mode') ?? 'pass';
        const released = held;
        held = [];
        released.forEach((release) => release());
        res.end('ok');
      } else if (!PART_RE.test(url.pathname) || mode === 'pass') {
        next();
      } else if (mode === 'hold') {
        held.push(next);
      } else {
        res.statusCode = 503;
        res.end();
      }
    });
  },
});