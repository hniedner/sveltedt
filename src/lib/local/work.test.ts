import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { escapeRegex } from "../client-text.ts";
import { createLocalQuery, isQueryRefusal } from "./query.ts";
import { fold, parseSearch, pattern } from "./search.ts";

// What a small query can cost: the selected values of a filter and the words of a search or a text filter are the
// client's on a server, and each was compared with every text of the rows

const ask = (texts: readonly string[]) => {
  const query = createLocalQuery({
    rows: texts.map((v, id) => ({ id, v })),
    columns: { v: {} },
    locale: "en",
  });
  return (asked: { search?: string; selected?: string[]; text?: string }) =>
    query({
      search: asked.search ?? "",
      filters:
        asked.selected !== undefined
          ? { v: { kind: "categorical", selected: asked.selected } }
          : asked.text !== undefined
            ? { v: { kind: "text", text: asked.text } }
            : {},
      limit: texts.length + 1,
    }).rows.map(({ id }) => id);
};

// The comparison of a selected value with a text as it was up to 1.4.1, one expression per value
const before = (texts: readonly string[], selected: readonly string[]) => {
  const values = selected.map((value) =>
    pattern(`^${escapeRegex(fold(value))}$`),
  );
  return texts.flatMap((text, id) =>
    values.some((value) => value.test(fold(text))) ? [id] : [],
  );
};
// The same numbers in each run
function* random(): Generator<number> {
  let state = 20261225;
  for (;;) {
    state = (state * 48271) % 2147483647;
    yield state;
  }
}

describe("the selected values of a filter", () => {
  it("keep the rows they kept in 1.4.1: accents, case, signs of an expression, line breaks, empty and odd values", () => {
    const parts = [
      ..."aAbBsSkKiIzZ09 .*+?|()[]{}\\$^-/",
      ..."éÉßẞſKıİµμΜςσΣÅåΩωØøÿŸŉǰ",
      ..."ᲀвВⅷⅧⓐⒶꙋꭰᏠ一ไ",
      "e\u0301",
      "\u0301",
      "\n",
      "\r\n",
      "\u2028",
      "\u00a0",
      "\ud800",
      "😀",
      "𐐀",
      "𐐨",
    ];
    const next = random();
    const pick = (length: number) =>
      Array.from(
        { length },
        () => parts[(next.next().value as number) % parts.length] ?? "",
      ).join("");
    const texts = ["", ...parts];
    for (let n = 0; n < 600; n++) texts.push(pick((n % 3) + 1));
    const query = ask(texts);
    let kept = 0;
    for (let round = 0; round < 60; round++) {
      const selected = Array.from({ length: 12 }, () => pick((round % 3) + 1));
      if (round % 7 === 0) selected.push("");
      const rows = query({ selected });
      expect(rows).toEqual(before(texts, selected));
      kept += rows.length;
    }
    expect(kept).toBeGreaterThan(500);
  });

  // In each browser engine too: local-engines.spec.ts
  it("compares each UTF-16 unit that has another case as a case-insensitive expression does", () => {
    // Marks are removed before the comparison, and a dotless i is an i
    const units = Array.from({ length: 65536 }, (_, unit) =>
      String.fromCharCode(unit),
    ).filter(
      (unit) =>
        (unit.toUpperCase() !== unit || unit.toLowerCase() !== unit) &&
        fold(unit) === unit,
    );
    expect(units.length).toBeGreaterThan(1000);
    const text = units.join("");
    const query = ask(units);
    const wrong = units.filter((unit, n) => {
      if (n % 4 > 0) return false;
      const kept = query({ selected: [unit] }).map((id) => units[id]);
      const same = text.match(new RegExp(escapeRegex(unit), "gi")) ?? [];
      return kept.join("") !== same.join("");
    });
    expect(wrong).toEqual([]);
  });

  it("compares the plain letters beside other ones without their case too", () => {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const query = ask([`я${letters}`, `Я${letters.toUpperCase()}`, letters]);
    expect(query({ selected: [`я${letters.toUpperCase()}`] })).toEqual([0, 1]);
  });

  // One by one these took minutes
  it("are looked up, not tried one by one: 100,000 in 20,000 rows are answered at once", () => {
    const query = ask(Array.from({ length: 20_000 }, (_, n) => `row ${n}`));
    const selected = Array.from(
      { length: 100_000 },
      (_, n) => `ROW ${n + 19_999}`,
    );
    expect(query({ selected })).toEqual([19_999]);
  });

  // Against the comparison of 1.4.1 on the same rows and machine, the best of five runs each. A form made letter by
  // letter took 8 to 20 times as long
  describe("take no longer than in 1.4.1 over long cells", () => {
    const best = (run: () => unknown): number =>
      Math.min(
        ...Array.from({ length: 5 }, () => {
          const start = performance.now();
          run();
          return performance.now() - start;
        }),
      );
    const as141 = (texts: readonly string[], selected: readonly string[]) => {
      const values = selected.map((value) =>
        pattern(`^${escapeRegex(fold(value))}$`),
      );
      const folded = texts.map(fold);
      const matching = new Set(
        [...new Set(folded)].filter((text) =>
          values.some((value) => value.test(text)),
        ),
      );
      return folded.flatMap((text, id) => (matching.has(text) ? [id] : []));
    };
    it.each(
      [
        ["English", "the quick brown fox "],
        ["Russian", "съешь ещё этих мягких "],
        ["Korean", "한국어 서울 "],
        ["German", "Straße und Fuß, groß "],
      ].flatMap(([language, part]) =>
        [1, 10, 1000].map((count) => [language, count, part] as const),
      ),
    )("%s, %i selected", (_, count, part = "") => {
      const texts = Array.from(
        { length: 1500 },
        (_, n) => part.repeat(100) + n,
      );
      // Values no cell holds: an expression gives each up at its first letter, so 1.4.1 was fast here
      const selected = Array.from({ length: count }, (_, n) => `x${n}`);
      const query = ask(texts);
      expect(query({ selected: [...selected, texts[7] ?? ""] })).toEqual([7]);
      const before = best(() => as141(texts, selected));
      // A new function each time: one keeps the rows of its last filter
      const now = best(() => ask(texts)({ selected }));
      expect(now).toBeLessThan(5 * before + 5);
    });
  });

  it("may be long: one of 20,000 characters is compared", () => {
    const long = "x".repeat(20_000);
    expect(ask(["a", long])({ selected: [long.toUpperCase()] })).toEqual([1]);
  });
});

describe("the words of a search and of a text filter", () => {
  const words = (count: number, sign = "") =>
    Array.from({ length: count }, (_, n) => `${sign}w${n}`).join(" ");

  it.each([
    ["excluded words", (count: number) => words(count, "!")],
    ["words", (count: number) => words(count)],
    [
      "both kinds together",
      (count: number) => `${words(count - 100)} ${words(100, "!")}`,
    ],
  ])("are at most 255: one more is refused, %s", (_kind, make) => {
    const query = ask(["a", "b"]);
    for (const field of ["search", "text"] as const) {
      expect(() => query({ [field]: make(255) })).not.toThrow();
      let refused: unknown;
      try {
        query({ [field]: make(256) });
      } catch (error) {
        refused = error;
      }
      expect(isQueryRefusal(refused)).toBe(true);
      expect((refused as Error).message).toBe(
        "The search or a text filter has 256 words; at most 255 are read.",
      );
    }
  });

  // Tried one by one, the excluded words took a second and more for each such search
  it("that are excluded are looked for together: 30 searches with 254 of them over 30,000 cells are answered at once", () => {
    const query = ask(Array.from({ length: 30_000 }, (_, n) => `value ${n}`));
    for (let n = 0; n < 30; n++)
      expect(query({ search: `${words(254, "!")} 2999${n % 10}` })).toEqual([
        29_990 + (n % 10),
      ]);
  });

  it("exclude the rows that hold any of them, wherever each stands in the list, long ones and signs of an expression too", () => {
    const long = Array.from({ length: 8 }, (_, n) => `${"x".repeat(6000)}${n}`);
    const excluded = ["a.c", "(", "b|d", ...long, "end"];
    const rows = [
      "abc",
      "a.c",
      "x(",
      "b",
      "d",
      "b|d",
      ...long,
      "x".repeat(6000),
      "THE END",
    ];
    const kept = ask(rows)({
      search: excluded.map((word) => `!${word}`).join(" "),
    });
    expect(kept.map((id) => rows[id])).toEqual([
      "abc",
      "b",
      "d",
      "x".repeat(6000),
    ]);
  });

  // The table's own fields send at most 128 words each, so no use of them passes the limit
  it("are counted for the search and for each text filter apart", () => {
    const query = createLocalQuery({
      rows: [{ a: "x", b: "y" }],
      columns: { a: {}, b: {} },
      locale: "en",
    });
    const text = words(255, "!");
    expect(
      query({
        search: text,
        filters: { a: { kind: "text", text }, b: { kind: "text", text } },
        limit: 10,
      }).total,
    ).toBe(1);
  });

  it("are counted once each: a word given again is no further one", () => {
    expect(ask(["a", "b"])({ search: "a ".repeat(1000) })).toEqual([0]);
  });
});

// What the guides tell a public route to refuse; docs-examples.test.ts runs the function printed there
describe("the count of words the guides give", () => {
  const read = (text: string) => parseSearch(text).include.length;

  it.each([
    "docs/guides/local-rows.md",
    "docs/guides/own-server.md",
    "docs/api/query.md",
    "consumer/src/lib/server/read-query.ts",
  ])("is the one tested here: %s", (file) => {
    expect(readFileSync(file, "utf8")).toContain(
      'text.split(/[\\s"“”]/).length > 16',
    );
  });

  it("is never lower than the number of words the search reads", () => {
    const units = Array.from({ length: 65536 }, (_, unit) =>
      String.fromCharCode(unit),
    );
    expect(units.filter((unit) => read(`a${unit}b`) > 1)).toEqual([
      "\n",
      "\r",
      " ",
      "\u2028",
      "\u2029",
    ]);
    // Each text of five of these: a word, what ends one, what opens or closes a phrase, and a space no word ends at
    const parts = ["w", " ", "\n", '"', "“", "”", "!", "\u00a0"];
    const lower: string[] = [];
    for (let n = 0; n < 8 ** 5; n++) {
      let word = 0;
      const text = Array.from(
        { length: 5 },
        (_, place) => parts[Math.floor(n / 8 ** place) % 8],
      )
        .join("")
        .repeat(4)
        .replaceAll("w", () => `w${word++}`);
      if (text.split(/[\s"“”]/).length < read(text)) lower.push(text);
    }
    expect(lower).toEqual([]);
  });
});
