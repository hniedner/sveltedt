import { render, screen, within } from "@testing-library/svelte";
import { expect, it } from "vitest";
import NewPage from "./NewPage.svelte";
import type { Release } from "./release.ts";

const list: Release = {
  version: "9.9.9",
  features: [
    {
      name: "Sorting",
      sentence: "Sort by a column.",
      views: [
        { label: "Sort page", href: "/sort.html", shows: "Sort" },
        { label: "Plain sort page", href: "/sort-plain.html", shows: "x" },
      ],
    },
    {
      name: "The pager",
      sentence: "Page through rows.",
      views: [{ label: "Pager page", href: "/pager.html?long", shows: "x" }],
    },
  ],
};

// @spec("NEW-01")
it("NEW-01: shows each entry's name, sentence and every link, in the list's order", () => {
  render(NewPage, { list });
  expect(
    screen.getByRole("heading", { level: 1, name: "New in this release" }),
  ).toBeTruthy();
  expect(
    screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
  ).toEqual(["Sorting", "The pager"]);
  for (const text of ["Sort by a column.", "Page through rows."])
    expect(screen.getByText(text)).toBeTruthy();
  const main = screen.getByRole("main");
  expect(
    within(main)
      .getAllByRole("link")
      .map((a) => [a.textContent, a.getAttribute("href")]),
  ).toEqual([
    ["Sort page", "/sort.html"],
    ["Plain sort page", "/sort-plain.html"],
    ["Pager page", "/pager.html?long"],
  ]);
});
