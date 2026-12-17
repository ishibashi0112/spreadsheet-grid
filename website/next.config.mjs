import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

// 変更(Solid を対等に): 「はじめる」のページを React / Solid ごとに分けたので、前の URL を新しい URL へ転送する
//   (npm の README・同梱の Skill・CHANGELOG が前の URL を指している)。末尾に .md を付けた Markdown の URL も同じ。
const MOVED = [
  ['/docs/installation', '/docs/react/installation'],
  ['/docs/quick-start', '/docs/react/quick-start'],
  ['/docs/guides/nextjs', '/docs/react/nextjs'],
  ['/docs/solid', '/docs/solid/installation'],
  ['/docs/react', '/docs/react/installation'],
];

// 追加(URL の移転): サイトの URL をライブラリ名に揃えて spreadsheet-grid.vercel.app へ移し(2026-12-09)、
//   さらに独自ドメイン spreadsheet-grid.dev へ移した(2026-12-17。Google の検索結果で vercel.app のサイトの名前が
//   「Vercel」と出てしまうため)。前の URL で来たときは、同じパスとクエリのまま新しい URL へ恒久的に転送する
//   (npm の README・同梱の Skill・CHANGELOG・Zenn の記事・検索結果が前の URL を指している)。転送が 2 段にならないよう、
//   どちらの前の URL も新しい URL へ直接送る。前のドメインは Vercel のプロジェクトの Domains から外さない
//   (外すとこの転送まで届かない)。プレビューの URL は対象外。
const PREVIOUS_HOSTS = ['datasheet-grid.vercel.app', 'spreadsheet-grid.vercel.app'];
const SITE_ORIGIN = 'https://spreadsheet-grid.dev';

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  async redirects() {
    return [
      ...PREVIOUS_HOSTS.map((host) => ({
        source: '/:path*',
        has: [{ type: 'host', value: host }],
        destination: `${SITE_ORIGIN}/:path*`,
        permanent: true,
      })),
      ...MOVED.flatMap(([source, destination]) => [
        { source, destination, permanent: true },
        { source: `${source}.md`, destination: `${destination}.md`, permanent: true },
      ]),
    ];
  },
};

export default withMDX(config);
