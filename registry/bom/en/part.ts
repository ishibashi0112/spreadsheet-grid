/** Your own fields that come with each item. Change them to match your data. */
export type Part = {
  name: string;
  /** Who supplies the part (empty = in-house). This is a field of the BOM line. */
  supply?: string;
};