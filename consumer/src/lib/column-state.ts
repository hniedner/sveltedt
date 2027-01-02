// The column state the column-state page keeps on its server: `read` builds it from a stored value, and `saver` posts
// each change the user makes. A stored value outlives your releases and the table shows its invalid-input alert for a
// state of the wrong shape, so `read` takes each field only where it has its type; ids that name no column are kept,
// as the table ignores them, but for `__proto__`, which SvelteKit refuses to write into a page.
import type { DataTableColumnState } from "@coding_doc/sveltedt";

// At most as many ids as a table of yours has columns
const MAX = 100;
const ids = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((id) => typeof id === "string")
    ? value
    : undefined;

export function read(stored: unknown): DataTableColumnState {
  const { hidden, order, widths } =
    typeof stored === "object" && stored !== null
      ? (stored as Record<string, unknown>)
      : {};
  return {
    // The table adds a hidden column's id at the end, so the last ones are of today's columns
    hidden: ids(hidden)?.slice(-MAX) ?? [],
    order: ids(order)?.slice(0, MAX) ?? null,
    // Always given, so the columns stay resizable for a first visit and for a state saved before they were. The last
    // ones where there are more, as a table whose columns were replaced over time keeps the widths of the old ones
    widths:
      typeof widths === "object" && widths !== null && !Array.isArray(widths)
        ? Object.fromEntries(
            Object.entries(widths)
              .slice(-MAX)
              .filter(
                ([id, width]) => id !== "__proto__" && Number.isFinite(width),
              ),
          )
        : {},
  };
}

// How long a save may take, in milliseconds, before the next one is sent. Yours to choose: well above your slowest
// save. Giving up does not stop the server: a save it stores late can overwrite the newer one
const WAIT = 30_000;

// Posts each state it is given, one request at a time: a state given while one is on its way waits, and a later one
// replaces it, so a held key or a quick series of changes sends the first and the last. `keepalive` lets the post on
// its way finish when the user leaves the page; a state still waiting is lost. A failed post is logged; the page keeps
// showing the state. `stop` drops the state that waits and saves none after it, for when the page's user changes: call it
// before the sign-in or the sign-out is sent, or the state would be saved for the next. A post that has no answer after
// `WAIT` counts as failed, or it would hold back every later one.
export function saver(): {
  save: (state: DataTableColumnState) => void;
  stop: () => void;
} {
  let sending = false;
  let stopped = false;
  let waiting: DataTableColumnState | undefined;
  async function post(state: DataTableColumnState): Promise<void> {
    sending = true;
    try {
      const answer = await fetch("/column-state/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(state),
        keepalive: true,
        signal: AbortSignal.timeout(WAIT),
      });
      if (!answer.ok)
        console.error(`The column state was not saved: ${answer.status}.`);
    } catch (error) {
      console.error("The column state was not saved.", error);
    }
    sending = false;
    const next = waiting;
    waiting = undefined;
    if (next) void post(next);
  }
  return {
    save: (state) => {
      if (stopped) return;
      if (sending) waiting = state;
      else void post(state);
    },
    stop: () => {
      stopped = true;
      waiting = undefined;
    },
  };
}
