// How long a query may take (`maxTime`). A query runs without a pause, so texts someone stored to be slow would hold a
// server for minutes: a sort of 10,000 of 250 characters took more than two (Node 26, 2026-12-27)
import { named } from "../client-text.ts";
import { refuse } from "./refusals.ts";

// Called at each step of the work on a column: a row read or tested, two texts compared. The clock is read once the
// steps since its last reading weigh 16, as a comparison of two short texts takes less time than reading it
export type Look = (id: () => string, weight?: number) => void;

// On a server, and in a web worker, 10 s and a tenth of a ms a row: held to a quarter of one processor, no ordinary table
// tried took half of it (10,000 to 200,000 rows, 100 MB of articles; Node 26, 2026-12-29). In a browser a slow phone may
// take longer still, and only its own user waits
const usual = (rows: number): number =>
  typeof window === "undefined" ? 10_000 + Math.ceil(rows / 10) : Infinity;

// The look of one query, whose time begins here
export function watch(rows: number, maxTime = usual(rows)): Look {
  // No limit, no look: in Chromium the clock took half the time of a search (10,000 rows by 8 columns, 2026-12-30)
  if (maxTime === Infinity) return () => {};
  const end = performance.now() + maxTime;
  let steps = 0;
  return (id, weight = 16) => {
    steps += weight;
    if (steps < 16) return;
    steps = 0;
    if (performance.now() > end)
      refuse(
        `The query passed ${maxTime} ms at the column id ${named(id())}; let sortValue and filterValue read less ` +
          "of long texts, or set maxTime.",
      );
  };
}
