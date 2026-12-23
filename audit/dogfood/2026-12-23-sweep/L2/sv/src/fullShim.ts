// 比較用: `/lazy` と同じ名前を全部入りの入口から出す(ENTRY=full のときだけ vite.config.ts の alias で使う)。
export * from '@ishibashi0112/spreadsheet-grid-solid'
export const preloadGridFeatures = async (_names?: readonly string[]): Promise<void> => {}