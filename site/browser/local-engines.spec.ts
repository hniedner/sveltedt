// LOCAL-16 and LOCAL-46 (spec/local.md) in each engine of playwright.config.ts: the source guards what an engine's own
// Date.parse and regular expressions do differently, and the unit tests run in Node (V8) only.
import { expect, test } from "@playwright/test";
import { EMPTY, READS_AS } from "../../test/date-texts.ts";
import { loadLocalQuery, type InPage } from "./local-query.ts";

// @spec("LOCAL-16")
test("LOCAL-16: each text of the tables reads in this engine as the time given, or as empty", async ({
  page,
}) => {
  await loadLocalQuery(page);
  const differing = await page.evaluate(
    ([readsAs, empty]) => {
      const create = (window as unknown as InPage).__createLocalQuery;
      const order = (values: unknown[]) =>
        create({
          rows: values.map((v, i) => ({ id: String.fromCharCode(97 + i), v })),
          columns: { v: { type: "date" } },
          locale: "en",
        })({ sort: [{ id: "v", direction: "asc" }], limit: 100 })
          .rows.map((r) => r.id)
          .join(" ");
      const wrong: string[] = [];
      // Between the dates a millisecond before and after its time: anything else, empty included, moves it
      for (const [text, iso] of readsAs) {
        const time = Date.parse(iso);
        const got = order([new Date(time - 1), text, new Date(time + 1)]);
        if (got !== "a b c") wrong.push(`${text} should read as ${iso}`);
      }
      // A date of the year -271821 is the earliest there is: only an empty value sorts before it
      for (const text of empty)
        if (order([new Date(-8.64e15), text]) !== "b a")
          wrong.push(`${text} should be empty`);
      return wrong;
    },
    [READS_AS, EMPTY] as const,
  );
  expect(differing).toEqual([]);
});

// Past every engine's limit: 32,767 characters in V8 and Firefox, 1,048,576 in WebKit (MEASURED 2026-12-06,
// Chromium 159, Firefox 159, WebKit 27.2), so a word of 40,000 as in LOCAL-46's example is no refusal in WebKit
const LENGTH = 1_100_000;

// @spec("LOCAL-46")
test("LOCAL-46: a word too long for this engine is refused in the search, a text filter and a selection", async ({
  page,
}) => {
  await loadLocalQuery(page);
  const outcomes = await page.evaluate((length) => {
    const create = (window as unknown as InPage).__createLocalQuery;
    const query = create({
      rows: ["x", "y", "一"].map((v, i) => ({
        id: String.fromCharCode(97 + i),
        v,
      })),
      columns: { v: {} },
      locale: "en",
    });
    const outcome: Record<string, string> = {};
    // A word of one-byte characters, and one of two-byte characters over a two-byte cell, which V8 compiles apart
    for (const [name, word] of [
      ["x", "x".repeat(length)],
      ["一", "一".repeat(length)],
    ])
      for (const [kind, q] of [
        ["search", { search: word, limit: 100 }],
        [
          "text filter",
          { filters: { v: { kind: "text", text: word } }, limit: 100 },
        ],
        [
          "selection",
          {
            filters: { v: { kind: "categorical", selected: [word] } },
            limit: 100,
          },
        ],
      ] as const) {
        let said: string;
        try {
          query(q);
          said = "answered";
        } catch (error) {
          const { message } = error as Error;
          said =
            message.includes("too long to match") &&
            message.length < 200 &&
            !/xxxx|一/.test(message)
              ? "refused"
              : `refused with ${message.slice(0, 200)}`;
        }
        const next = query({ search: "y", limit: 100 })
          .rows.map((r) => r.id)
          .join(" ");
        outcome[`${kind} of ${name}`] =
          `${said}, then the search 'y' gives ${next}`;
      }
    return outcome;
  }, LENGTH);
  const expected = "refused, then the search 'y' gives b";
  expect(outcomes).toEqual({
    "search of x": expected,
    "text filter of x": expected,
    "selection of x": expected,
    "search of 一": expected,
    "text filter of 一": expected,
    "selection of 一": expected,
  });
});
