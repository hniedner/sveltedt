// PRD section 4.3, 2.4.11: the walk in the 320 view (320 by 256 at factor 4) under the 48 px bar, the header asserted
// not sticky (B14's 30 % rule)
import { test } from "@playwright/test";
import {
  BAR,
  NARROW,
  expectNotStuck,
  startWalk,
  walk,
  walkRows,
} from "./focus-walk.ts";

const ROWS = walkRows();

// @spec("STK-08")
test.describe("STK-08, a control that receives keyboard focus is not left hidden by the bar, the stuck header or a sticky column", () => {
  test.describe.configure({ timeout: 30_000 + ROWS * 2_000 });
  test.use(NARROW);

  test(`the 320 view, the header not sticky: the walk of ${ROWS} rows`, async ({
    page,
    browserName,
  }) => {
    await startWalk(page, BAR, ROWS);
    await expectNotStuck(page);
    await walk(page, browserName, ROWS);
  });
});
