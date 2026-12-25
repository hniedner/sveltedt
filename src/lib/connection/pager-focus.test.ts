import { tick } from "svelte";
import { expect, it } from "vitest";
import { D, mount, Q0 } from "../../../test/connection-harness.ts";

// Back pressed again before the first page has come (#616): each query draws other numbers, and the number with focus goes
it("focus stays in the pager while the page numbers change again before an answer", async () => {
  const answer = { data: D, recordsTotal: 200, recordsFiltered: 200 };
  const { connection } = mount({
    query: { ...Q0, offset: 180 },
    answer,
    send: () => new Promise(() => {}),
  });
  const nav = document.querySelector("nav");
  const button = nav?.querySelector<HTMLElement>("[aria-label='Page 19']");
  button?.focus();
  expect(document.activeElement).toBe(button);
  const seen: boolean[] = [];
  for (const page of [2, 18, 10, 2]) {
    connection.query = { ...connection.query, offset: (page - 1) * 10 };
    await tick();
    await new Promise((done) => setTimeout(done, 20));
    seen.push(nav?.contains(document.activeElement) ?? false);
  }
  expect(seen).toEqual([true, true, true, true]);
});
