import { render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Probe from "../../../test/LocalSourceProbe.svelte";
import type { ProbeHandoff, ProbeRow } from "../../../test/local-probe.ts";
import { createLocalSource, type LocalSource } from "./index.ts";
import { isQueryRefusal } from "./query.ts";

let now = 0;
beforeEach(() => {
  now = 1_000_000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

const R = (): ProbeRow[] =>
  Array.from({ length: 200 }, (_, i) => ({ id: `r${i}` }));

// The source under test is made in the probe's script, as a component makes one; its rows are the ones the
// probe's own source shows, so `setRows` gives it new ones
function mount(maxTime = 500) {
  // `step`: what each row the search reads takes; `maxTime`: what the option would give if read now
  const clock = { step: 0, maxTime };
  const onerror = vi.fn<(error: unknown) => void>();
  let made: LocalSource<ProbeRow> | undefined;
  const view = render(Probe, {
    initial: R(),
    options: {
      query: { limit: 200 },
      oncreate: (outer: LocalSource<ProbeRow>) => {
        made = createLocalSource<ProbeRow>({
          rows: () => outer.table.rows,
          columns: {
            id: {},
            amber: {
              value: ({ row }) => {
                now += clock.step;
                return row.id;
              },
            },
          },
          locale: "en",
          query: { limit: 10 },
          onerror,
          get maxTime() {
            return clock.maxTime;
          },
        });
      },
    },
  });
  const probe = view.component as unknown as ProbeHandoff;
  return { clock, onerror, probe, source: made! };
}

const expectStop = (error: unknown): void => {
  expect(error).toBeInstanceOf(Error);
  expect(isQueryRefusal(error)).toBe(false);
  expect((error as Error).message).toContain("amber");
  expect((error as Error).message).toContain("maxTime");
};
const searched = { limit: 10, search: "r1" };

describe("createLocalSource with maxTime", () => {
  it("reports a stopped query once, holds it with no rows, and answers it over new rows", async () => {
    const { clock, onerror, probe, source } = mount();
    clock.step = 10;
    source.query = searched;
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    expectStop(onerror.mock.calls[0]?.[0]);
    expect(source.query).toMatchObject(searched);
    expect(source.table.status).toBe("failed");
    expect(source.table.rows).toEqual([]);
    expect(source.pager).toBeUndefined();

    clock.step = 0;
    probe.setRows(R());
    await tick();
    expect(source.table.status).toBe("ready");
    expect(source.pager?.total).toBe(111);
    expect(onerror).toHaveBeenCalledTimes(1);
  });

  it("limits the query over new rows as it was told at creation", async () => {
    const { clock, onerror, probe, source } = mount();
    source.query = searched;
    await tick();
    expect(source.pager?.total).toBe(111);
    clock.maxTime = Infinity;
    clock.step = 10;
    probe.setRows(R());
    await tick();
    expect(onerror).toHaveBeenCalledTimes(1);
    expectStop(onerror.mock.calls[0]?.[0]);
    expect(source.table.status).toBe("failed");
  });

  it("reports a maxTime that is no time at creation", () => {
    const { onerror, source } = mount(0);
    expect(onerror).toHaveBeenCalledTimes(1);
    expect((onerror.mock.calls[0]?.[0] as Error).message).toContain("maxTime");
    expect(source.table.status).toBe("failed");
  });
});
