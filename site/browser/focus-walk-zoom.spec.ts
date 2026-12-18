// PRD section 4.3, 2.4.11: the walk in the zoom view (640 by 400 at factor 2) under the 48 px bar. The header's state
// is read, not set: the read applies the stuck header's rule while the header sticks (B14's 30 % rule decides), and
// the test records which state it found
import { test } from "@playwright/test";
import { BAR, ZOOM, stuck, startWalk, walk, walkRows } from "./focus-walk.ts";

const ROWS = walkRows();

// @spec("STK-08")
test.describe("STK-08, a control that receives keyboard focus is not left hidden by the bar, the stuck header or a sticky column", () => {
  test.describe.configure({ timeout: 30_000 + ROWS * 2_000 });
  test.use(ZOOM);

  test(`the zoom view, the header's state read: the walk of ${ROWS} rows`, async ({
    page,
    browserName,
  }, testInfo) => {
    await startWalk(page, BAR, ROWS);
    testInfo.annotations.push({
      type: "header",
      description: (await stuck(page)) ? "sticky" : "not sticky",
    });
    await walk(page, browserName, ROWS);
  });
});
