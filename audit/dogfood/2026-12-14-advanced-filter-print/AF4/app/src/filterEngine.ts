// サーバー側(と manualFiltering の表)で使う絞り込みの解釈。ドキュメントの型だけを見て書く。
import type {
  ColumnFilterValue,
  GridAdvancedFilterGroup,
  GridAdvancedFilterItem,
  GridSortState,
  ParsedDateFilter,
  ParsedNumberFilter,
  ParsedTextFilter,
  ServerSideQuery,
} from '@ishibashi0112/spreadsheet-grid'

type AnyRow = Record<string, unknown>

const isBlank = (v: unknown) => v === null || v === undefined || v === ''
const str = (v: unknown) => (isBlank(v) ? '' : String(v))

function matchText(value: unknown, cond: ParsedTextFilter): boolean {
  if (cond.mode === 'blank') return isBlank(value)
  if (cond.mode === 'notBlank') return !isBlank(value)
  const cell = str(value).toLowerCase()
  const v = cond.value.trim().toLowerCase()
  switch (cond.mode) {
    case 'contains':
      return cell.includes(v)
    case 'equals':
      return cell === v
    case 'startsWith':
      return cell.startsWith(v)
    case 'endsWith':
      return cell.endsWith(v)
  }
}

function matchNumber(value: unknown, cond: ParsedNumberFilter): boolean {
  if (cond.mode === 'blank') return isBlank(value)
  if (cond.mode === 'notBlank') return !isBlank(value)
  // 比較 / 範囲では空白は不一致
  if (isBlank(value)) return false
  const n = Number(value)
  if (Number.isNaN(n)) return false
  if (cond.mode === 'range') return n >= cond.min && n <= cond.max
  switch (cond.operator) {
    case '>':
      return n > cond.value
    case '>=':
      return n >= cond.value
    case '<':
      return n < cond.value
    case '<=':
      return n <= cond.value
    case '=':
      return n === cond.value
    case '!=':
      return n !== cond.value
  }
}

const todayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function matchDate(value: unknown, cond: ParsedDateFilter, now: Date): boolean {
  if (cond.mode === 'blank') return isBlank(value)
  if (cond.mode === 'notBlank') return !isBlank(value)
  if (isBlank(value)) return false
  const key = str(value).slice(0, 10)
  switch (cond.mode) {
    case 'range':
      return (!cond.from || key >= cond.from) && (!cond.to || key <= cond.to)
    case 'onOrAfter':
      return key >= cond.value
    case 'onOrBefore':
      return key <= cond.value
    case 'equals':
      return key === cond.value
    case 'notEquals':
      return key !== cond.value
    case 'preset': {
      const t = todayKey(now)
      if (cond.preset === 'today') return key === t
      if (cond.preset === 'thisMonth') return key.slice(0, 7) === t.slice(0, 7)
      if (cond.preset === 'last30days') {
        const from = new Date(now)
        from.setDate(from.getDate() - 29)
        return key >= todayKey(from) && key <= t
      }
      return true
    }
  }
}

function matchSet(value: unknown, set: { mode?: 'include' | 'exclude' | undefined; values: string[] } | null): boolean {
  if (set === null) return true
  const hit = set.values.includes(str(value))
  return set.mode === 'exclude' ? !hit : hit
}

function withSecond<C>(first: boolean, second: { join: 'and' | 'or'; condition: C } | undefined, test: (c: C) => boolean) {
  if (!second) return first
  return second.join === 'or' ? first || test(second.condition) : first && test(second.condition)
}

export function matchColumnFilter(value: unknown, filter: ColumnFilterValue, now = new Date()): boolean {
  switch (filter.kind) {
    case 'text':
    case 'date': {
      const first: ParsedTextFilter =
        filter.mode === 'blank' || filter.mode === 'notBlank'
          ? { mode: filter.mode }
          : { mode: filter.mode ?? 'contains', value: filter.value }
      return withSecond(matchText(value, first), filter.second, (c) => matchText(value, c))
    }
    case 'select':
      return str(value) === filter.value
    case 'set':
      return matchSet(value, filter)
    case 'number': {
      if (filter.parsed === null) return str(value).includes(filter.raw)
      return withSecond(matchNumber(value, filter.parsed), filter.second, (c) => matchNumber(value, c))
    }
    case 'numberSet': {
      const cond = filter.condition === null ? true : withSecond(matchNumber(value, filter.condition), filter.second, (c) => matchNumber(value, c))
      return cond && matchSet(value, filter.set)
    }
    case 'textSet': {
      const cond = filter.condition === null ? true : withSecond(matchText(value, filter.condition), filter.second, (c) => matchText(value, c))
      return cond && matchSet(value, filter.set)
    }
    case 'dateSet': {
      const cond = filter.condition === null ? true : withSecond(matchDate(value, filter.condition, now), filter.second, (c) => matchDate(value, c, now))
      const setKey = isBlank(value) ? '' : str(value).slice(0, 10)
      return cond && matchSet(setKey, filter.set)
    }
    case 'custom':
      return true
  }
}

export function isGroup(item: GridAdvancedFilterItem): item is GridAdvancedFilterGroup {
  return 'items' in item
}

export function matchAdvanced(row: AnyRow, group: GridAdvancedFilterGroup, now = new Date()): boolean {
  if (group.items.length === 0) return true
  const test = (item: GridAdvancedFilterItem): boolean => {
    if (isGroup(item)) return matchAdvanced(row, item, now)
    const hit = matchColumnFilter(row[item.columnKey], item.filter, now)
    return item.not ? !hit : hit
  }
  return group.join === 'or' ? group.items.some(test) : group.items.every(test)
}

const collator = new Intl.Collator('ja')

export function sortRows<R extends AnyRow>(rows: R[], sort: GridSortState): R[] {
  if (sort.length === 0) return rows
  return [...rows].sort((a, b) => {
    for (const { columnKey, direction } of sort) {
      const av = a[columnKey]
      const bv = b[columnKey]
      // 空は昇順・降順とも末尾
      if (isBlank(av) && isBlank(bv)) continue
      if (isBlank(av)) return 1
      if (isBlank(bv)) return -1
      const diff = typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv))
      if (diff !== 0) return direction === 'desc' ? -diff : diff
    }
    return 0
  })
}

export function applyQuery<R extends AnyRow>(rows: R[], query: ServerSideQuery, searchKeys: string[], now = new Date()): R[] {
  let result = rows
  const columnFilters = Object.entries(query.columnFilters ?? {})
  const globalText = query.globalText?.trim().toLowerCase()
  const adv = query.advancedFilter
  if (columnFilters.length > 0 || globalText || adv) {
    result = result.filter((row) => {
      for (const [key, filter] of columnFilters) if (!matchColumnFilter(row[key], filter, now)) return false
      if (adv && !matchAdvanced(row, adv, now)) return false
      if (globalText && !searchKeys.some((k) => str(row[k]).toLowerCase().includes(globalText))) return false
      return true
    })
  }
  return sortRows(result, query.sort ?? [])
}
