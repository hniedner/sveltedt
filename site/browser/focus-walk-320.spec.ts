// PRD section 4.3, 2.4.11: the walk in the 320 view (320 by 256 at factor 4) under the 48 px bar, the header asserted
// not sticky (B14's 30 % rule)
import { test } from "@playwright/test";
import {
  BAR,
  NARROW,
  expectNotStuck,
  startWalk,
  walk,
  SHORT_WALK,
} from "./focus-walk.ts";

test.describe("PRD section 4.3, 2.4.11 Focus not obscured: no focused control is fully under the bar, the sticky header or a sticky column", () => {
  test.describe.configure({ timeout: 30_000 + SHORT_WALK * 2_000 });
  test.use(NARROW);

  test(`the 320 view, the header not sticky: the walk of ${SHORT_WALK} rows`, async ({
    page,
    browserName,
  }) => {
    await startWalk(page, BAR, SHORT_WALK);
    await expectNotStuck(page);
    await walk(page, browserName, SHORT_WALK);
  });
});
