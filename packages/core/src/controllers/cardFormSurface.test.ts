// @vitest-environment jsdom
// 追加(2.10.0 / カード表示 view="cards"): 編集画面のキーとフォーカス(controllers/cardFormSurface)のテストです。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCardFormSurface, type CardFormSurfaceArgs } from './cardFormSurface';

const SCREEN = `
  <div data-ssg-card-screen>
    <button id="back">戻る</button>
    <h2 data-ssg-card-title tabindex="-1">題名</h2>
    <div data-ssg-card-body>
      <input id="name" data-ssg-card-field="name" />
      <button id="kind" data-ssg-card-field="kind">区分</button>
      <textarea id="memo" data-ssg-card-field="memo"></textarea>
      <input id="qty" data-ssg-card-field="qty" />
    </div>
    <button id="main" data-ssg-card-main>次へ</button>
  </div>`;
const PICKER = `
  <div id="panel" data-ssg-card-panel="modal" tabindex="-1">
    <input id="search" />
    <div id="list"><button data-ssg-card-option id="o1">1</button><button data-ssg-card-option id="o2">2</button></div>
  </div>`;

const setup = (extra: Partial<CardFormSurfaceArgs> = {}) => {
  const element = document.createElement('div');
  element.innerHTML = SCREEN;
  document.body.append(element);
  let args: CardFormSurfaceArgs = {
    mode: 'screen',
    panel: null,
    canLeave: true,
    onLeft: vi.fn(),
    onBlocked: vi.fn(),
    onBack: vi.fn(),
    onSubmit: vi.fn(),
    ...extra,
  };
  const surface = createCardFormSurface();
  surface.attach(element);
  surface.update(args);
  element.addEventListener('keydown', surface.handleKeyDown);
  const byId = (id: string) => document.getElementById(id)!;
  return {
    element,
    surface,
    byId,
    get args() {
      return args;
    },
    update: (next: Partial<CardFormSurfaceArgs> = {}) => {
      args = { ...args, ...next };
      surface.update(args);
    },
    openPicker: (html = PICKER) => {
      element.insertAdjacentHTML('beforeend', html);
      args = { ...args, panel: 'picker' };
      surface.update(args);
    },
    press: (key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      (document.activeElement ?? element).dispatchEvent(event);
      return event;
    },
  };
};

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const title = () => document.querySelector('[data-ssg-card-title]');
const screen = () => document.querySelector('[data-ssg-card-screen]')!;

describe('フォーカス', () => {
  it('開いたら題名へ。Enter で次の欄へ(複数行の欄では改行)、最後の欄からは下のボタンへ', () => {
    const t = setup();
    expect(document.activeElement).toBe(title());
    t.byId('name').focus();
    t.press('Enter');
    expect(document.activeElement).toBe(t.byId('kind'));
    // ボタンの欄の Enter は押す(ブラウザに任せる)。
    expect(t.press('Enter').defaultPrevented).toBe(false);
    t.byId('memo').focus();
    expect(t.press('Enter').defaultPrevented).toBe(false);
    t.byId('qty').focus();
    t.press('Enter');
    expect(document.activeElement).toBe(t.byId('main'));
  });

  it('IME の変換を決める Enter では動かない', () => {
    const t = setup();
    t.byId('name').focus();
    t.press('Enter', { isComposing: true });
    expect(document.activeElement).toBe(t.byId('name'));
  });

  it('Tab は画面の中で回る', () => {
    const t = setup();
    t.byId('main').focus();
    t.press('Tab');
    expect(document.activeElement).toBe(t.byId('back'));
    t.press('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(t.byId('main'));
  });

  it('欄を指して移る・先頭から見せる(どちらも描いた後に)', () => {
    const t = setup();
    t.surface.focusField('qty');
    expect(document.activeElement).toBe(title());
    t.update();
    expect(document.activeElement).toBe(t.byId('qty'));
    t.byId('back').parentElement!.querySelector('[data-ssg-card-body]')!.scrollTop = 50;
    t.surface.showTop();
    t.update();
    expect(document.activeElement).toBe(title());
    expect(document.querySelector('[data-ssg-card-body]')!.scrollTop).toBe(0);
    // 無い欄なら題名へ。
    t.byId('name').focus();
    t.surface.focusField('nothing');
    t.update();
    expect(document.activeElement).toBe(title());
  });

  it('フォーカスのあった欄が描き直しで消えたら題名へ', () => {
    const t = setup();
    t.byId('qty').focus();
    t.byId('qty').remove();
    t.update();
    expect(document.activeElement).toBe(title());
  });

  it('欄を離れる処理の中で描き直しても、次の欄へのフォーカスを奪わない(触れた印で描き直す)。何も無い所へ外れたら題名へ', async () => {
    const h = setup();
    const redraw = () => h.update();
    // React は focusout、Solid は欄の blur の中で描き直します。
    document.body.addEventListener('focusout', redraw);
    h.byId('name').addEventListener('blur', redraw);
    try {
      h.byId('name').focus();
      h.byId('kind').focus();
      expect(document.activeElement).toBe(h.byId('kind'));
      h.byId('qty').focus();
      expect(document.activeElement).toBe(h.byId('qty'));
      h.byId('qty').blur();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      expect(document.activeElement).toBe(h.element.querySelector('[data-ssg-card-title]'));
    } finally {
      document.body.removeEventListener('focusout', redraw);
    }
  });
});

describe('小さな画面', () => {
  it('候補を選ぶ画面: 下を inert にして検索の欄へ。閉じたら元の欄へ', () => {
    const t = setup();
    t.byId('kind').focus();
    t.openPicker();
    expect(screen().hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(t.byId('search'));
    t.byId('panel').remove();
    t.update({ panel: null });
    expect(screen().hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(t.byId('kind'));
  });

  it('押してもフォーカスが移らないブラウザ(Safari のボタン)でも、選ぶ画面を閉じたら押した欄へ戻る', () => {
    const { byId, openPicker, update } = setup();
    byId('name').focus();
    // Safari: ボタンの click は届くが、フォーカスは移らない。
    byId('kind').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    openPicker();
    document.getElementById('panel')!.remove();
    update({ panel: null });
    expect(document.activeElement).toBe(byId('kind'));
  });

  it('スマホでは検索の欄へフォーカスしない(キーボードが候補を隠す)', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
    window.matchMedia = globalThis.matchMedia;
    const t = setup();
    t.openPicker();
    expect(document.activeElement).toBe(t.byId('panel'));
  });

  it('↑ / ↓ で候補を移り、Enter / Space で選ぶ', () => {
    const t = setup();
    t.openPicker();
    const picked: string[] = [];
    for (const id of ['o1', 'o2']) t.byId(id).addEventListener('click', () => picked.push(id));
    t.press('ArrowDown');
    t.press('ArrowDown');
    expect(document.activeElement).toBe(t.byId('o2'));
    t.press('ArrowDown');
    expect(document.activeElement).toBe(t.byId('o2'));
    t.press('Enter');
    t.press('ArrowUp');
    t.press(' ');
    expect(picked).toEqual(['o2', 'o1']);
  });

  it('検索の欄の Enter は、打っていれば先頭の候補を選ぶ。空・取りに行っている間・変換中は選ばない', () => {
    const t = setup();
    t.openPicker();
    const click = vi.fn();
    t.byId('o1').addEventListener('click', click);
    t.press('Enter');
    (t.byId('search') as HTMLInputElement).value = 'あ';
    t.press('Enter', { isComposing: true });
    t.byId('list').setAttribute('aria-busy', 'true');
    t.press('Enter');
    expect(click).not.toHaveBeenCalled();
    t.byId('list').removeAttribute('aria-busy');
    t.press('Enter');
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('自分の部品を閉じた Enter の続きの click は、フォーカスの戻った欄を押さない。離した後の Enter では押せる', () => {
    const h = setup();
    const opened = vi.fn();
    h.element.addEventListener('click', opened);
    h.element.insertAdjacentHTML('beforeend', '<span id="own" data-ssg-card-panel=""><input id="editor" /><button id="ok">OK</button></span>');
    h.update({ panel: 'custom' });
    h.byId('editor').focus();
    h.press('Enter');
    h.byId('ok').remove();
    h.update({ panel: null });
    h.byId('kind').click();
    expect(opened).not.toHaveBeenCalled();
    h.byId('kind').dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    h.byId('kind').click();
    expect(opened).toHaveBeenCalledTimes(1);
  });
  it('自分の部品の中のボタンは Enter で押せる', () => {
    const h = setup();
    const opened = vi.fn();
    h.element.addEventListener('click', opened);
    h.element.insertAdjacentHTML('beforeend', '<span data-ssg-card-panel=""><button id="ok">OK</button></span>');
    h.update({ panel: 'custom' });
    h.byId('ok').focus();
    h.press('Enter');
    h.byId('ok').click();
    expect(opened).toHaveBeenCalledTimes(1);
  });
  it('Tab は小さな画面の中で回る', () => {
    const t = setup();
    t.openPicker();
    t.byId('o2').focus();
    t.press('Tab');
    expect(document.activeElement).toBe(t.byId('search'));
  });
});

describe('戻る・保存', () => {
  it('Escape で戻る。中の部品が先に使った Escape では戻らない', () => {
    const t = setup();
    t.byId('name').focus();
    t.press('Escape');
    expect(t.args.onBack).toHaveBeenCalledTimes(1);
    t.byId('qty').addEventListener('keydown', (event) => event.preventDefault());
    t.byId('qty').focus();
    t.press('Escape');
    expect(t.args.onBack).toHaveBeenCalledTimes(1);
  });

  it('Ctrl+Enter / ⌘+Enter で保存(複数行の欄からも)。小さな画面が開いている間はしない', () => {
    const t = setup();
    t.byId('memo').focus();
    t.press('Enter', { ctrlKey: true });
    t.press('Enter', { metaKey: true });
    expect(t.args.onSubmit).toHaveBeenCalledTimes(2);
    t.openPicker();
    t.press('Enter', { ctrlKey: true });
    expect(t.args.onSubmit).toHaveBeenCalledTimes(2);
  });

  it('右側に開いたときの暗い所を押したら戻る。画面の中の余白では戻らない', () => {
    const t = setup();
    vi.spyOn(t.element, 'getBoundingClientRect').mockReturnValue({ left: 500, right: 900 } as DOMRect);
    t.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 600 }));
    t.byId('name').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 100 }));
    expect(t.args.onBack).not.toHaveBeenCalled();
    t.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 100 }));
    expect(t.args.onBack).toHaveBeenCalledTimes(1);
  });

  it('Android の「戻る」(CloseWatcher)。画面が残ったらもう一度受けられ、外したら片付ける', () => {
    const watchers: { onclose: (() => void) | null; destroy: () => void }[] = [];
    vi.stubGlobal(
      'CloseWatcher',
      class {
        onclose: (() => void) | null = null;
        destroy = vi.fn();
        constructor() {
          watchers.push(this);
        }
      },
    );
    const t = setup();
    watchers[0].onclose?.();
    expect(t.args.onBack).toHaveBeenCalledTimes(1);
    expect(watchers).toHaveLength(2);
    t.surface.dispose();
    expect(watchers[1].destroy).toHaveBeenCalledTimes(1);
  });

  it('外して付け直しても動く(StrictMode)', () => {
    const t = setup();
    t.surface.dispose();
    t.surface.attach(t.element);
    t.update();
    t.byId('kind').focus();
    t.openPicker();
    expect(document.activeElement).toBe(t.byId('search'));
  });
});

describe('ソフトキーボード', () => {
  it('画面いっぱいの形は見えている高さに合わせ、指で拡大している間は合わせない。枠の中の形では何もしない', () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    try {
      const t = setup();
      expect(t.element.style.height).toBe('800px');
      Object.assign(viewport, { height: 420, offsetTop: 30 });
      viewport.dispatchEvent(new Event('resize'));
      expect(t.element.style).toMatchObject({ height: '420px', top: '30px' });
      Object.assign(viewport, { height: 200, scale: 2 });
      viewport.dispatchEvent(new Event('resize'));
      expect(t.element.style.height).toBe('420px');
      t.update({ mode: 'grid' });
      expect(t.element.style.height).toBe('');
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('高さが縮んだら、打っている欄が見える所まで送る。見えていれば動かさない。題名のときも動かさない', () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    try {
      const t = setup();
      const body = t.element.querySelector<HTMLElement>('[data-ssg-card-body]')!;
      const place = (target: Element, top: number, bottom: number) => {
        target.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
      };
      place(body, 50, 300);
      place(t.byId('qty'), 400, 444);
      const resize = () => viewport.dispatchEvent(new Event('resize'));
      resize();
      expect(body.scrollTop).toBe(0);
      t.byId('qty').focus();
      resize();
      expect(body.scrollTop).toBe(156);
      // 見える高さより背の高い欄は、上の端まで。
      place(t.byId('qty'), 60, 900);
      resize();
      expect(body.scrollTop).toBe(166);
      place(t.byId('qty'), 60, 104);
      resize();
      expect(body.scrollTop).toBe(166);
      place(t.byId('qty'), 20, 64);
      resize();
      expect(body.scrollTop).toBe(124);
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });
});

describe('押して入った欄のカーソル', () => {
  const press = (target: HTMLElement, caret: number) => {
    target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    target.focus();
    (target as HTMLInputElement).setSelectionRange(caret, caret);
    target.click();
    return (target as HTMLInputElement).selectionStart;
  };
  it('先頭に置かれたら末尾へ。途中に置いたときと、もう入っている欄を押したときはそのまま', () => {
    const t = setup();
    const qty = t.byId('qty') as HTMLInputElement;
    qty.value = '120';
    expect(press(qty, 0)).toBe(3);
    expect(press(qty, 0)).toBe(0);
    t.byId('name').focus();
    expect(press(qty, 1)).toBe(1);
    const memo = t.byId('memo') as HTMLTextAreaElement;
    memo.value = 'メモ';
    expect(press(memo, 0)).toBe(0);
  });
});