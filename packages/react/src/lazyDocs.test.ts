import { describe, expect, it } from 'vitest';
import { isLazyBasePart, LAZY_FEATURE_NAMES } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures';
import reference from '../API_REFERENCE.md?raw';
import referenceEn from '../API_REFERENCE.en.md?raw';
import { fullGridFeatures } from './features/full';

// 追加(後から読む入口 段 8): API リファレンス(日本語・英語)の `/lazy` の節が、実装の後から読む機能とずれていないかを見張ります。
//   - 「キー → 読み込む条件」の表のキーが LAZY_FEATURE_NAMES と同じ(同じ順)
//   - 本文の「下の表の N 個(M の機能と…)」(後から読む)と「prop を書かずに効く N つの機能」(最初から入っている)の数が実装の数と同じ
//   後から読む機能を足す / 外すときは、表の行と数を直してください(英語版も同じ行)。
const section = (text: string, heading: string): string => {
  const start = text.indexOf(heading);
  if (start < 0) throw new Error(`見出しがありません: ${heading}`);
  const end = text.indexOf('\n## ', start + heading.length);
  return text.slice(start, end < 0 ? undefined : end);
};

const tableKeys = (text: string, header: string): string[] => {
  const start = text.indexOf(header);
  if (start < 0) throw new Error(`表がありません: ${header}`);
  const lines = text.slice(start).split('\n').slice(2);
  const keys: string[] = [];
  for (const line of lines) {
    const match = /^\| `([A-Za-z]+)` \|/.exec(line);
    if (!match) break;
    keys.push(match[1] ?? '');
  }
  return keys;
};

const lazyCount = LAZY_FEATURE_NAMES.length;
// 基本の部品(コピーと貼り付け・エディタの画面)は /lite で選ぶ機能ではないので、機能の数には入れない。
const lazyFeatureNames = LAZY_FEATURE_NAMES.filter((name) => !isLazyBasePart(name));
const staticCount = Object.keys(fullGridFeatures).length - lazyFeatureNames.length;

describe('API リファレンスの /lazy の節', () => {
  const ja = section(reference, '## 使う機能だけを後から読む(`/lazy` サブパス)');
  const en = section(referenceEn, '## Loading only the features you use, later (the `/lazy` subpath)');

  it('キーの表が後から読む機能と同じ(日本語)', () => {
    expect(tableKeys(ja, '| キー | 読み込む条件(props) |')).toEqual([...LAZY_FEATURE_NAMES]);
  });

  it('キーの表が後から読む機能と同じ(英語)', () => {
    expect(tableKeys(en, '| Key | Loaded when (props) |')).toEqual([...LAZY_FEATURE_NAMES]);
  });

  it('後から読む機能は、基本の部品のほかはすべて全部入りの機能', () => {
    const fullKeys = Object.keys(fullGridFeatures);
    expect(lazyFeatureNames.filter((name) => !fullKeys.includes(name))).toEqual([]);
  });

  it('本文の機能の数が実装と同じ', () => {
    expect(ja).toContain(`下の表の ${lazyCount} 個(${lazyFeatureNames.length} の機能と`);
    expect(ja).toContain(`prop を書かずに効く ${staticCount} つの機能`);
    expect(en).toContain(`the ${lazyCount} entries in the table below (${lazyFeatureNames.length} features`);
    expect(en).toContain(`${staticCount} of the features that work in the all-in-one`);
  });
});