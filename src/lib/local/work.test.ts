import { describe, expect, it, onTestFinished, vi } from "vitest";
import { takesLinearTime } from "../../../test/growth.ts";
import { escapeRegex } from "../client-text.ts";
import {
  createLocalQuery,
  isQueryRefusal,
  type LocalColumns,
} from "./query.ts";
import { fold, pattern } from "./search.ts";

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

// A text filter that holds no word, such as quotes alone, is looked for whole. The engine's own search went over the
// filter again at each place of a text: 5,000 quotes with a space among them took up to 16 s over 2,000 texts of
// 10,000 quotes (Node 26)
// Its times need longer than a test's 5 s on a busy machine under the mutation run
describe("a text filter of marks alone", { timeout: 60_000 }, () => {
  // With a space among them, by default behind the first two: behind one it would be a phrase, the word " "
  const quotes = (length: number, before = 2) =>
    `${'"'.repeat(before)} ${'"'.repeat(length - before - 1)}`;
  const texts = (rows: number, length: number) =>
    Array.from({ length: rows }, () => '"'.repeat(length));

  it("takes time that grows with the texts, not with the filter as well", () => {
    // New rows each time: a query function keeps the answer to its last filters
    const { small, large, linear } = takesLinearTime(
      (size) =>
        expect(
          ask(texts(20, size))({ text: quotes(size / 2, size / 8) }),
        ).toEqual([]),
      20_000,
    );
    expect(linear, `5,000: ${small} ms, 20,000: ${large} ms`).toBe(true);
  });

  // From 252 on, V8 took a hundred times as long: 255 is what the table's own field sends at most by default
  it("takes no longer with 256 characters than with 64", () => {
    const query = ask(texts(100, 10_000));
    const { small, large, linear } = takesLinearTime(
      (size) => expect(query({ text: quotes(size) })).toEqual([]),
      256,
      10,
    );
    expect(linear, `64: ${small} ms, 256: ${large} ms`).toBe(true);
  });

  it("finds the texts that hold it as it stands, however much of it repeats", () => {
    // Every text of one to seven quotes and accents, asked for in every such text
    const marks = Array.from({ length: 2 ** 8 - 2 }, (_, n) =>
      [...(n + 2).toString(2).slice(1)]
        .map((digit) => (digit === "0" ? "\u0301" : '"'))
        .join(""),
    );
    const query = ask(marks);
    expect(marks.map((text) => query({ text }).map((id) => marks[id]))).toEqual(
      marks.map((text) => marks.filter((each) => each.includes(text))),
    );
  });

  it.each([
    ["marks with a space between", '"" ""', 'a "" "" b', 'a ""  "" b'],
    ["accents by themselves", "\u0301 \u0301", "e\u0301 \u0301", "e\u0301"],
    ["another sign, which is a word", "-- -", "x -- y", "x - y"],
    ["a letter among them, a word too", '""a', "A", '""'],
  ])("%s", (_kind, text, held, other) => {
    expect(ask([held, other])({ text })).toEqual([0]);
  });

  it.each([255, 256, 5000])(
    "has no longest length: %i characters are found, and in a search they are none",
    (length) => {
      const query = ask([quotes(length), quotes(length - 1), "a"]);
      expect(query({ text: quotes(length) })).toEqual([0]);
      expect(query({ search: quotes(length) })).toEqual([0, 1, 2]);
    },
  );
});

// The comparison of a selected value with a text as it was up to 1.4.1, one expression per value, on texts folded as
// they are now (ẞ, and capitals of two UTF-16 units, as their small letters)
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
  it("compares each UTF-16 unit that has another case as a case-insensitive expression does, but for ẞ and ϴ, which are found by their small letters", () => {
    // Marks are removed before the comparison, and a dotless i is an i
    const units = Array.from({ length: 65536 }, (_, unit) =>
      String.fromCharCode(unit),
    ).filter(
      (unit) =>
        (unit.toUpperCase() !== unit || unit.toLowerCase() !== unit) &&
        unit.normalize("NFD") === unit &&
        unit !== "\u0131" &&
        fold(unit) !== "",
    );
    expect(units.length).toBeGreaterThan(1000);
    const text = units.join("");
    const query = ask(units);
    const wrong = units.flatMap((unit, n) => {
      if (n % 4 > 0 && !"ßẞΘθϑϴ".includes(unit)) return [];
      const kept = query({ selected: [unit] }).map((id) => units[id]);
      const same = text.match(new RegExp(escapeRegex(unit), "gi")) ?? [];
      return kept.join("") === same.join("") ? [] : [[unit, kept.join("")]];
    });
    expect(wrong).toEqual([
      ["ß", "ßẞ"],
      ["Θ", "Θθϑϴ"],
      ["θ", "Θθϑϴ"],
      ["ϑ", "Θθϑϴ"],
      ["ϴ", "Θθϑϴ"],
      ["ẞ", "ßẞ"],
    ]);
  });

  it("compares the plain letters beside other ones without their case too", () => {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const query = ask([`я${letters}`, `Я${letters.toUpperCase()}`, letters]);
    expect(query({ selected: [`я${letters.toUpperCase()}`] })).toEqual([0, 1]);
  });

  // The capital of ß is two letters, so it stays as it is, and the letters after it lose their case all the same
  it("compares the letters after one that stays without their case too", () => {
    const query = ask(["große straße", "GROßE STRAßE", "große strasse"]);
    expect(query({ selected: ["Große Straße"] })).toEqual([0, 1]);
    // Only the comparison itself takes the two small forms of sigma for one letter
    expect(ask(["αßς", "αßσ", "αß"])({ selected: ["αßσ"] })).toEqual([0, 1]);
  });

  // One by one these took minutes
  // The longer texts differ only after the first letters, by which most are passed over
  it.each(["row ", "the same first letters in row "])(
    "are looked up, not tried one by one: 100,000 in 20,000 rows are answered at once, %s",
    (start) => {
      const numbered = (count: number, from: number) =>
        Array.from({ length: count }, (_, n) => start + (100_000 + from + n));
      const query = ask(numbered(20_000, 0));
      const selected = numbered(100_000, 19_999).map((v) => v.toUpperCase());
      expect(query({ selected })).toEqual([19_999]);
    },
  );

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

  // Against as many letters with accents, the slowest text to fold that anyone writes, on the same machine. Letters
  // folded one by one took 2.5 to 4 times as long, and any of these can be stored in a cell by who fills it (review of
  // 1.5.0)
  describe("and a search take no longer over capitals and rare letters than over accents", () => {
    const LENGTH = 100_000;
    const time = (part: string, asked: object): number => {
      const cells = [part.repeat(LENGTH / part.length)];
      return Math.min(
        ...Array.from({ length: 9 }, () => {
          const query = ask(cells);
          const start = performance.now();
          query(asked);
          return performance.now() - start;
        }),
      );
    };
    it.each([
      ["ẞ", "ẞ"],
      ["ẞ among others", "ẞa"],
      ["Adlam", "𞤀"],
      ["Tangut", "\u{17000}"],
      ["musical signs", "\u{1d15e}"],
      ["mathematical letters", "𝓽𝓮𝔁𝓽"],
      ["Greek capitals", "ΟΔΟΣ "],
    ])("%s", (_, part) => {
      for (const asked of [{ search: "q" }, { selected: ["q"] }])
        expect(time(part, asked)).toBeLessThan(1.5 * time("ế", asked));
    });
  });

  it("may be long: one of 20,000 characters is compared", () => {
    const long = "x".repeat(20_000);
    expect(ask(["a", long])({ selected: [long.toUpperCase()] })).toEqual([1]);
  });

  // Counted, not timed: capitals are what the comparison without the case costs
  it("puts no whole text in capitals that does not start as a selected one does", () => {
    const capitals = vi.spyOn(String.prototype, "toUpperCase");
    onTestFinished(() => capitals.mockRestore());
    const rows = Array.from(
      { length: 100 },
      (_, n) => `${n} ${"x".repeat(5_000)}`,
    );
    expect(ask(rows)({ selected: ["y"] })).toEqual([]);
    const longest = Math.max(
      ...capitals.mock.contexts.map((text) => String(text).length),
    );
    expect(longest).toBeLessThan(100);
  });

  // Longer texts than 10,000 letters are compared by pieces of that length
  it.each([9_999, 10_000, 10_001, 20_000, 20_001])(
    "of %i letters find the texts equal to them but for the case, each letter counted",
    (length) => {
      const text = (changed?: number) =>
        Array.from({ length }, (_, at) =>
          at === changed ? "#" : "abcdefghijk"[at % 11],
        ).join("");
      const other = [16, 9_998, 9_999, 10_000].filter((at) => at < length - 1);
      other.push(length - 1);
      const rows = [
        text(),
        text().toUpperCase(),
        text().slice(1),
        `${text()}a`,
        ...other.map(text),
        text(),
      ];
      const same = [0, 1, rows.length - 1];
      expect(ask(rows)({ selected: [text()] })).toEqual(same);
      expect(ask(rows)({ selected: ["a", text(length - 1)] })).toEqual([
        rows.length - 2,
      ]);
      expect(ask(rows)({ selected: rows }).length).toBe(rows.length);
    },
  );
  it("of two pieces each are not taken for those with the pieces in the other order, or for the numbers of the pieces", () => {
    const [a, b] = [`same start, ${"a".repeat(9_988)}`, "b".repeat(10_000)];
    const c = `same start, ${"c".repeat(9_988)}`;
    const rows = [a + b, a + c, c + a, a + a, c + b, "0,1", "0", "2"];
    expect(ask(rows)({ selected: [a + b, c + a] })).toEqual([0, 2]);
    expect(ask(rows)({ selected: [c + b, "0"] })).toEqual([4, 6]);
  });
});

// V8 gives all strings of 16,384 characters or more and of one length the same hash, so a Set or Map that holds or is
// asked for many of them compares each with each other. Each time is held against the same rows a little shorter than
// that, on the same machine
describe("a selected value is looked for in time that grows with the rows, however long and alike their texts", () => {
  const texts = (length: number) =>
    Array.from(
      { length: 2000 },
      (_, n) => "a".repeat(length - 4) + String(n).padStart(4, "0"),
    );
  // The best of three runs, each with texts made anew: V8 remembers a string it has once looked up, and a later run
  // over the same ones was fast
  const time = (
    rows: () => readonly string[],
    selected: string[],
    kept: number[],
  ): number =>
    Math.min(
      ...Array.from({ length: 3 }, () => {
        const query = ask(rows());
        const start = performance.now();
        const found = query({ selected });
        const took = performance.now() - start;
        expect(found).toEqual(kept);
        return took;
      }),
    );

  it("a short value that no row holds", { timeout: 60_000 }, () => {
    const below = time(() => texts(16_000), ["us"], []);
    const above = time(() => texts(17_000), ["us"], []);
    expect(above).toBeLessThan(5 * below + 50);
  });

  // Every row has the values' length and first letters, so each is compared with them
  it(
    "values as long as the texts, one held by a row in capitals and one by two rows",
    { timeout: 60_000 },
    () => {
      const [below, above] = [16_000, 17_000].map((length) => {
        const plain = texts(length);
        const [capitals = "", twice = ""] = [plain[7], plain[9]];
        const rows = () => {
          const made = texts(length);
          made[7] = capitals.toUpperCase();
          made[1200] = made[9] ?? "";
          return made;
        };
        return time(rows, [capitals, twice], [7, 9, 1200]);
      }) as [number, number];
      expect(above).toBeLessThan(5 * below + 50);
    },
  );

  // Tried one by one, 200 took far longer than one. The last letter is Cyrillic, so V8 holds the values in two bytes a
  // letter and the rows in one, and compares them letter by letter
  it("200 long values that no row holds, each with the rows' length and first letters, as one", () => {
    const values = Array.from(
      { length: 200 },
      (_, n) => `${"a".repeat(11_996)}${100 + n}ж`,
    );
    const one = time(() => texts(12_000), values.slice(0, 1), []);
    const all = time(() => texts(12_000), values, []);
    expect(all).toBeLessThan(5 * one + 50);
  });

  // Letters that stay in small ones, as ß does, are the slowest to compare without their case
  it("the same long text in 2,000 rows is compared once, as a shorter one is", () => {
    const [below, above] = [9_999, 10_001].map((length) => {
      const text = "aß".repeat(length).slice(0, length);
      const rows = () => Array.from({ length: 2000 }, () => text);
      return time(
        rows,
        [text],
        rows().map((_, n) => n),
      );
    }) as [number, number];
    expect(above).toBeLessThan(2 * below + 50);
  });
});

// The remedies of docs/guides/local-rows.md for what someone stored to make a sort or a search slow
it.each([
  // In no order, and alike but for the case of the first letters and the end, so that each two are compared to the end
  [
    "the whole texts",
    (n: number) =>
      `${n % 2 === 0 ? "abcdefgh" : "ABCDEFGH"}${`\u0F40${"\u0F73".repeat(30)}`.repeat(8)}${n}`,
  ],
])(
  "a sort by the beginning without its marks is fast over texts made for %s",
  (_kind, make) => {
    const rows = Array.from({ length: 300 }, (_, n) => ({
      note: make(100 + ((n * 7919) % 300)),
    }));
    const time = (columns: LocalColumns<(typeof rows)[number]>): number => {
      const query = createLocalQuery({ rows, columns, locale: "en" });
      const start = performance.now();
      query({ limit: 10, sort: [{ id: "note", direction: "asc" }] });
      return performance.now() - start;
    };
    const whole = time({ note: {} });
    const beginning = time({
      note: {
        sortValue: ({ row }) => row.note.slice(0, 20).replace(/\p{M}/gu, ""),
      },
    });
    expect(beginning).toBeLessThan(whole / 4);
  },
);

describe("the beginning of a text without its marks, as a sort reads it", () => {
  const sorted = (notes: readonly string[]): string[] =>
    createLocalQuery({
      rows: notes.map((note) => ({ note })),
      columns: {
        note: {
          sortValue: ({ row }) => row.note.slice(0, 20).replace(/\p{M}/gu, ""),
        },
      },
      locale: "en",
    })({ limit: 10_000, sort: [{ id: "note", direction: "asc" }] }).rows.map(
      ({ note }) => note,
    );

  it.each([["without marks", "\u1B05".repeat(16)]])(
    "sorts 10,000 texts made to be slow within 3 s, %s",
    (_kind, slow) => {
      const notes = Array.from(
        { length: 10_000 },
        (_, n) => slow + String((n * 7919) % 10_000).padStart(4, "0"),
      );
      const start = process.threadCpuUsage().user;
      const [first, , third] = sorted(notes);
      expect((process.threadCpuUsage().user - start) / 1e6).toBeLessThan(3);
      expect([first, third]).toEqual([`${slow}0000`, `${slow}0002`]);
    },
    60_000,
  );

  it("keeps accents that are part of their letter, and passes over those written as marks", () => {
    expect(sorted(["étude", "etude", "eta"])).toEqual([
      "eta",
      "etude",
      "étude",
    ]);
    expect(sorted(["e\u0301tude", "etude", "eta"])).toEqual([
      "eta",
      "e\u0301tude",
      "etude",
    ]);
  });

  it("passes over the vowel signs of Hindi and Thai, so such words keep the order of the list", () => {
    expect(sorted(["कु", "कि", "ख", "का"])).toEqual(["कु", "कि", "का", "ख"]);
    expect(sorted(["กุ", "กิ", "ข"])).toEqual(["กุ", "กิ", "ข"]);
  });
});

it("a search that reads the beginning of long texts takes a small part of the time of one that reads them whole", () => {
  // Each word is found almost, again and again, in all of the text
  const search = Array.from(
    "갂갃간갅갆갇갈갉갊갋갌갍갎갏감갑",
    (letter) => `각${letter}${"각".repeat(12)}`,
  ).join(" ");
  const rows = Array.from({ length: 1000 }, () => ({
    note: "각".repeat(2550),
    words: search,
  }));
  const time = (note: LocalColumns<(typeof rows)[number]>[string]): number => {
    const query = createLocalQuery({
      rows,
      columns: { note, words: {} },
      locale: "en",
    });
    const start = performance.now();
    expect(query({ limit: 10, search }).total).toBe(1000);
    return performance.now() - start;
  };
  const whole = time({});
  const beginning = time({
    filterValue: ({ row }) => row.note.slice(0, 50),
  });
  expect(beginning).toBeLessThan(whole / 4);
});

// As the guide says: the database query gives a column of JSON as text, and the two functions read its beginning alone
it("a search and a sort of JSON lists given as text, read by their beginning alone, are answered at once", () => {
  const lists = `[${`${"[".repeat(98)}${"]".repeat(98)},`.repeat(40)}"xy"]`;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const query = createLocalQuery({
    rows: Array.from({ length: 10_000 }, (_, id) => ({ id, data: lists })),
    columns: {
      data: {
        sortValue: ({ row }) =>
          text(row.data).slice(0, 20).replace(/\p{M}/gu, ""),
        filterValue: ({ row }) => text(row.data).slice(0, 50),
      },
    },
    locale: "en",
  });
  const start = process.threadCpuUsage().user;
  expect(query({ limit: 10, search: "xy" }).total).toBe(0);
  const sort = [{ id: "data", direction: "asc" as const }];
  expect(query({ limit: 1, sort }).rows[0]?.id).toBe(0);
  expect((process.threadCpuUsage().user - start) / 1e6).toBeLessThan(2);
}, 60_000);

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
