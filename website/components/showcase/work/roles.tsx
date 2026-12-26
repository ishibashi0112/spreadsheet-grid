'use client';

import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './roles.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  '案件': 'Projects',
  '案件を見る': 'View projects',
  '一覧と詳細': 'List and details',
  '案件を編集する': 'Edit projects',
  '名前、期日、担当の変更': 'Name, due date, owner',
  '案件を削除する': 'Delete projects',
  '30 日以内なら元に戻せる': 'Can be restored for 30 days',
  'ファイル': 'Files',
  'ダウンロードする': 'Download',
  '原本のまま保存': 'Saves the original',
  '社外に共有する': 'Share externally',
  'リンクを知る人が開ける': 'Anyone with the link',
  '請求': 'Billing',
  '請求書を見る': 'View invoices',
  '金額と入金の状態': 'Amounts and payment status',
  '支払い方法を変える': 'Change payment method',
  'カードと口座': 'Cards and accounts',
  'メンバー': 'Members',
  '招待する': 'Invite',
  'メールで招待を送る': 'Sends an email',
  '役割を変える': 'Change roles',
  'オーナー以外': 'Except the owner',
  'オーナー': 'Owner',
  '管理者': 'Admin',
  '編集者': 'Editor',
  '閲覧者': 'Viewer',
  '社外の人': 'Guest',
  'できること': 'Permission',
  'いつも許可': 'Always allowed',
  '保存しました。': 'Saved.',
  '変更はありません。': 'No changes.',
  '元に戻す': 'Revert',
  '保存する': 'Save',
});

type Perm = { id: string; group?: true; name: string; note: string; owner: boolean; admin: boolean; editor: boolean; viewer: boolean; guest: boolean };
const g = (name: string): Perm => ({ id: `g-${name}`, group: true, name, note: '', owner: false, admin: false, editor: false, viewer: false, guest: false });
const p = (name: string, note: string, bits: string): Perm => ({ id: name, name, note, owner: true, admin: bits[0] === '1', editor: bits[1] === '1', viewer: bits[2] === '1', guest: bits[3] === '1' });
const SRC: Perm[] = [
  g('案件'), p('案件を見る', '一覧と詳細', '1111'), p('案件を編集する', '名前、期日、担当の変更', '1100'), p('案件を削除する', '30 日以内なら元に戻せる', '1000'),
  g('ファイル'), p('ダウンロードする', '原本のまま保存', '1110'), p('社外に共有する', 'リンクを知る人が開ける', '1000'),
  g('請求'), p('請求書を見る', '金額と入金の状態', '1000'), p('支払い方法を変える', 'カードと口座', '0000'),
  g('メンバー'), p('招待する', 'メールで招待を送る', '1100'), p('役割を変える', 'オーナー以外', '1000'),
];
const ROLES: [keyof Perm & string, string, number][] = [['owner', 'オーナー', 1], ['admin', '管理者', 4], ['editor', '編集者', 23], ['viewer', '閲覧者', 61], ['guest', '社外の人', 12]];

export default function Roles({ bare, lang }: SampleProps) {
  const t = translate(lang), en = lang === 'en';
  const [rows, setRows] = useState(() => SRC.map((r) => ({ ...r, name: t(r.name), note: t(r.note) })));
  const [dirty, setDirty] = useState(0);
  const [saved, setSaved] = useState(false);
  const grid = useRef<SpreadsheetGridHandle<Perm>>(null);
  const columns = useMemo<GridColumn<Perm>[]>(() => [
    { key: 'name', title: t('できること'), width: 270, flex: 1.6, minWidth: 106, readOnly: true, renderCell: bare ? undefined : ({ row }) => <span className="perm"><b>{row.name}</b><small>{row.note}</small></span> },
    ...ROLES.map(([key, name, people]): GridColumn<Perm> => ({
      key, title: t(name), width: 128, flex: 1, minWidth: 44, align: 'center', editor: { type: 'checkbox' }, readOnly: key === 'owner',
      ...(bare ? {} : {
        renderHeader: () => <span className="role"><b>{t(name)}</b><small>{en ? people : `${people} 人`}</small></span>,
        renderCell: ({ value, row, setValue }) => (key === 'owner' ? <span className="lock" role="img" aria-label={t('いつも許可')}><svg viewBox="0 0 16 16"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.800" /><rect x="3" y="7" width="10" height="7" rx="1.500" fill="currentColor" /></svg></span>
          : <button type="button" tabIndex={-1} className="chk" role="switch" aria-checked={!!value} aria-label={`${t(name)} ${row.name}`} onClick={() => setValue(!value)}>{value ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.500 3.400 3.500L13 4.500" /></svg> : null}</button>),
      }),
    })),
  ], [bare, en, t]);
  const gridEl = <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    ref={grid} className={bare ? undefined : 'roles'} rows={rows} columns={columns} onRowsChange={(r) => { setRows(r); setSaved(false); }} rowKeyGetter={(r) => r.id}
    labelRow={{ isLabelRow: (r) => !!r.group, getLabel: (r) => r.name, height: bare ? undefined : 32, sticky: false }}
    trackChanges onChangesChange={(c) => setDirty(c.cellCount)}
    height={bare ? 400 : 9 * 44 + 4 * 32 + 52} rowHeight={bare ? undefined : 44} headerHeight={bare ? undefined : 50} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} hoverHighlight={bare ? 'row' : 'cross'} />;
  if (bare) return gridEl;
  return <div className="roles-app">{gridEl}<div className="roles-foot"><p role="status">{dirty ? (en ? `${dirty} changed, not saved yet.` : `${dirty} か所を変えました。まだ保存していません。`) : saved ? t('保存しました。') : t('変更はありません。')}</p><button type="button" className="sub" disabled={!dirty} onClick={() => grid.current?.revertChanges()}>{t('元に戻す')}</button><button type="button" disabled={!dirty} onClick={() => { grid.current?.markChangesSaved(); setSaved(true); }}>{t('保存する')}</button></div></div>;
}