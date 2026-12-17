// 追加(後から読む入口 2026-12-17): Mac かどうかの判定です。logic/contextMenuItems から分けました(複数の範囲の選択のキーや
//   印刷のキーなど本体も使うため。右クリックの項目の決まり(contextMenuItems)は、後から読む入口 /lazy では右クリックの標準の
//   項目を使う表のときだけ読み込まれます)。

// Mac か(キーの表示に使う。⌘ のキーで動く端末)。
export const isMacPlatform = (): boolean => {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? nav.platform ?? '';
  return /mac|iphone|ipad|ipod/i.test(platform);
};