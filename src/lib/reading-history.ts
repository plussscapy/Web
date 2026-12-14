export const MAX_HISTORY_ITEMS = 10;

export function recentArticleIds(ids: string[]): string[] {
  return [...new Set(ids.filter((id) => typeof id === "string" && id))].slice(0, MAX_HISTORY_ITEMS);
}
