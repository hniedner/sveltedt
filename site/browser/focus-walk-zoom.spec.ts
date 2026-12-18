// PRD section 4.3, 2.4.11: the walk in the zoom view (640 by 400 at factor 2) under the 48 px bar. The header's state
// is read, not set: the read applies the stuck header's rule while the header sticks (B14's 30 % rule decides), and
// the test records which state it found; STK-04's rows (sticky.spec.ts) assert which state each view gets
// Its inline check cannot fail in this view: the browser's own focus scroll already brings each control clear of
// the sticky cells (it passes with the component's sideways scroll removed, 2026-12-18); the 320 walk and
// sticky-focus.spec.ts's inline-only walk carry that proof, this walk the block one
import { test } from "@playwright/test";
import { BAR, ZOOM, stuck, startWalk, walk, SHORT_WALK } from "./focus-walk.ts";

test.describe("PRD section 4.3, 2.4.11 Focus not obscured: no focused control is fully under the bar, the sticky header or a sticky column", () => {
  test.describe.configure({ timeout: 30_000 + SHORT_WALK * 2_000 });
  test.use(ZOOM);

  test(`the zoom view, the header's state read: the walk of ${SHORT_WALK} rows`, async ({
    page,
    browserName,
  }, testInfo) => {
    await startWalk(page, BAR, SHORT_WALK);
    testInfo.annotations.push({
      type: "header",
      description: (await stuck(page)) ? "sticky" : "not sticky",
    });
    await walk(page, browserName, SHORT_WALK);
  });
});
