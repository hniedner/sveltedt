// The statements of the filter dialog and its fields, against site/filter-dialog.html. The
// dialog is a popover, and an empty popover has no box, so a test counts the dialog by its role and name and never asks
// whether it is visible.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import { openBy, paste, type DialogWindow } from "./reads.ts";

const START = new Date("2026-01-01T00:00:00Z");

// The `onfilters` record of a column's text field with no other filter applied, as the page recorded it: an emptied
// text has no entry (FILT-70)
const text = (id: string, value: string) =>
  value === "" ? {} : { [id]: { kind: "text", text: value } };

// Replaces the filters the application has applied, as a changed `filters` prop does
async function setFilters(page: Page, filters: object) {
  await page.evaluate(
    (next) =>
      (window as unknown as DialogWindow).__table.set({ filters: next }),
    filters,
  );
}

// Waits until the table shows Name's applied text as a badge: the echo has arrived, so a field is read after it
async function echoed(page: Page, applied: string) {
  await expect(
    page.getByRole("button", {
      name: `Clear filter Name: contains “${applied}”`,
      exact: true,
    }),
    "could not check: the echo did not arrive",
  ).toHaveCount(1);
}

// Opens the dialog of "Filter <label>" on the page, `address` setting `searchDelay` and the like, with the clock paused
// at the start: page time moves only by `at`, so "400 ms" is exact. `filters` is what the application has applied.
// Returns the dialog, `at(ms)` that moves the clock to `ms` after the dialog opened (keys take no time), and
// `expectCalls(next)` that asserts every `onfilters` record so far
async function openDialog(
  page: Page,
  label: string,
  address = "/filter-dialog.html",
  filters = {},
) {
  await page.clock.install({ time: START });
  await page.clock.pauseAt(new Date(START.getTime() + 1000));
  await page.goto(address);
  await setFilters(page, filters);
  await openBy(
    page.getByRole("button", { name: `Filter ${label}`, exact: true }),
  );
  const dialog = page.getByRole("dialog", {
    name: `${label} filter`,
    exact: true,
  });
  await expect(
    dialog,
    `could not check: ${label}'s dialog did not open`,
  ).toHaveCount(1);
  let elapsed = 0;
  const at = async (ms: number) => {
    await page.clock.runFor(ms - elapsed);
    elapsed = ms;
  };
  const calls = () =>
    page.evaluate(() => (window as unknown as DialogWindow).__calls.onfilters);
  // Asserts the records so far are `next`. A non-empty `next` is polled first; the poll's waits are Node timers, so on
  // the paused clock they move no page time, and every timer the row let run has run when `at` returns. Then one read:
  // the clock stands still, so no timer-driven call can arrive before it. An empty `next` is that one read alone, which
  // proves only what the clock has let happen: the row moves the clock past every delay that could emit before it
  // (`at`, the filter's searchDelay or 1000 ms), or reads short of the delay on purpose, as FILT-01's "none at 399 ms"
  // and FILT-27's "at 100 ms" reads do, each with a read past the delay in its own row or the next
  const expectCalls = async (next: unknown[], message?: string) => {
    if (next.length > 0) await expect.poll(calls, message).toEqual(next);
    await expect(readOnce(calls), message).resolves.toEqual(next);
  };
  await expectCalls([], "could not check: a call before any input");
  return { dialog, at, expectCalls };
}

// The dialog of "Filter Name", with its field "Filter Name text"
async function openName(
  page: Page,
  address = "/filter-dialog.html",
  filters = {},
) {
  const { dialog, at, expectCalls } = await openDialog(
    page,
    "Name",
    address,
    filters,
  );
  const field = dialog.getByLabel("Filter Name text");
  await expect(
    field,
    "could not check: Name's dialog holds no field",
  ).toHaveCount(1);
  return { field, at, expectCalls };
}

// As openName, with "beta" applied to Name: the field must hold it before a test goes on
async function openNameApplied(page: Page) {
  const opened = await openName(page, undefined, {
    name: { kind: "text", text: "beta" },
  });
  await expect(
    opened.field,
    "could not check: the field lacks the applied text",
  ).toHaveValue("beta");
  return opened;
}

// @spec("FILT-02")
test.describe("FILT-02, a press on a filter button opens one named dialog", () => {
  for (const [label, name] of [
    ["Name", "Name filter"],
    ["Status", "Status filter"],
  ] as const)
    test(`Filter ${label}`, async ({ page }) => {
      await page.goto("/filter-dialog.html");
      const dialog = page.getByRole("dialog", { name, exact: true });
      // Precondition: no dialog is open before the press, so a count of 1 after it is the press's doing
      await expect(
        dialog,
        "could not check: a dialog is open before the press",
      ).toHaveCount(0);
      await page.getByRole("button", { name: `Filter ${label}` }).click();
      await expect(dialog).toHaveCount(1);
      await expect(page.getByRole("dialog")).toHaveCount(1);
    });
});

// @spec("FILT-01")
test.describe("FILT-01, a text filter emits once typing pauses", () => {
  test("type beta; at 399 ms none", async ({ page }) => {
    const { field, at, expectCalls } = await openName(page);
    await field.pressSequentially("beta");
    await at(399);
    await expectCalls([]);
  });

  test("type beta; at 400 ms one call", async ({ page }) => {
    const { field, at, expectCalls } = await openName(page);
    await field.pressSequentially("beta");
    await at(400);
    await expectCalls([text("name", "beta")]);
  });

  test("type be, at 300 ms ta; at 699 ms none, at 700 ms one", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openName(page);
    await field.pressSequentially("be");
    await at(300);
    await field.pressSequentially("ta");
    await at(699);
    await expectCalls([]);
    await at(700);
    await expectCalls([text("name", "beta")]);
  });

  test("searchDelay 1000: none at 999 ms, one at 1000 ms", async ({ page }) => {
    const { field, at, expectCalls } = await openName(
      page,
      "/filter-dialog.html?delay=1000",
    );
    await field.pressSequentially("beta");
    await at(999);
    await expectCalls([]);
    await at(1000);
    await expectCalls([text("name", "beta")]);
  });

  test("searchDelay 0: one call at each key", async ({ page }) => {
    const { field, expectCalls } = await openName(
      page,
      "/filter-dialog.html?delay=0",
    );
    const seen: unknown[] = [];
    for (const [index, key] of [..."beta"].entries()) {
      await field.pressSequentially(key);
      seen.push(text("name", "beta".slice(0, index + 1)));
      await expectCalls(seen);
    }
  });

  test("the text already applied: type x, Backspace; at 400 ms none", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openNameApplied(page);
    await field.pressSequentially("x");
    await field.press("Backspace");
    await at(400);
    await expectCalls([]);
  });
});

// @spec("FILT-27")
test.describe("FILT-27, Enter in a text filter's field emits at once", () => {
  test("type beta; at 100 ms Enter: one call, still one at 600 ms", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openName(page);
    await field.pressSequentially("beta");
    await at(100);
    await expectCalls([]);
    await field.press("Enter");
    await expectCalls([text("name", "beta")]);
    await at(600);
    await expectCalls([text("name", "beta")]);
  });

  test("the text already applied: Enter emits none", async ({ page }) => {
    const { field, at, expectCalls } = await openNameApplied(page);
    await field.press("Enter");
    await at(1000);
    await expectCalls([]);
  });
});

// @spec("FILT-28")
test.describe("FILT-28, with searchOnEnter a text filter emits only on Enter", () => {
  test("type beta; at 1000 ms no call; Enter: one call", async ({ page }) => {
    const { field, at, expectCalls } = await openName(
      page,
      "/filter-dialog.html?enter",
    );
    await field.pressSequentially("beta");
    await at(1000);
    await expectCalls([]);
    await field.press("Enter");
    await expectCalls([text("name", "beta")]);
  });
});

// @spec("FILT-14")
test("FILT-14, a text filter's field has autocomplete off", async ({
  page,
}) => {
  const { field } = await openName(page);
  await expect(field).toHaveAttribute("autocomplete", "off");
});

// Types " beta " into Name's field and lets the pause pass: FILT-59's first row, and where FILT-60 starts. Asserts the
// one call, with the text trimmed, and hands back what the test goes on with
async function typePaddedBeta(page: Page) {
  const opened = await openName(page);
  await opened.field.pressSequentially(" beta ");
  await opened.at(400);
  await opened.expectCalls([text("name", "beta")]);
  return opened;
}

// @spec("FILT-59")
test.describe("FILT-59, a text filter emits its text without outer white space", () => {
  test("type ' beta '; at 400 ms one call with beta", async ({ page }) => {
    await typePaddedBeta(page);
  });

  test("paste beta and a tab; at 400 ms one call with beta", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openName(page);
    await paste(page, field, "beta\t");
    await at(400);
    await expectCalls([text("name", "beta")]);
  });

  test("beta applied; type a space; at 400 ms none", async ({ page }) => {
    const { field, at, expectCalls } = await openNameApplied(page);
    await field.pressSequentially(" ");
    await at(400);
    await expectCalls([]);
  });

  test("beta applied; the field set to a space; at 400 ms one call with an empty text", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openNameApplied(page);
    await field.fill(" ");
    await at(400);
    await expectCalls([text("name", "")]);
  });

  test("type ' beta '; at 100 ms Enter: one call with beta", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openName(page);
    await field.pressSequentially(" beta ");
    await at(100);
    await field.press("Enter");
    await expectCalls([text("name", "beta")]);
    await at(500);
    await expectCalls([text("name", "beta")]);
  });

  test("paste a quoted phrase; at 400 ms one call keeps its spaces", async ({
    page,
  }) => {
    const { field, at, expectCalls } = await openName(page);
    await paste(page, field, '" beta "');
    await at(400);
    await expectCalls([text("name", '" beta "')]);
  });
});

// @spec("FILT-60")
test("FILT-60, a filter field keeps typed white space when filters echoes the trimmed text", async ({
  page,
}) => {
  const { field, at } = await typePaddedBeta(page);
  await at(500);
  await setFilters(page, { name: { kind: "text", text: "beta" } });
  await echoed(page, "beta");
  await expect(field).toHaveValue(" beta ");
});

// Opens with "beta" applied, types "x" and lets the pause pass: FILT-37's rows 4 to 6 start with the one call "betax"
// (the dialog's own focus puts the caret at the end in all three engines: no click first)
async function sentBetax(page: Page) {
  const opened = await openNameApplied(page);
  await opened.field.pressSequentially("x");
  await opened.at(400);
  await opened.expectCalls([text("name", "betax")]);
  return opened;
}

// @spec("FILT-37")
test.describe("FILT-37, a text filter's field takes the applied text and keeps its own until it is sent", () => {
  test("beta applied; open the dialog: reads beta", async ({ page }) => {
    const { field } = await openName(page, undefined, {
      name: { kind: "text", text: "beta" },
    });
    await expect(field).toHaveValue("beta");
  });

  test("no filter for Name; open the dialog: reads an empty text", async ({
    page,
  }) => {
    const { field } = await openName(page);
    await expect(field).toHaveValue("");
  });

  test("beta applied, nothing typed; filters becomes gamma: reads gamma", async ({
    page,
  }) => {
    const { field } = await openNameApplied(page);
    await setFilters(page, { name: { kind: "text", text: "gamma" } });
    await echoed(page, "gamma");
    await expect(field).toHaveValue("gamma");
  });

  test("beta applied; type x; at 400 ms one call betax; at 450 ms filters unchanged: reads betax", async ({
    page,
  }) => {
    const { field, at } = await sentBetax(page);
    await at(450);
    await expect(field).toHaveValue("betax");
  });

  test("beta applied; type x; at 400 ms one call betax; at 500 ms filters becomes betax: reads betax", async ({
    page,
  }) => {
    const { field, at } = await sentBetax(page);
    await at(500);
    await setFilters(page, { name: { kind: "text", text: "betax" } });
    await echoed(page, "betax");
    await expect(field).toHaveValue("betax");
  });

  test("beta applied; type x; at 400 ms one call betax; at 500 ms filters becomes gamma: reads gamma", async ({
    page,
  }) => {
    const { field, at } = await sentBetax(page);
    await at(500);
    await setFilters(page, { name: { kind: "text", text: "gamma" } });
    await echoed(page, "gamma");
    await expect(field).toHaveValue("gamma");
  });
});

// @spec("FILT-05")
test("FILT-05, a text filter's field keeps newer typing when filters changes", async ({
  page,
}) => {
  const { field, at, expectCalls } = await openName(page);
  await field.pressSequentially("mel");
  await at(400);
  await expectCalls([text("name", "mel")]);
  await at(450);
  await field.click();
  await field.pressSequentially("anoma");
  await at(500);
  await setFilters(page, { name: { kind: "text", text: "mel" } });
  await echoed(page, "mel");
  await expect(field).toHaveValue("melanoma");
  await at(849);
  await expectCalls([text("name", "mel")]);
  await at(850);
  await expectCalls([text("name", "mel"), text("name", "melanoma")]);
});

// @spec("FILT-13")
test.describe("FILT-13, under searchOnEnter a text filter's field says Press Enter to apply", () => {
  test("searchOnEnter true: the description contains the hint", async ({
    page,
  }) => {
    const { field } = await openName(page, "/filter-dialog.html?enter");
    await expect(field).toHaveAccessibleDescription(/Press Enter to apply\./);
  });

  test("searchOnEnter false: the description does not contain it", async ({
    page,
  }) => {
    const { field } = await openName(page);
    await expect(field).not.toHaveAccessibleDescription(
      /Press Enter to apply\./,
    );
  });
});

// How a row of FILT-03 or FILT-16 puts its text into the field, and the address of the page it runs on
interface Entry {
  title: string;
  value: string;
  pasted: boolean;
  address?: string;
}
const MAX_TEN = "/filter-dialog.html?max=10";
const REFUSED: Entry[] = [
  { title: "a, U+0001, b", value: "a\u0001b", pasted: true },
  { title: "a, U+007F", value: "a\u007f", pasted: true },
  { title: "a, U+0009, b", value: "a\tb", pasted: true },
  { title: "a, U+0085", value: "a\u0085", pasted: true },
  { title: "256 x", value: "x".repeat(256), pasted: false },
  { title: "256 U+1F600", value: "\u{1F600}".repeat(256), pasted: true },
  {
    title: "11 x, maxLength 10",
    value: "x".repeat(11),
    pasted: false,
    address: MAX_TEN,
  },
];
const ACCEPTED: (Entry & { sent: string })[] = [
  {
    title: "255 U+1F600",
    value: "\u{1F600}".repeat(255),
    sent: "\u{1F600}".repeat(255),
    pasted: true,
  },
  {
    title: "10 x, maxLength 10",
    value: "x".repeat(10),
    sent: "x".repeat(10),
    pasted: false,
    address: MAX_TEN,
  },
  {
    title: "255 x and a space",
    value: `${"x".repeat(255)} `,
    sent: "x".repeat(255),
    pasted: true,
  },
  { title: "beta, U+0009", value: "beta\t", sent: "beta", pasted: true },
];

// Puts the row's text into the field and checks it arrived whole
async function put(page: Page, field: Locator, entry: Entry) {
  if (entry.pasted) await paste(page, field, entry.value);
  else await field.pressSequentially(entry.value);
  await expect(field, "could not check: the text did not arrive").toHaveValue(
    entry.value,
  );
}

// @spec("FILT-03")
test.describe("FILT-03, a text filter emits nothing for text it refuses after trimming", () => {
  for (const entry of REFUSED)
    test(`${entry.title}: at 400 ms and on Enter no call`, async ({ page }) => {
      const { field, at, expectCalls } = await openName(page, entry.address);
      // The user sees the refusal of FILT-15 instead of keys that do nothing
      await expect(field).not.toHaveAttribute("maxlength");
      await put(page, field, entry);
      await expect(
        field,
        "could not check: the text is not refused",
      ).toHaveAttribute("aria-invalid", "true");
      await at(400);
      await field.press("Enter");
      await at(1000);
      await expectCalls([]);
    });

  for (const entry of ACCEPTED)
    test(`${entry.title}: at 400 ms one call with the trimmed text`, async ({
      page,
    }) => {
      const { field, at, expectCalls } = await openName(page, entry.address);
      await put(page, field, entry);
      await at(400);
      await expectCalls([text("name", entry.sent)]);
    });
});

const HIDDEN =
  "The text contains a hidden character, often from pasted text. Clear the field and type the text again.";
// One FILT-15 row: the field after the applied text, the paste and the typing, and the alerts it must show
interface Alerting {
  title: string;
  alerts: string[];
  applied?: string;
  pasted?: string;
  typed?: string;
  address?: string;
}
const REASONS: Alerting[] = [
  { title: "paste a, U+0001", pasted: "a\u0001", alerts: [HIDDEN] },
  { title: "paste a, U+0009, b", pasted: "a\tb", alerts: [HIDDEN] },
  { title: "paste a, U+0085", pasted: "a\u0085", alerts: [HIDDEN] },
  {
    title: "type 11 x, maxLength 10",
    typed: "x".repeat(11),
    address: MAX_TEN,
    alerts: ["Use at most 10 characters."],
  },
  {
    title: "paste a, U+0001, then type 300 x",
    pasted: "a\u0001",
    typed: "x".repeat(300),
    alerts: [HIDDEN, "Use at most 255 characters."],
  },
  {
    title: "open with a, U+0001 applied",
    applied: "a\u0001",
    alerts: [HIDDEN],
  },
  { title: "paste beta, U+0009: none", pasted: "beta\t", alerts: [] },
];

// @spec("FILT-15")
test.describe("FILT-15, refused filter text is marked invalid with one alert per reason", () => {
  for (const row of REASONS)
    test(row.title, async ({ page }) => {
      const { field } = await openName(
        page,
        row.address,
        row.applied === undefined
          ? {}
          : { name: { kind: "text", text: row.applied } },
      );
      let value = row.applied ?? "";
      if (row.pasted !== undefined) {
        await paste(page, field, row.pasted);
        value = row.pasted;
      }
      if (row.typed !== undefined) {
        await field.pressSequentially(row.typed);
        value += row.typed;
      }
      await expect(
        field,
        "could not check: the text did not arrive",
      ).toHaveValue(value);
      if (row.alerts.length)
        await expect(field).toHaveAttribute("aria-invalid", "true");
      else await expect(field).not.toHaveAttribute("aria-invalid", "true");
      const dialog = page.getByRole("dialog", {
        name: "Name filter",
        exact: true,
      });
      await expect(dialog.getByRole("alert")).toHaveText(row.alerts);
      await expect(field).toHaveAccessibleDescription(row.alerts.join(" "));
    });
});

// @spec("FILT-16")
test.describe("FILT-16, a key that makes the filter text valid removes the mark and alerts", () => {
  const rows: (Entry & { reads: string; sent: string })[] = [
    {
      title: "paste a, U+0001",
      value: "a\u0001",
      pasted: true,
      reads: "a",
      sent: "a",
    },
    {
      title: "paste a, U+0009, b",
      value: "a\tb",
      pasted: true,
      reads: "a\t",
      sent: "a",
    },
    {
      title: "type 11 x, maxLength 10",
      value: "x".repeat(11),
      pasted: false,
      address: MAX_TEN,
      reads: "x".repeat(10),
      sent: "x".repeat(10),
    },
  ];
  for (const row of rows)
    test(`${row.title}, then Backspace`, async ({ page }) => {
      const { field, at, expectCalls } = await openName(page, row.address);
      const alerts = page
        .getByRole("dialog", { name: "Name filter", exact: true })
        .getByRole("alert");
      await put(page, field, row);
      // The text is refused before the key, so the key is what clears the mark
      await expect(
        field,
        "could not check: the text is not refused",
      ).toHaveAttribute("aria-invalid", "true");
      await expect(
        alerts,
        "could not check: no alert before the key",
      ).toHaveCount(1);
      await field.press("Backspace");
      await expect(field).toHaveValue(row.reads);
      await expect(field).not.toHaveAttribute("aria-invalid", "true");
      await expect(alerts).toHaveCount(0);
      await at(400);
      await expectCalls([text("name", row.sent)]);
    });
});

// @spec("FILT-17")
test.describe("FILT-17, a categorical filter offers its options as checkboxes that show the selection `filters` holds", () => {
  const selected = (...values: string[]) => ({
    status: { kind: "categorical", selected: values },
  });

  test("selected inactive: Active not checked, Inactive checked, in that order, no other", async ({
    page,
  }) => {
    const { dialog } = await openDialog(
      page,
      "Status",
      undefined,
      selected("inactive"),
    );
    const boxes = dialog.getByRole("checkbox");
    await expect(boxes).toHaveCount(2);
    await expect(boxes.nth(0)).toHaveAccessibleName(/^Active$/);
    await expect(boxes.nth(0)).not.toBeChecked();
    await expect(boxes.nth(1)).toHaveAccessibleName(/^Inactive$/);
    await expect(boxes.nth(1)).toBeChecked();
  });

  test("with no press, filters becoming active and inactive checks Active", async ({
    page,
  }) => {
    const { dialog } = await openDialog(
      page,
      "Status",
      undefined,
      selected("inactive"),
    );
    const active = dialog.getByRole("checkbox", {
      name: "Active",
      exact: true,
    });
    await expect(
      active,
      "could not check: Active is not there or is checked",
    ).not.toBeChecked();
    await setFilters(page, selected("active", "inactive"));
    await expect(active).toBeChecked();
  });
});

// Opens Status's dialog with `before` applied
const openStatus = (
  page: Page,
  address: string | undefined,
  before: string[],
) =>
  openDialog(page, "Status", address, {
    status: { kind: "categorical", selected: before },
  });

// Presses the checkbox `name` once and expects the one call `next` at once, then lets a second of page time pass: no
// call may follow the press, so a delayed second emit is a finding
async function pressed(
  opened: Awaited<ReturnType<typeof openStatus>>,
  name: string,
  next: unknown,
) {
  await opened.dialog.getByRole("checkbox", { name, exact: true }).click();
  await opened.expectCalls([next]);
  await opened.at(1000);
  await opened.expectCalls([next], "a call followed the press");
}

// The `onfilters` record of Status's selection with no other filter applied: an empty selection has no entry (FILT-70)
const statusCall = (selected: string[]) =>
  selected.length === 0 ? {} : { status: { kind: "categorical", selected } };

// @spec("FILT-04")
test.describe("FILT-04, each toggle of a categorical option emits the next selection at once", () => {
  const rows = [
    { before: [], press: "Inactive", after: ["inactive"] },
    { before: ["inactive"], press: "Active", after: ["active", "inactive"] },
    { before: ["active", "inactive"], press: "Active", after: ["inactive"] },
  ];
  for (const row of rows)
    test(`selected ${JSON.stringify(row.before)}, press ${row.press}`, async ({
      page,
    }) => {
      const opened = await openStatus(page, undefined, row.before);
      for (const [name, value] of [
        ["Active", "active"],
        ["Inactive", "inactive"],
      ] as const)
        await expect(
          opened.dialog.getByRole("checkbox", { name, exact: true }),
          `could not check: ${name} is not in the expected state`,
        ).toBeChecked({ checked: row.before.includes(value) });
      await pressed(opened, row.press, statusCall(row.after));
    });
});

// @spec("FILT-70")
test.describe("FILT-70, a dialog's change emits the whole next filters record", () => {
  const beta = { kind: "text", text: "beta" };
  const active = { kind: "categorical", selected: ["active"] };
  // The badges' names: the page does not answer, so they show the given filters, unchanged by the call
  const badges = (page: Page) =>
    page
      .getByRole("button", { name: /^Clear filter / })
      .evaluateAll((all) =>
        all.map((badge) => badge.getAttribute("aria-label")),
      );
  const rows: {
    name: string;
    filters: object;
    label: "Name" | "Status";
    act: (dialog: Locator) => Promise<void>;
    record: object;
  }[] = [
    {
      name: "Status's ['active'] only; type g in Filter Name text",
      filters: { status: active },
      label: "Name",
      act: (dialog) =>
        dialog.getByLabel("Filter Name text").pressSequentially("g"),
      record: { status: active, name: { kind: "text", text: "g" } },
    },
    {
      name: "empty Filter Name text at once (one input)",
      filters: { name: beta, status: active },
      label: "Name",
      act: (dialog) => dialog.getByLabel("Filter Name text").fill(""),
      record: { status: active },
    },
    {
      name: "press Active in Status's dialog",
      filters: { name: beta, status: active },
      label: "Status",
      act: (dialog) =>
        dialog.getByRole("checkbox", { name: "Active", exact: true }).click(),
      record: { name: beta },
    },
    {
      name: "press Inactive in Status's dialog",
      filters: { name: beta, status: active },
      label: "Status",
      act: (dialog) =>
        dialog.getByRole("checkbox", { name: "Inactive", exact: true }).click(),
      record: {
        name: beta,
        status: { kind: "categorical", selected: ["active", "inactive"] },
      },
    },
    {
      name: "Name's text '' and Status's ['active']; press Inactive in Status's dialog",
      filters: { name: { kind: "text", text: "" }, status: active },
      label: "Status",
      act: (dialog) =>
        dialog.getByRole("checkbox", { name: "Inactive", exact: true }).click(),
      record: {
        name: { kind: "text", text: "" },
        status: { kind: "categorical", selected: ["active", "inactive"] },
      },
    },
  ];
  for (const row of rows)
    test(row.name, async ({ page }) => {
      const { dialog, expectCalls } = await openDialog(
        page,
        row.label,
        "/filter-dialog.html?delay=0",
        row.filters,
      );
      const before = await badges(page);
      await row.act(dialog);
      await expectCalls([row.record]);
      await expect(readOnce(() => badges(page))).resolves.toEqual(before);
    });
});

// @spec("FILT-53")
test.describe("FILT-53, a categorical filter with emptyOption offers one more option last, whose value is empty", () => {
  const names = ["Active", "Inactive", "(empty)"];
  const rows = [
    { before: [], checked: [], press: "(empty)", after: [""] },
    {
      before: [""],
      checked: ["(empty)"],
      press: "Active",
      after: ["active", ""],
    },
    {
      before: ["active", ""],
      checked: ["Active", "(empty)"],
      press: "(empty)",
      after: ["active"],
    },
  ];
  for (const row of rows)
    test(`selected ${JSON.stringify(row.before)}, press ${row.press}`, async ({
      page,
    }) => {
      const opened = await openStatus(
        page,
        "/filter-dialog.html?empty",
        row.before,
      );
      const boxes = opened.dialog.getByRole("checkbox");
      await expect(boxes).toHaveCount(names.length);
      for (const [index, name] of names.entries()) {
        await expect(boxes.nth(index)).toHaveAccessibleName(name);
        if (row.checked.includes(name))
          await expect(boxes.nth(index)).toBeChecked();
        else await expect(boxes.nth(index)).not.toBeChecked();
      }
      await pressed(opened, row.press, statusCall(row.after));
    });
});

// Presses "Filter Status" twice: the dialog closes, then opens again
async function reopenStatus(page: Page, dialog: Locator) {
  const button = page.getByRole("button", {
    name: "Filter Status",
    exact: true,
  });
  await button.click();
  await expect(
    dialog.getByRole("checkbox"),
    "could not check: the dialog did not close",
  ).toHaveCount(0);
  await openBy(button);
  await expect(
    dialog.getByRole("checkbox"),
    "could not check: the dialog did not open",
  ).toHaveCount(2);
}

// Waits until the table shows Status's selection `selected` as a badge, or no Status badge for none: the answer has
// arrived. The badge names the labels in the options' order
async function statusShown(page: Page, selected: string[]) {
  const labels = [
    ["active", "Active"],
    ["inactive", "Inactive"],
  ]
    .filter(([value]) => selected.includes(value ?? ""))
    .map(([, label]) => label)
    .join(", ");
  await expect(
    page.getByRole("button", {
      name: labels ? `Clear filter Status: ${labels}` : "Clear filter Status",
      exact: labels !== "",
    }),
    "could not check: the answer did not arrive",
  ).toHaveCount(labels ? 1 : 0);
}

// A step is a checkbox to press, "reopen", or the selection `filters` becomes
type Step = string | string[];
const a = "active";
const i = "inactive";

// A row's title from its steps
const titled = (steps: Step[]) =>
  steps
    .map((step) =>
      typeof step === "string"
        ? step === "reopen"
          ? step
          : `press ${step}`
        : `filters ${JSON.stringify(step)}`,
    )
    .join("; ");

// Opens Status's dialog with "inactive" applied and plays the steps in it; returns what `openStatus` does
async function play(page: Page, steps: Step[]) {
  const opened = await openStatus(page, undefined, [i]);
  await expect(
    opened.dialog.getByRole("checkbox"),
    "could not check: the dialog does not hold two boxes",
  ).toHaveCount(2);
  let applied = [i];
  for (const step of steps)
    if (step === "reopen") await reopenStatus(page, opened.dialog);
    else if (typeof step === "string")
      await opened.dialog
        .getByRole("checkbox", { name: step, exact: true })
        .click();
    else {
      await setFilters(page, {
        status: { kind: "categorical", selected: step },
      });
      // An equal selection given again changes no badge, so there is nothing to wait for (FILT-61 row 6, FILT-62 row 6).
      // `applied` is this runner's own record: the test page never answers a press, so only `setFilters` changes `filters`
      if (
        JSON.stringify([...step].sort()) !== JSON.stringify([...applied].sort())
      )
        await statusShown(page, step);
      applied = step;
    }
  return opened;
}

// @spec("FILT-61")
test.describe("FILT-61, a press toggles within the selection the last waiting press emitted", () => {
  const rows: { steps: Step[]; calls: string[][] }[] = [
    { steps: ["Active", "Inactive"], calls: [[a, i], [a]] },
    { steps: ["Active", "Active"], calls: [[a, i], [i]] },
    {
      steps: ["Active", "Inactive", [i, a], "Active"],
      calls: [[a, i], [a], []],
    },
    {
      steps: ["Active", "Inactive", [a], "Active"],
      calls: [[a, i], [a], []],
    },
    {
      steps: ["Active", "Inactive", [], "Inactive"],
      calls: [[a, i], [a], [i]],
    },
    { steps: ["Active", [i], "Inactive"], calls: [[a, i], [a]] },
    {
      steps: ["Active", "Inactive", [i, a], "reopen", "Inactive"],
      calls: [[a, i], [a], [a]],
    },
    {
      steps: ["Active", "Inactive", "Active", [a], "Inactive"],
      calls: [[a, i], [a], [], [i]],
    },
  ];
  for (const [n, row] of rows.entries())
    test(`row ${n + 1}: ${titled(row.steps)}`, async ({ page }) => {
      const opened = await play(page, row.steps);
      const next = row.calls.map(statusCall);
      await opened.expectCalls(next);
      await opened.at(1000);
      await opened.expectCalls(next, "a call followed the press");
    });
});

// @spec("FILT-62")
test.describe("FILT-62, the boxes show the selection the last waiting press emitted", () => {
  const rows: { steps: Step[]; checked: string[] }[] = [
    { steps: ["Active"], checked: ["Active", "Inactive"] },
    { steps: ["Active", "Inactive", [a, i]], checked: ["Active"] },
    { steps: ["Active", "Inactive", [a]], checked: ["Active"] },
    { steps: ["Active", []], checked: [] },
    {
      steps: ["Active", "Inactive", [i, a], "reopen"],
      checked: ["Active", "Inactive"],
    },
    { steps: ["Active", [i]], checked: ["Active", "Inactive"] },
  ];
  rows.forEach((row, n) =>
    test(`row ${n + 1}: ${titled(row.steps)}`, async ({ page }) => {
      const opened = await play(page, row.steps);
      const shown = async () => {
        for (const name of ["Active", "Inactive"])
          await expect(
            opened.dialog.getByRole("checkbox", { name, exact: true }),
          ).toBeChecked({ checked: row.checked.includes(name) });
      };
      await shown();
      await opened.at(1000);
      await shown();
    }),
  );
});

// Kind's option labels in their order (the test page, FILT-52)
const KINDS = [
  ..."Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa".split(" "),
  "Inactive",
];

// Waits until the dialog shows exactly the checkboxes `names`, in that order
async function shows(dialog: Locator, names: string[]) {
  const boxes = dialog.getByRole("checkbox");
  await expect(boxes).toHaveCount(names.length);
  for (const [index, name] of names.entries())
    await expect(boxes.nth(index)).toHaveAccessibleName(name);
}

// @spec("FILT-52")
test.describe("FILT-52, a categorical filter's dialog shows a find field exactly while it has more than 10 options", () => {
  test("Status's 2 options: none", async ({ page }) => {
    const { dialog } = await openDialog(page, "Status");
    await shows(dialog, ["Active", "Inactive"]);
    await expect(dialog.getByRole("searchbox")).toHaveCount(0);
  });

  for (const row of [
    { title: "Kind's 11 options", address: undefined, boxes: 11 },
    {
      title: "Kind's options k1 to k10 and emptyOption: the option counts",
      address: "/filter-dialog.html?kind10&empty",
      boxes: 11,
    },
  ])
    test(`${row.title}: "Find Kind options", before the first checkbox`, async ({
      page,
    }) => {
      const { dialog } = await openDialog(page, "Kind", row.address);
      await expect(dialog.getByRole("checkbox")).toHaveCount(row.boxes);
      const find = dialog.getByRole("searchbox", {
        name: "Find Kind options",
        exact: true,
      });
      await expect(find).toHaveCount(1);
      const before = await dialog.evaluate((element) => {
        const field = element.querySelector('input[type="search"]');
        const box = element.querySelector('input[type="checkbox"]');
        return (
          field !== null &&
          box !== null &&
          (field.compareDocumentPosition(box) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
            0
        );
      });
      expect(before, "the find field is not before the first checkbox").toBe(
        true,
      );
    });
});

// Every callback argument the page recorded so far, `onfilters` and `onsort` together
const callbacks = (page: Page) =>
  page.evaluate(() => {
    const calls = (window as unknown as DialogWindow).__calls;
    return [...calls.onfilters, ...calls.onsort];
  });

// @spec("FILT-18")
test.describe("FILT-18, typing in a find field narrows the shown options and emits nothing", () => {
  const rows: {
    title: string;
    address?: string;
    steps: (find: Locator, page: Page, dialog: Locator) => Promise<void>;
    shown: string[];
    text?: string;
  }[] = [
    {
      title: 'type "inact"',
      steps: (find) => find.pressSequentially("inact"),
      shown: ["Inactive"],
    },
    {
      title: 'type "ALP"',
      steps: (find) => find.pressSequentially("ALP"),
      shown: ["Alpha"],
    },
    {
      title: 'type "inact", then clear the field',
      steps: async (find, _page, dialog) => {
        await find.pressSequentially("inact");
        await shows(dialog, ["Inactive"]);
        await find.clear();
      },
      shown: KINDS,
    },
    {
      title: 'type "inact", press Escape, press "Filter Kind"',
      steps: async (find, page) => {
        await find.pressSequentially("inact");
        await page.keyboard.press("Escape");
        await expect(
          page.getByRole("dialog"),
          "could not check: Escape did not close the dialog",
        ).toHaveCount(0);
        await page
          .getByRole("button", { name: "Filter Kind", exact: true })
          .click();
        await expect(find).toHaveValue("");
      },
      shown: KINDS,
    },
    {
      title: 'type "xyz"',
      steps: (find) => find.pressSequentially("xyz"),
      shown: [],
      text: "No options match.",
    },
    {
      title: 'with emptyOption, type "EMPT"',
      address: "/filter-dialog.html?empty",
      steps: (find) => find.pressSequentially("EMPT"),
      shown: ["(empty)"],
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page }) => {
      const { dialog, at } = await openDialog(page, "Kind", row.address, {
        kind: { kind: "categorical", selected: ["k1"] },
      });
      const find = dialog.getByLabel("Find Kind options", { exact: true });
      await row.steps(find, page, dialog);
      await at(1000);
      await shows(dialog, row.shown);
      if (row.text === undefined)
        await expect(dialog).not.toContainText("No options match.");
      else await expect(dialog).toContainText(row.text);
      if (row.shown.includes("Alpha"))
        await expect(
          dialog.getByRole("checkbox", { name: "Alpha", exact: true }),
        ).toBeChecked();
      await expect(readOnce(() => callbacks(page))).resolves.toEqual([]);
    });
});

// The English defaults of FILT-47's words, none of which may be left on the page shown with its German words
const ENGLISH = [
  "Name filter",
  "Status filter",
  "Kind filter",
  "Filter Name text",
  "Find Kind options",
  "No options match",
  "(empty)",
  "Press Enter",
  "hidden character",
  "Use at most",
];

// @spec("FILT-47")
test.describe("FILT-47, every fixed word of the filter dialogs comes from a prop", () => {
  const rows: {
    message: string;
    query: string;
    column: string;
    // The given word, where the statement of its row shows it
    shown: (dialog: Locator, page: Page) => Promise<void>;
  }[] = [
    {
      message: "filterDialog",
      query: "",
      column: "Name",
      shown: (dialog) => expect(dialog).toHaveAccessibleName("Filter für Name"),
    },
    {
      message: "filterText",
      query: "",
      column: "Name",
      shown: (_dialog, page) =>
        expect(page.getByLabel("Text für Name", { exact: true })).toHaveCount(
          1,
        ),
    },
    {
      message: "findOptions",
      query: "",
      column: "Kind",
      shown: (_dialog, page) =>
        expect(
          page.getByLabel("Kind durchsuchen", { exact: true }),
        ).toHaveCount(1),
    },
    {
      message: "noOptions",
      query: "",
      column: "Kind",
      shown: async (dialog) => {
        await dialog
          .getByLabel("Kind durchsuchen", { exact: true })
          .pressSequentially("xyz");
        await expect(dialog).toContainText("Keine Option passt.");
      },
    },
    {
      message: "emptyOption",
      query: "&empty",
      column: "Status",
      shown: (dialog) =>
        expect(
          dialog.getByRole("checkbox", { name: "(leer)", exact: true }),
        ).toHaveCount(1),
    },
    {
      message: "pressEnter",
      query: "&enter",
      column: "Name",
      shown: (dialog) =>
        expect(dialog.getByLabel("Text für Name")).toHaveAccessibleDescription(
          "Mit Enter anwenden.",
        ),
    },
    {
      message: "textHiddenCharacter",
      query: "",
      column: "Name",
      shown: async (dialog, page) => {
        const field = dialog.getByLabel("Text für Name");
        await paste(page, field, "a\u0001");
        await expect(field).toHaveAccessibleDescription(
          "Der Text enthält ein verstecktes Zeichen.",
        );
      },
    },
    {
      message: "textTooLong",
      query: "",
      column: "Name",
      shown: async (dialog) => {
        const field = dialog.getByLabel("Text für Name");
        await field.fill("x".repeat(256));
        await expect(field).toHaveAccessibleDescription(
          "Höchstens 255 Zeichen.",
        );
      },
    },
  ];
  for (const row of rows)
    test(`shows the given ${row.message} word`, async ({ page }) => {
      await page.goto(`/filter-dialog.html?words${row.query}`);
      await page
        .getByRole("button", { name: `Filter ${row.column}`, exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog,
        "could not check: the dialog did not open",
      ).toHaveCount(1);
      await row.shown(dialog, page);
      // The whole page but the filter buttons, whose words are FILT-33's
      const markup = await page.locator("main").evaluate((element) => {
        const copy = element.cloneNode(true) as HTMLElement;
        for (const button of copy.querySelectorAll("[popovertarget]"))
          button.remove();
        return copy.outerHTML;
      });
      for (const word of ENGLISH) expect(markup).not.toContain(word);
    });

  // textTooLong's English default, in the runtime's own locale and in de-DE
  const tooLong = async (page: Page, max: number) => {
    const { field } = await openName(page, `/filter-dialog.html?max=${max}`);
    await field.fill("x".repeat(max + 1));
    return field;
  };
  test("textTooLong for 255: Use at most 255 characters.", async ({ page }) => {
    const field = await tooLong(page, 255);
    await expect(field).toHaveAccessibleDescription(
      "Use at most 255 characters.",
    );
  });
  test("textTooLong for 1000: Use at most 1,000 characters.", async ({
    page,
  }) => {
    const field = await tooLong(page, 1000);
    await expect(field).toHaveAccessibleDescription(
      "Use at most 1,000 characters.",
    );
  });
  test.describe("under the locale de-DE", () => {
    test.use({ locale: "de-DE" });
    test("textTooLong for 1000: still Use at most 1,000 characters.", async ({
      page,
    }) => {
      const field = await tooLong(page, 1000);
      await expect(
        page.evaluate(() => (1000).toLocaleString()),
        "could not check: the locale does not group 1000 as 1.000",
      ).resolves.toBe("1.000");
      await expect(field).toHaveAccessibleDescription(
        "Use at most 1,000 characters.",
      );
    });
  });
});

// @spec("FILT-64")
test.describe("FILT-64, a find field that matches no option says so in a status message", () => {
  const rows: { steps: string; typed: string[]; holds: string }[] = [
    { steps: "none", typed: [], holds: "" },
    { steps: 'type "a"', typed: ["a"], holds: "" },
    { steps: 'type "xyz"', typed: ["xyz"], holds: "No options match." },
    {
      steps: 'type "xyz", then clear the field',
      typed: ["xyz", ""],
      holds: "",
    },
  ];
  for (const row of rows)
    test(row.steps, async ({ page }) => {
      const { dialog } = await openDialog(page, "Kind");
      const status = dialog.getByRole("status");
      await expect(status).toHaveCount(1);
      await expect(status).toHaveText("");
      // Marks the element, so the row can tell it is the same one after the steps
      await status.evaluate((element) => {
        element.setAttribute("data-row-mark", "");
      });
      const find = dialog.getByLabel("Find Kind options", { exact: true });
      for (const text of row.typed)
        if (text === "") await find.clear();
        else await find.pressSequentially(text);
      await expect(status).toHaveText(row.holds);
      await expect(status).toHaveAttribute("data-row-mark", "");
    });

  test("Status's dialog, no find field: no element with role status", async ({
    page,
  }) => {
    const { dialog } = await openDialog(page, "Status");
    await expect(dialog.getByRole("checkbox")).toHaveCount(2);
    await expect(dialog.getByRole("status")).toHaveCount(0);
  });
});

// A selected value no option has is a choice of its own, with the value as its words (#1825)
test.describe("a selected value of 2,000 characters without a space, at 320 px wide", () => {
  test.use({ viewport: { width: 320, height: 800 } });
  // By how many px the page, the region and `box` (a badge, a dialog) are wider than they may be: the page and the box
  // than the viewport, the region's box than the viewport and its content than `content`
  const excess = (box: Locator, content: number) =>
    box.evaluate((element, wide) => {
      const { clientWidth, scrollWidth } = document.documentElement;
      const region = document.querySelector('[role="region"]') as Element;
      const past = (el: Element) => {
        const { left, right } = el.getBoundingClientRect();
        return Math.max(
          0,
          Math.ceil(Math.max(right - clientWidth, -left) - 0.5),
        );
      };
      return {
        page: scrollWidth - clientWidth,
        region: past(region),
        content: region.scrollWidth - wide,
        box: past(element),
        inBox: element.scrollWidth - element.clientWidth,
      };
    }, content);
  const none = { page: 0, region: 0, content: 0, box: 0, inBox: 0 };

  test("widens neither the page nor the table in its badge, nor the dialog it is a choice of", async ({
    page,
  }) => {
    const long = "x".repeat(2000);
    await page.goto("/filter-dialog.html");
    const region = page.getByRole("region", { name: "Items table" });
    // The page's own width, with a short badge: what the long one is held against
    await setFilters(page, {
      status: { kind: "categorical", selected: ["active"] },
    });
    const short = page.getByRole("button", {
      name: "Clear filter Status: Active",
      exact: true,
    });
    await expect(short).toHaveCount(1);
    const content = await region.evaluate((element) => element.scrollWidth);
    await expect
      .poll(
        () => excess(short, content),
        "could not check: the page is too wide without the long value",
      )
      .toEqual(none);

    await setFilters(page, {
      status: { kind: "categorical", selected: [long] },
    });
    await expect(
      page.getByRole("alert"),
      "the invalid-input alert stands in the table's place",
    ).toHaveCount(0);
    const badge = page.getByRole("button", {
      name: `Clear filter Status: ${long}`,
      exact: true,
    });
    await expect(badge).toHaveCount(1);
    await expect.poll(() => excess(badge, content)).toEqual(none);

    const dialog = await openBy(
      page.getByRole("button", { name: "Filter Status", exact: true }),
    );
    await expect(
      dialog.getByRole("checkbox", { name: long, exact: true }),
    ).toBeChecked();
    await expect.poll(() => excess(dialog, content)).toEqual(none);
  });
});
