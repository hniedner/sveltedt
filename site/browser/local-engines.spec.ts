// LOCAL-16 and LOCAL-46 in each engine of playwright.config.ts: the source guards what an engine's own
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

// Firefox's collator goes back over the start two texts share to a letter without a mark, so its time grew with the
// square of a text of marked letters (64,000 characters: about 5 s). The unit tests run in V8, which does not
test("two long texts of marked letters are sorted in a time that grows with their length", async ({
  page,
}) => {
  await loadLocalQuery(page);
  const [small, large] = await page.evaluate(() => {
    const create = (window as unknown as InPage).__createLocalQuery;
    const sort = (length: number): number => {
      const start = "\u0628\u064e\u0651".repeat(length / 3);
      const query = create({
        rows: [
          { id: "b", v: `${start}b` },
          { id: "a", v: `${start}a` },
        ],
        columns: { v: {} },
        locale: "en",
      });
      const from = performance.now();
      const { rows } = query({
        sort: [{ id: "v", direction: "asc" }],
        limit: 2,
      });
      const took = performance.now() - from;
      if (rows[0].id !== "a") throw new Error("not sorted");
      return took;
    };
    const fastest = (length: number) =>
      Math.min(...Array.from({ length: 3 }, () => sort(length)));
    return [fastest(7_500), fastest(30_000)];
  });
  expect(large, `7,500: ${small} ms, 30,000: ${large} ms`).toBeLessThanOrEqual(
    small * 8 + 50,
  );
});

// The engines' case-insensitive expressions and capitals are their own: a selected value keeps what the expression of
// 1.4.1 kept, for each UTF-16 unit that has another case
test("a selected value is compared as a case-insensitive expression compares it, each UTF-16 unit with another case, but for ẞ and ϴ, which are found by their small letters", async ({
  page,
  browserName,
}) => {
  await loadLocalQuery(page);
  const outcome = await page.evaluate(() => {
    const create = (window as unknown as InPage).__createLocalQuery;
    const units = Array.from({ length: 65536 }, (_, unit) =>
      String.fromCharCode(unit),
    ).filter(
      (unit) =>
        (unit.toUpperCase() !== unit || unit.toLowerCase() !== unit) &&
        // Marks are removed before the comparison, and a dotless i is an i
        unit.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === unit &&
        unit !== "\u0131",
    );
    const query = create({
      rows: units.map((v) => ({ id: v, v })),
      columns: { v: {} },
      locale: "en",
    });
    const text = units.join("");
    const wrong: string[] = [];
    for (const unit of units) {
      const kept = query({
        filters: { v: { kind: "categorical", selected: [unit] } },
        limit: units.length,
      }).rows.map((r) => r.id);
      const same = text.match(new RegExp(unit, "gi")) ?? [];
      if (kept.join("") !== same.join(""))
        wrong.push(`${unit}: ${kept.join("")}`);
    }
    return { units: units.length, wrong };
  });
  expect(outcome.units).toBeGreaterThan(1000);
  const both = [
    ...["ß: ßẞ", "Θ: Θθϑϴ", "θ: Θθϑϴ", "ϑ: Θθϑϴ", "ϴ: Θθϑϴ", "ẞ: ßẞ"],
  ];
  // WebKit's expressions also miss the capitals of some letters new to Unicode (eight in 27.2), found here all the same
  const others = outcome.wrong.filter((each) => !both.includes(each));
  expect(outcome.wrong).toEqual(expect.arrayContaining(both));
  if (browserName === "webkit")
    for (const each of others) {
      const [unit = "", kept = ""] = each.split(": ");
      const small = unit.toLowerCase();
      expect(kept.toLowerCase(), each).toBe(small.repeat(kept.length));
    }
  else expect(others).toEqual([]);
});
