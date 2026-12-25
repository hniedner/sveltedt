import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, it } from "vitest";
import SearchParent from "./SearchParent.svelte";

it("the search field loses no letter while the rows for the letters before are awaited", async () => {
  const waiting: (() => void)[] = [];
  let first = true;
  const rowsOf = (search: string) =>
    new Promise<{ id: string }[]>((resolve) => {
      const settle = () => resolve([{ id: search || "all" }]);
      if (first) settle();
      else waiting.push(settle);
      first = false;
    });
  render(SearchParent, { rowsOf });
  const field = await screen.findByRole<HTMLInputElement>("searchbox");
  const pause = () => new Promise((done) => setTimeout(done, 10));
  for (const letter of "Order") {
    await fireEvent.input(field, { target: { value: field.value + letter } });
    await pause();
    // The rows of the letter before come once the next is typed
    if (waiting.length > 1) waiting.shift()?.();
    await pause();
  }
  for (const settle of waiting) settle();
  await expect.poll(() => screen.queryByText("Order")).not.toBeNull();
  expect(field.value).toBe("Order");
});
