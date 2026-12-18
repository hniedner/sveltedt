// PRD section 4.3, 2.4.11: the walk at 1280 by 800 with dir=rtl on the page's html element, under the 48 px bar, the
// header asserted sticky
// Its inline check cannot fail at this width: the browser's own focus scroll already brings each control clear of
// the sticky cells (it passes with the component's sideways scroll removed, 2026-12-18); the 320 walk and
// sticky-focus.spec.ts's inline-only walk carry that proof, this walk the block one
import { test } from "@playwright/test";
import {
  BAR,
  VIEW,
  expectStuck,
  startWalk,
  walk,
  walkRows,
} from "./focus-walk.ts";

const ROWS = walkRows();

// @spec("STK-08")
test.describe("STK-08, a control that receives keyboard focus is not left hidden by the bar, the stuck header or a sticky column", () => {
  test.describe.configure({ timeout: 30_000 + ROWS * 2_000 });
  test.use({ viewport: VIEW });

  test(`1280 by 800, dir=rtl on the page's html element, the header sticky: the walk of ${ROWS} rows`, async ({
    page,
    browserName,
  }) => {
    await startWalk(page, `${BAR}&rtl`, ROWS);
    await expectStuck(page);
    await walk(page, browserName, ROWS, { rtl: true });
  });
});
