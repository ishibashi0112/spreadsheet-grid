// 追加(2.10.0 / タッチ操作 touch): 長押しのバーと下からのシートを画面へ置くコントローラのテストです。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TouchRect } from '../logic/touchMenu';
import { createTouchPanelController, TOUCH_SHEET_GRIP_ATTRIBUTE, type TouchPanelArgs } from './touchMenuPanels';

const makePanel = (width: number, height: number) => {
  const panel = document.createElement('div');
  panel.tabIndex = -1;
  Object.defineProperties(panel, { offsetWidth: { value: width }, offsetHeight: { value: height } });
  document.body.appendChild(panel);
  return panel;
};

let anchor: TouchRect | null;
let onClose: ReturnType<typeof vi.fn<() => void>>;
let shell: HTMLElement;
const makeArgs = (panel: HTMLElement | null, kind: TouchPanelArgs['kind']): TouchPanelArgs => ({
  panel,
  kind,
  getAnchor: () => anchor,
  getShell: () => shell,
  onClose,
});

beforeEach(() => {
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 700);
  anchor = { left: 100, top: 300, right: 200, bottom: 340 };
  onClose = vi.fn<() => void>();
  shell = document.createElement('div');
  Object.defineProperties(shell, { offsetWidth: { value: 390 }, offsetHeight: { value: 500 } });
  shell.getBoundingClientRect = () => {
    // 上へずらした量も、見た目の位置に入る。
    const y = Number.parseFloat(shell.style.translate.split(' ')[1] ?? '0');
    return new DOMRect(0, 60 + y, 390, 500);
  };
  document.body.appendChild(shell);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('バー', () => {
  it('選んだセルのすぐ上に置き、行が動いたら付いていく', () => {
    const controller = createTouchPanelController();
    const panel = makePanel(200, 46);
    controller.update(makeArgs(panel, 'bar'));
    expect(panel.style).toMatchObject({ left: '50px', top: '240px', maxWidth: '374px', transformOrigin: '100px 100%' });
    anchor = { left: 100, top: 400, right: 200, bottom: 440 };
    controller.update(makeArgs(panel, 'bar'));
    expect(panel.style.top).toBe('340px');
    anchor = { left: 100, top: 200, right: 200, bottom: 240 };
    window.dispatchEvent(new Event('scroll'));
    expect(panel.style.top).toBe('140px');
    expect(onClose).not.toHaveBeenCalled();
    controller.dispose();
    anchor = { left: 100, top: 500, right: 200, bottom: 540 };
    window.dispatchEvent(new Event('resize'));
    expect(panel.style.top).toBe('140px');
  });

  it('指すセルが見えなくなったら閉じる。開いた瞬間に端で切れていただけでは閉じない', () => {
    const controller = createTouchPanelController();
    const panel = makePanel(200, 46);
    anchor = { left: 100, top: 300, right: 200, bottom: 300 };
    controller.update(makeArgs(panel, 'bar'));
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.top).toBe('240px');
    window.dispatchEvent(new Event('scroll'));
    expect(onClose).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('指す行が無くなったら閉じる', () => {
    const controller = createTouchPanelController();
    const panel = makePanel(200, 46);
    controller.update(makeArgs(panel, 'bar'));
    anchor = null;
    controller.update(makeArgs(panel, 'bar'));
    expect(onClose).toHaveBeenCalledTimes(1);
    controller.dispose();
  });
});

describe('シート', () => {
  const openSheet = () => {
    const panel = makePanel(390, 300);
    const grip = document.createElement('div');
    grip.setAttribute(TOUCH_SHEET_GRIP_ATTRIBUTE, '');
    const close = document.createElement('button');
    const list = document.createElement('div');
    grip.append(close);
    panel.append(grip, list);
    const controller = createTouchPanelController();
    controller.update(makeArgs(panel, 'sheet'));
    return { panel, grip, close, list, controller };
  };
  const fire = (target: EventTarget, type: string, clientY: number, pointerId = 1) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, button: 0, pointerId, clientY }));

  it('画面の下に置いてフォーカスを移し、隠れるセルの分だけ表を上へずらす。閉じると元へ戻す', () => {
    anchor = { left: 100, top: 500, right: 200, bottom: 540 };
    const { panel, controller } = openSheet();
    expect(panel.style).toMatchObject({ left: '0px', width: '390px', maxHeight: '308px', top: '400px' });
    expect(document.activeElement).toBe(panel);
    // 540 → シートの上端 400 の 20px 上 = 160px 上へ。
    expect(shell.style.translate).toBe('0px -160px');
    expect(shell.style.clipPath).toBe('inset(160px 0px 0px)');
    expect(shell.classList.contains('ssg-shell--touch-shifted')).toBe(true);
    // 置き直しでは、もうずらしている量を二重に数えない(anchor は今の見た目の位置で届く)。
    anchor = { left: 100, top: 340, right: 200, bottom: 380 };
    controller.update(makeArgs(panel, 'sheet'));
    expect(shell.style.translate).toBe('0px -160px');
    controller.dispose();
    expect(shell.style.translate).toBe('');
    expect(shell.style.clipPath).toBe('');
    expect(shell.className).toBe('');
  });

  it('横向きのスマホでは横の端に置き、表はずらさない。向きを変えたら置き直す', () => {
    const controller = createTouchPanelController();
    const panel = makePanel(360, 300);
    anchor = { left: 100, top: 300, right: 200, bottom: 340 };
    vi.stubGlobal('innerWidth', 844);
    vi.stubGlobal('innerHeight', 390);
    controller.update(makeArgs(panel, 'sheet'));
    expect(panel.style).toMatchObject({ left: '476px', width: '360px', maxHeight: '382px', top: '90px' });
    expect(shell.style.translate).toBe('');
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 500);
    window.dispatchEvent(new Event('resize'));
    expect(panel.style).toMatchObject({ left: '0px', width: '390px', top: '200px' });
    expect(shell.style.translate).not.toBe('');
    vi.stubGlobal('innerWidth', 844);
    vi.stubGlobal('innerHeight', 390);
    window.dispatchEvent(new Event('resize'));
    expect(shell.style.translate).toBe('');
    controller.dispose();
  });

  it('隠れないセルでは表をずらさない。バーからシートへ替えると付け直す', () => {
    const controller = createTouchPanelController();
    const bar = makePanel(200, 46);
    controller.update(makeArgs(bar, 'bar'));
    const sheet = makePanel(390, 300);
    controller.update(makeArgs(sheet, 'sheet'));
    expect(shell.style.translate).toBe('');
    const left = bar.style.left;
    anchor = { left: 0, top: 300, right: 40, bottom: 340 };
    window.dispatchEvent(new Event('resize'));
    expect(bar.style.left).toBe(left);
    controller.update(makeArgs(null, 'sheet'));
    controller.dispose();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('見出しを 70px より下へ引いて離すと閉じる。途中でやめる・閉じるボタン・中身からは引けない', () => {
    const { panel, grip, close, list, controller } = openSheet();
    fire(grip, 'pointerdown', 410);
    fire(window, 'pointermove', 450);
    expect(panel.style.transform).toBe('translateY(40px)');
    expect(panel.classList.contains('ssg-touch-sheet--pulling')).toBe(true);
    // 別の指は見ない。
    fire(window, 'pointermove', 600, 2);
    fire(window, 'pointerup', 600, 2);
    expect(panel.style.transform).toBe('translateY(40px)');
    fire(window, 'pointerup', 450);
    expect(panel.style.transform).toBe('');
    expect(panel.classList.contains('ssg-touch-sheet--pulling')).toBe(false);

    fire(close, 'pointerdown', 410);
    fire(window, 'pointermove', 600);
    fire(list, 'pointerdown', 410);
    fire(window, 'pointermove', 600);
    expect(panel.style.transform).toBe('');
    fire(grip, 'pointerdown', 410);
    fire(window, 'pointermove', 600);
    fire(window, 'pointercancel', 600);
    expect(onClose).not.toHaveBeenCalled();

    fire(grip, 'pointerdown', 410);
    fire(window, 'pointermove', 490);
    fire(window, 'pointerup', 490);
    expect(onClose).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('指す行が無くなったら閉じる', () => {
    const { panel, controller } = openSheet();
    anchor = null;
    controller.update(makeArgs(panel, 'sheet'));
    expect(onClose).toHaveBeenCalledTimes(1);
    controller.dispose();
  });
});