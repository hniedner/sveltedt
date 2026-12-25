import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, it } from "vitest";
import PerUserRows from "../../../test/PerUserRows.svelte";

// The guide's advice for a page that stays while its user changes ("Rows that arrive later")
it.each([
  [true, "", "shows nothing of the user before"],
  [false, "Alpha", "keeps the search of the user before"],
])(
  "another user on the same page, the table made anew: %s; its search is %j: it %s",
  async (perUser, text) => {
    const page = render(PerUserRows, {
      user: "ann",
      perUser,
      rows: [{ id: "r1", name: "Alpha" }],
    });
    const search = () => screen.getByRole<HTMLInputElement>("searchbox");
    await fireEvent.input(search(), { target: { value: "Alpha" } });
    await fireEvent.keyDown(search(), { key: "Enter" });
    expect(screen.getAllByRole("row")).toHaveLength(2);
    await page.rerender({ user: "bob", rows: [] });
    expect(search().value).toBe(text);
    expect(screen.queryByText("Alpha")).toBeNull();
  },
);
