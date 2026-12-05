import { describe, expect, it } from "vitest";
import { buildPageItems } from "./pagination.ts";

describe("buildPageItems", () => {
  it("shows every page when the range is small", () => {
    expect(buildPageItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the first and last page plus the current neighbourhood", () => {
    expect(buildPageItems(5, 10)).toEqual([1, "ellipsis", 4, 5, 6, "ellipsis", 10]);
  });

  it("does not duplicate the first page when the window touches it", () => {
    expect(buildPageItems(2, 10)).toEqual([1, 2, 3, "ellipsis", 10]);
  });

  it("does not duplicate the last page when the window touches it", () => {
    expect(buildPageItems(9, 10)).toEqual([1, "ellipsis", 8, 9, 10]);
  });

  it("clamps a page value outside the range", () => {
    expect(buildPageItems(99, 10)).toEqual([1, "ellipsis", 9, 10]);
    expect(buildPageItems(0, 10)).toEqual([1, 2, "ellipsis", 10]);
  });

  it("handles an empty range", () => {
    expect(buildPageItems(1, 0)).toEqual([]);
  });
});
