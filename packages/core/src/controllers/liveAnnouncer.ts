// 追加(2.12.0 / アクセシビリティ): 操作の結果を読み上げの利用者に伝える文です(「単価 を 3 列目へ動かしました」など。画面には
//   出しません)。React 版・Solid 版で共有するので、枠組みの描画を通さずに器(.ssg-shell)の末尾へ要素を 1 つ足します
//   (controllers/gridNotice と同じ作り。枠組みは自分の作っていない子を消さない)。
//   - 要素は空で足してから次のフレームで文を入れます(足すのと同時に文が入った読み上げの領域を読まない支援技術があるため)。
//   - 同じ文が続いたときも読むように、前と同じなら後ろに空白を足して中身を変えます。
//   - 要素は残します(使わない表には足さない)。
const ANNOUNCER_ATTRIBUTE = 'data-ssg-announcer';

const findAnnouncer = (root: HTMLElement): HTMLElement | null => {
  for (const child of Array.from(root.children)) {
    if (child instanceof HTMLElement && child.hasAttribute(ANNOUNCER_ATTRIBUTE)) {
      return child;
    }
  }
  return null;
};

export const announce = (root: HTMLElement | null, text: string): void => {
  if (root === null) {
    return;
  }
  let region = findAnnouncer(root);
  if (region === null) {
    region = root.ownerDocument.createElement('div');
    region.className = 'ssg-visually-hidden';
    region.setAttribute(ANNOUNCER_ATTRIBUTE, '');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    root.appendChild(region);
  }
  const target = region;
  requestAnimationFrame(() => {
    target.textContent = target.textContent === text ? `${text}\u00a0` : text;
  });
};