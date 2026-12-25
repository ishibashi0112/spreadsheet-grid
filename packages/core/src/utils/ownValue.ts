// 追加(2.8.1 / 総点検 V2-05): 列のキーで引く表(列の幅・列フィルター・集計)の読み口です。表はふつうのオブジェクトなので、キーが
//   constructor / toString / valueOf / __proto__ のような列では、値が無くても Object.prototype のものが読め、幅が数でなくなって
//   表の列がすべて消えていました。表そのものの値だけを返します(利用側へ渡す表の形は変えません)。
export const ownValue = <V,>(record: Readonly<Record<string, V>>, key: string): V | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;