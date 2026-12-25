// 追加(同梱の Skill の載せ忘れの検出): skill-headings.mjs の型宣言です(React 版と Solid 版の skill.test.ts から import するため)。
export declare const EXCLUDED_CHILDREN_OF: Readonly<Record<string, string>>;
export declare const EXCLUDED_HEADINGS: Readonly<Record<string, string>>;
export declare function headingNames(title: string): string[];
export declare function parseHeadings(reference: string): { title: string; parent: string | null }[];
export declare function parseSkillTable(skill: string): string[];
export declare function checkSkillTable(skill: string, reference: string): { unknown: string[]; missing: string[]; stale: string[]; both: string[] };