// 2.1〜2.7 の総点検(docs/audits/2026-12-23-sweep)の Solid 版だけの所見の回帰テスト。所見の ID をテスト名に。
import { render } from '@solidjs/web';
import { Loading, createSignal, flush } from 'solid-js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid } from './index';
import type { GridColumn } from './index';

type Row = { id: string; a: string; b: number };

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});
let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const mount = (view: () => ReturnType<typeof SpreadsheetGrid>) => {
  const host = document.createElement('div');
  document.body.append(host);
  dispose = render(view, host);
};

describe('2.1〜2.7 の総点検の回帰(Solid 版)', () => {
  it.each(['left', 'right'] as const)('C2-01: 見出しのフィルター欄 + %s 固定列 + 非同期の行でも、行が届いた後に表が動く', async (pinned) => {
    const columns: GridColumn<Row>[] = [
      { key: 'a', title: 'A', width: 100, filterType: 'text', pinned },
      { key: 'b', title: 'B', width: 100, filterType: 'number' },
    ];
    const [title, setTitle] = createSignal('前');
    mount(() => {
      const [rows] = createSignal<Row[]>(
        () => new Promise<Row[]>((resolve) => setTimeout(() => resolve([{ id: '1', a: 'りんご', b: 1 }]), 20)),
      );
      return (
        <Loading fallback={<p>読み込み中</p>}>
          <h3>{title()}</h3>
          <SpreadsheetGrid rows={rows()} columns={columns} rowKeyGetter={(row) => row.id} height={300} headerFilters />
        </Loading>
      );
    });
    await vi.waitFor(() => expect(document.querySelectorAll('.ssg-header-filter-row input')).toHaveLength(2));
    await vi.waitFor(() => expect(document.body.textContent).toContain('りんご'));
    setTitle('後');
    flush();
    expect(document.querySelector('h3')?.textContent).toBe('後');
  });
});