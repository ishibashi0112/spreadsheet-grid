/** 品目に付いてくる、アプリの項目です。自分のデータの列に書き換えてください。 */
export type Part = {
  name: string;
  /** 支給の区分(空なら社内で用意)。明細の行の項目です。 */
  supply?: string;
};