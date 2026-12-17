// PAGE-32 lives in a file of its own, as FOOT-02: the listeners are wrapped before the first mount in this document
import { render } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { watchListeners } from "../../test/footprint.ts";
import Pagination from "./Pagination.svelte";
import type { PaginationProps } from "./types.ts";

// A pager with sizes, and the offset of the rerender step
const pager: PaginationProps = {
  offset: 0,
  limit: 10,
  total: 95,
  label: "Pages of orders",
  sizes: [10, 25],
  onpage: () => undefined,
  onsize: () => undefined,
};
const nextOffset = { offset: 50 };

// @spec("PAGE-32")
describe("PAGE-32", () => {
  it("holds no listener of its own on document or window while mounted or after unmount", async () => {
    try {
      const watch = watchListeners();
      const { rerender, unmount } = render(Pagination, pager);
      expect(
        watch.seen(),
        "could not check: the watch recorded no listener",
      ).toBeGreaterThan(0);
      expect(watch.added()).toEqual([]);
      await rerender(nextOffset);
      expect(watch.added()).toEqual([]);
      unmount();
      expect(watch.added()).toEqual([]);
      expect(watch.held()).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
