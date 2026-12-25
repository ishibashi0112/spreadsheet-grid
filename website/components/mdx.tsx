import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import type { FunctionComponent } from 'react';
import { LiteDemoLoader } from '@/components/demo/lite-demo-loader';
import { LazyDemoLoader } from '@/components/demo/lazy-demo-loader';
import { AiFilterDemoLoader } from '@/components/demo/ai-filter-demo-loader';
import { AiAgentDemoLoader } from '@/components/demo/ai-agent-demo-loader';
import { AiCustomDemoLoader } from '@/components/demo/ai-custom-demo-loader';
import * as demos from '@/components/demo/docs-demos';
import { FrameworkCodeBlockTabs } from '@/components/framework-code-tabs';
import { ApiFrameworkNote } from '@/components/api-framework-note';
import { FrameworkOnly } from '@/components/framework-only';

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    // React / Solid のコードのタブは選んだフレームワークで開く(lib/framework)
    CodeBlockTabs: FrameworkCodeBlockTabs,
    // ライブデモ(MDX から <XxxDemo /> で埋め込み)。足すときは docs-demos.tsx へ(ここで直接 import すると全ページがそのデモの
    // JS を読む)。下の 5 つは、サーバーで描かないデモ。型は MDXComponents に合わせて関数の部品として渡す(中身は next/dynamic)。
    ...(demos as Record<keyof typeof demos, FunctionComponent>),
    LiteDemo: LiteDemoLoader,
    LazyDemo: LazyDemoLoader,
    AiFilterDemo: AiFilterDemoLoader,
    AiAgentDemo: AiAgentDemoLoader,
    AiCustomDemo: AiCustomDemoLoader,
    // API リファレンスの先頭の React / Solid の注記(scripts/sync-api-pages.mjs が入れる)
    ApiFrameworkNote,
    // 片方のフレームワークだけの話の印
    FrameworkOnly,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}