// 追加(2.2.0 / エージェントの道具を広げる): エージェントの道具の、列の固定と並び(set_view の pin / order)・行のグループの
//   一覧と探し方(get_view / open_rows)・列のグループの一覧です。どれも公開のハンドルが返す形(GridState の columns・
//   getGroupRows() の記述子・columnGroups の定義)だけを読みます(React 版・Solid 版で同じに動く)。
import type { GridColumnGroup, GridColumnState, GridGroupRow } from '../model/gridTypes.core';

/** set_view の入力に、列の固定(pin)と並び(order)を足します(allowColumnLayout のときだけ)。列のキーの形は hide と同じ。 */
export const withColumnLayoutFields = (schema: Record<string, unknown>): Record<string, unknown> => {
  const properties = schema.properties as Record<string, unknown>;
  const columnKey = (properties.hide as { items: unknown }).items;
  return {
    ...schema,
    required: [...(schema.required as string[]), 'pin', 'order'],
    properties: {
      ...properties,
      pin: {
        anyOf: [
          {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['column', 'side'],
              properties: { column: columnKey, side: { type: 'string', enum: ['left', 'right', 'none'] } },
            },
          },
          { type: 'null' },
        ],
      },
      order: { anyOf: [{ type: 'array', items: columnKey }, { type: 'null' }] },
    },
  };
};

// 変更(2.2.0 の別視点のレビュー R1-12): get_view は頭つきの名前で書くので、道具の名前を受け取ります。
/** set_view の列の固定と並びの決まり(道具の説明に入れる。`getView` は頭つきの get_view の名前)。 */
export const gridAgentColumnLayoutRules = (getView: string): readonly string[] => [
  '- pin: [{column, side}] pins columns to the left or right edge ("none" unpins). null keeps the pins.',
  `- order: column keys in the new order (start from columnLayout.order of ${getView} and move keys). Columns you leave out keep their places. null keeps the order.`,
  '- To change only pins or the order, use mode "refine" with no filters, sort null and search null.',
];

type LayoutRead = { ok: true; columns: GridColumnState[] } | { ok: false; errors: string[] };

/**
 * AI の書いた pin / order を列の状態へ当てます(誤りが 1 つでもあれば何も変えず理由を返す)。`allowed` は AI に見せている列、
 * `orderBlocked` は並べ替えられない理由(列のグループのある表)。order は書いた列の今の場所(を左から順に)へ、書いた順に入れます
 * (書かない列 = AI に見せない列も、今の場所のまま)。
 */
export const readAgentColumnLayout = (
  columns: readonly GridColumnState[],
  pin: unknown,
  order: unknown,
  allowed: ReadonlySet<string>,
  orderBlocked: string | null,
): LayoutRead => {
  const errors: string[] = [];
  const present = new Set(columns.map((entry) => entry.key));
  const known = (key: unknown): key is string => typeof key === 'string' && allowed.has(key) && present.has(key);
  let next = columns.map((entry) => ({ ...entry }));
  if (pin !== undefined && pin !== null) {
    if (!Array.isArray(pin)) {
      errors.push('pin must be a list of {column, side} or null.');
    } else {
      const sides = new Map<string, 'left' | 'right' | 'none'>();
      for (const raw of pin as unknown[]) {
        const item = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
        if (!known(item.column)) {
          errors.push(`pin: there is no column ${JSON.stringify(item.column)}.`);
        } else if (sides.has(item.column)) {
          // 追加(実アプリの点検 D1-06): 同じ列を 2 回書いたら断ります(黙って後のほうを使っていた)。
          errors.push(`pin: ${item.column} is listed twice.`);
        } else if (item.side !== 'left' && item.side !== 'right' && item.side !== 'none') {
          errors.push(`pin: side of ${item.column} must be "left", "right" or "none".`);
        } else {
          sides.set(item.column, item.side);
        }
      }
      next = next.map((entry) => {
        const side = sides.get(entry.key);
        if (side === undefined) {
          return entry;
        }
        const next: GridColumnState = { ...entry };
        if (side === 'none') {
          delete next.pinned;
        } else {
          next.pinned = side;
        }
        return next;
      });
    }
  }
  if (order !== undefined && order !== null) {
    if (!Array.isArray(order)) {
      errors.push('order must be a list of column keys or null.');
    } else if (orderBlocked !== null) {
      errors.push(orderBlocked);
    } else {
      const listed: string[] = [];
      for (const key of order as unknown[]) {
        if (!known(key)) {
          errors.push(`order: there is no column ${JSON.stringify(key)}.`);
        } else if (listed.includes(key)) {
          errors.push(`order: ${key} is listed twice.`);
        } else {
          listed.push(key);
        }
      }
      if (errors.length === 0) {
        const listedSet = new Set(listed);
        const byKey = new Map(next.map((entry) => [entry.key, entry]));
        let cursor = 0;
        next = next.map((entry) => {
          if (!listedSet.has(entry.key)) {
            return entry;
          }
          const placed = byKey.get(listed[cursor] as string) as GridColumnState;
          cursor += 1;
          return placed;
        });
      }
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, columns: next };
};

/** 列の並びと固定が同じか(表示と幅は見ない)。 */
export const isSameAgentColumnLayout = (
  a: readonly GridColumnState[] | undefined,
  b: readonly GridColumnState[] | undefined,
): boolean => {
  if (!a || !b) {
    return a === b;
  }
  return a.length === b.length && a.every((entry, index) => entry.key === b[index]?.key && entry.pinned === b[index]?.pinned);
};

/** get_view の columnLayout(AI に見せている列の並びと固定)。 */
export const describeAgentColumnLayout = (
  columns: readonly GridColumnState[] | undefined,
  allowed: ReadonlySet<string>,
) => {
  const shown = (columns ?? []).filter((entry) => allowed.has(entry.key));
  return {
    order: shown.map((entry) => entry.key),
    pinnedLeft: shown.filter((entry) => entry.pinned === 'left').map((entry) => entry.key),
    pinnedRight: shown.filter((entry) => entry.pinned === 'right').map((entry) => entry.key),
  };
};

/** 行のグループ(AI が読める形)。path は上のグループからの名前を「 › 」でつないだもの。 */
export type AgentGroupEntry = {
  groupKey: string;
  /** 1 つ上のグループの groupKey(いちばん上は null)。 */
  parentKey: string | null;
  column: string;
  label: string;
  path: string;
  rows: number;
  open: boolean;
};

/**
 * getGroupRows() の記述子(表示順)を AI が読める形にします。AI に見せない列でまとめたグループと、その中のグループは入れません
 * (名前が見せない列の値のため)。
 */
export const listAgentGroups = (rows: readonly GridGroupRow[], allowed: ReadonlySet<string>): AgentGroupEntry[] => {
  const labels: string[] = [];
  const keys: string[] = [];
  const hidden: boolean[] = [];
  const entries: AgentGroupEntry[] = [];
  for (const row of rows) {
    labels.length = row.level;
    keys.length = row.level;
    hidden.length = row.level;
    labels.push(row.label);
    keys.push(row.groupKey);
    const isHidden = !allowed.has(row.columnKey) || hidden[row.level - 1] === true;
    hidden.push(isHidden);
    if (!isHidden) {
      entries.push({
        groupKey: row.groupKey,
        parentKey: keys[row.level - 1] ?? null,
        column: row.columnKey,
        label: row.label,
        path: labels.join(' › '),
        rows: row.leafCount,
        open: row.collapsed !== true,
      });
    }
  }
  return entries;
};

/** AI の書いたキー(グループの path か名前)に当たるグループ。column(まとめた列)で絞れる。 */
export const matchAgentGroups = (
  entries: readonly AgentGroupEntry[],
  keys: readonly unknown[],
  column: string | null,
): { matched: AgentGroupEntry[]; notFound: unknown[] } => {
  const matched = new Map<string, AgentGroupEntry>();
  const notFound: unknown[] = [];
  for (const raw of keys) {
    const text = typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : null;
    const hits =
      text === null
        ? []
        : entries.filter((entry) => (column === null || entry.column === column) && (entry.path === text || entry.label === text));
    if (hits.length === 0) {
      notFound.push(raw);
    }
    for (const hit of hits) {
      matched.set(hit.groupKey, hit);
    }
  }
  return { matched: Array.from(matched.values()), notFound };
};

/** 開閉できる列のグループ(AI に見せる列が 1 つも無いグループは入れない)。 */
export type AgentColumnGroupEntry = { key: string; title: string; open: boolean };

export const listAgentColumnGroups = (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 描画ノードは素通し(GridAgentToolsOptions.columns と同じ)
  groups: readonly GridColumnGroup<any>[],
  allowed: ReadonlySet<string>,
  closed: ReadonlySet<string>,
): AgentColumnGroupEntry[] => {
  const entries: AgentColumnGroupEntry[] = [];
  const seen = new Set<string>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 上と同じ
  const visit = (group: GridColumnGroup<any>): boolean => {
    // 外のグループを先に並べます(中のグループを見てから、見せる列があれば元の位置へ入れる)。
    const at = entries.length;
    let shows = false;
    for (const child of group.children) {
      shows = (typeof child === 'string' ? allowed.has(child) : visit(child)) || shows;
    }
    if (shows && group.collapsible && !seen.has(group.key)) {
      seen.add(group.key);
      entries.splice(at, 0, { key: group.key, title: group.title, open: !closed.has(group.key) });
    }
    return shows;
  };
  groups.forEach(visit);
  return entries;
};