// The consumer's firstAnswer (CON-53, its contract check): each failure of the orders route gives no
// answer and one log line that names the kind of failure, never the body or an address. No page, as for
// url-query.spec.ts: Playwright's loader runs the consumer's module, which the consumer's own check types (CON-09).
import { expect, test } from "@playwright/test";

const { plainRows } = (await import(
  new URL("../../consumer/src/lib/plain-rows.ts", import.meta.url).href
)) as { plainRows: (rows: unknown[], fields: string[]) => unknown[] };
const { firstAnswer } = (await import(
  new URL("../../consumer/src/lib/first-answer.ts", import.meta.url).href
)) as {
  firstAnswer: (
    fetch: typeof globalThis.fetch,
    request: URLSearchParams,
    fields: string[],
  ) => Promise<Record<string, unknown> | undefined>;
};

const SECRET = "sdt-secret";
const FIELDS = ["id", "name"];
const answering =
  (response: () => Response): typeof globalThis.fetch =>
  () =>
    Promise.resolve(response());
// A fetch error as Node's fetch gives one: its message repeats the address, its cause carries the system's code
const refused = new TypeError(
  `fetch failed for https://user:${SECRET}@backend.example/orders?token=${SECRET}`,
  { cause: Object.assign(new Error(SECRET), { code: "ECONNREFUSED" }) },
);

const FAILURES: [string, typeof globalThis.fetch, string][] = [
  [
    "an error status",
    answering(() => new Response(SECRET, { status: 503 })),
    "The first page was not loaded: the orders route answered 503.",
  ],
  [
    "a thrown fetch",
    () => Promise.reject(refused),
    "The first page was not loaded: the request to the orders route failed (TypeError ECONNREFUSED).",
  ],
  [
    "a body that is not JSON",
    answering(() => new Response(SECRET)),
    "The first page was not loaded: the orders route's answer is not JSON.",
  ],
  [
    "a JSON null",
    answering(() => Response.json(null)),
    "The first page was not loaded: the orders route's answer is not an object.",
  ],
  [
    "a JSON list",
    answering(() => Response.json([SECRET])),
    "The first page was not loaded: the orders route's answer is not an object.",
  ],
  [
    "an object that is no page",
    answering(() => Response.json({ message: SECRET })),
    "The first page was not loaded: the orders route's answer is not a page of rows.",
  ],
  [
    "a page whose count, as text, is past a safe whole number",
    answering(() =>
      Response.json({
        data: [],
        recordsTotal: "99999999999999999999",
        recordsFiltered: "0",
      }),
    ),
    "The first page was not loaded: the orders route's answer is not a page of rows.",
  ],
  [
    "a page whose count is no count",
    answering(() =>
      Response.json({ data: [], recordsTotal: -1, recordsFiltered: 0 }),
    ),
    "The first page was not loaded: the orders route's answer is not a page of rows.",
  ],
];

// @spec("CON-53")
test.describe("CON-53, firstAnswer", () => {
  for (const [label, fetch, line] of FAILURES)
    test(`${label}: no answer, and one line naming it without the body or the address`, async () => {
      const logged: unknown[][] = [];
      const error = console.error;
      console.error = (...args: unknown[]) => void logged.push(args);
      try {
        await expect(
          firstAnswer(fetch, new URLSearchParams(), FIELDS),
        ).resolves.toBeUndefined();
      } finally {
        console.error = error;
      }
      expect(logged).toEqual([[line]]);
    });

  // `event.fetch` of SvelteKit rejects with an error of its own for a route that never answers, and does not stop the
  // reading of a body once the route has answered
  for (const [what, silent] of [
    [
      "a route that never answers",
      (_address, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError"),
            );
          });
        }),
    ],
    [
      "a route whose answer never ends",
      () => Promise.resolve(new Response(new ReadableStream())),
    ],
  ] as [string, typeof globalThis.fetch][])
    test(`${what}: after five seconds no answer, and one line saying so`, async () => {
      const logged: unknown[][] = [];
      const { error } = console;
      const timeout = AbortSignal.timeout.bind(AbortSignal);
      const waits: number[] = [];
      console.error = (...args: unknown[]) => void logged.push(args);
      AbortSignal.timeout = (ms) => {
        waits.push(ms);
        return timeout(1);
      };
      try {
        const late = new Promise((done) => setTimeout(done, 1_000, "late"));
        await expect(
          Promise.race([
            firstAnswer(silent, new URLSearchParams(), FIELDS),
            late,
          ]),
        ).resolves.toBeUndefined();
      } finally {
        console.error = error;
        AbortSignal.timeout = timeout;
      }
      expect(waits).toEqual([5_000]);
      expect(logged).toEqual([
        [
          "The first page was not loaded: the request to the orders route failed (TimeoutError).",
        ],
      ]);
    });

  // Its data and counts go nowhere either, whatever the backend put in them
  test("an error answer is the backend's own failure: it goes to the page, with one line and none of its text", async () => {
    const logged: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void logged.push(args);
    try {
      await expect(
        firstAnswer(
          answering(() =>
            Response.json({
              error: SECRET,
              errorCode: "E_DOWN",
              data: SECRET,
              recordsTotal: SECRET,
              recordsFiltered: { backend: SECRET },
            }),
          ),
          new URLSearchParams(),
          FIELDS,
        ),
      ).resolves.toEqual({
        data: [],
        recordsTotal: undefined,
        recordsFiltered: undefined,
        error: true,
        errorCode: "E_DOWN",
      });
    } finally {
      console.error = error;
    }
    expect(logged).toEqual([
      ["The first page is an error answer of the orders route."],
    ]);
  });

  test("an answer that is a page gives the fields the helper reads and logs nothing", async () => {
    const logged: unknown[][] = [];
    const error = console.error;
    console.error = (...args: unknown[]) => void logged.push(args);
    try {
      const body = {
        draw: 1,
        data: [{ id: "o01", name: "Order 01", cost: SECRET }],
        recordsTotal: 20,
        recordsFiltered: 1,
        backend: SECRET,
      };
      await expect(
        firstAnswer(
          answering(() => Response.json(body)),
          new URLSearchParams(),
          FIELDS,
        ),
      ).resolves.toEqual({
        data: [{ id: "o01", name: "Order 01" }],
        recordsTotal: 20,
        recordsFiltered: 1,
        error: false,
        errorCode: undefined,
      });
    } finally {
      console.error = error;
    }
    expect(logged).toEqual([]);
  });
});

// SvelteKit cannot write each of these into a page, and then one stored value takes the page from every reader
for (const [title, stored, shown] of [
  ["an object with a key __proto__", '{"__proto__":1}', "[object Object]"],
  ["a list that holds one", '[{"__proto__":{}}]', "[object Object]"],
  ["a list 100 deep", `${"[".repeat(100)}1${"]".repeat(100)}`, "1"],
  ["a list 101 deep", `${"[".repeat(101)}1${"]".repeat(101)}`, ""],
  ["an object without a text", '{"toString":1}', ""],
  ["null", "null", null],
  ["a number", "5", 5],
] as const)
  test(`a row that holds ${title} reaches the page as a plain value`, async () => {
    const answer = await firstAnswer(
      answering(
        () =>
          new Response(
            `{"data":[{"id":"o1","name":${stored}},null],"recordsTotal":2,"recordsFiltered":2}`,
          ),
      ),
      new URLSearchParams(),
      FIELDS,
    );
    expect(answer?.["data"]).toEqual([{ id: "o1", name: shown }, null]);
  });

test("plainRows gives a database's whole number beyond JavaScript's as its text", () => {
  expect(plainRows([{ id: 9007199254740993n }], ["id"])).toEqual([
    { id: "9007199254740993" },
  ]);
});

test("plainRows gives the bytes of a binary column in hexadecimal: two ids that are no text stay two", () => {
  const ids = [
    Buffer.from([0xff, 0x01]),
    new Uint8Array([0xfe, 0x01]),
    new Uint8Array([0xfd, 0x01]).buffer,
  ];
  expect(
    plainRows(
      ids.map((id) => ({ id })),
      ["id"],
    ),
  ).toEqual([{ id: "ff01" }, { id: "fe01" }, { id: "fd01" }]);
});

test("plainRows gives no text for more than 64 bytes: a stored file would hold or end the server", () => {
  const rows = [64, 65, 200_000_000].map((length) => ({
    file: new Uint8Array(length),
  }));
  expect(plainRows(rows, ["file"])).toEqual([
    { file: "00".repeat(64) },
    { file: "" },
    { file: "" },
  ]);
});

test("plainRows gives a database's date in the form a column of dates sorts by, and nothing for an invalid one", () => {
  const at = new Date(Date.UTC(2026, 5, 1, 12));
  expect(plainRows([{ at }, { at: new Date("x") }], ["at"])).toEqual([
    { at: "2026-06-01T12:00:00.000Z" },
    { at: "" },
  ]);
});
