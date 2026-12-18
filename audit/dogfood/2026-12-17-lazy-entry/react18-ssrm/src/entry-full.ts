// 全部入りの入口(比べるため)。preloadGridFeatures は /lazy にしか無いので何もしない代わりを置く
export * from '@ishibashi0112/spreadsheet-grid'
export const preloadGridFeatures = async (_names?: readonly string[]): Promise<void> => {}
export const ENTRY: string = 'full'
