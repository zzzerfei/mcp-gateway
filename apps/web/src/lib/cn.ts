// One class-name helper for every Basics component.
//
// `clsx` makes conditional classes readable; `tailwind-merge` makes the LAST
// conflicting utility win. Without the merge step, overriding a variant from a
// call site is unreliable: Tailwind resolves conflicts by stylesheet order, not
// by the order of classes in the attribute, so `className="bg-x"` on a
// component whose variant also sets `bg-y` may still paint `bg-y`.
//
// Both dependencies are tiny and were pre-approved for this batch.
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
