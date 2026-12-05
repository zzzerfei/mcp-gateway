// Pure page-range logic, kept out of the component so the boundary cases can
// be enumerated in the cheap node test layer (testing.md §①).

export type PageItem = number | "ellipsis";

/**
 * Builds the visible page buttons for a paginator.
 *
 * Small ranges show every page. Large ranges keep the first and last page plus
 * one neighbour on each side of the current page, with an ellipsis in each gap.
 * The current page is clamped into range so a stale value from a shrink cannot
 * produce an empty or out-of-range control.
 */
export function buildPageItems(page: number, pageCount: number): PageItem[] {
  if (pageCount <= 0) return [];

  const current = Math.min(Math.max(page, 1), pageCount);
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const visible = new Set<number>([1, pageCount]);
  for (let candidate = current - 1; candidate <= current + 1; candidate += 1) {
    if (candidate >= 1 && candidate <= pageCount) visible.add(candidate);
  }

  const sorted = [...visible].sort((left, right) => left - right);
  const items: PageItem[] = [];

  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) items.push("ellipsis");
    items.push(value);
  });

  return items;
}
