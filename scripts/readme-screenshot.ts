// readme-screenshot: the README's image of the table, taken from the built test site so it can be redone at each
// release (issue #445). Build the site first, then run it:
//   pnpm site:build && node scripts/readme-screenshot.ts
// It serves site/dist on 127.0.0.1 at a free port, opens the local page in Playwright's Chromium, sorts the Amount
// column so the sort mark shows, frames the table without the page's heading, and writes the table and its pager to
// docs/images/table.png. Exit codes (docs/engineering/gates.md, G1): 0 written, 3 could not serve, open or write.
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { siteServer } from "../site/server.ts";
import { HERE } from "./gate-step.ts";
import { CANNOT } from "./pinned.ts";

const ROOT = join(HERE, "..");
const OUT = join(ROOT, "docs/images/table.png");

async function main(): Promise<void> {
  const server = siteServer(join(ROOT, "site/dist"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({
      viewport: { width: 760, height: 900 },
      deviceScaleFactor: 2,
      colorScheme: "light",
    });
    await page.goto(`http://127.0.0.1:${String(port)}/local.html`);
    await page.getByRole("button", { name: /^Amount/ }).click();
    await page.getByRole("button", { name: /^Amount/ }).click();
    await page.locator("th[aria-sort='descending']").waitFor();
    await page.mouse.move(0, 0);
    // The page's own frame only: its heading goes and the body gets a margin, through the CSSOM, which the site's
    // policy allows; the table and the pager are as the site renders them
    await page.evaluate(() => {
      document.querySelector("h1")?.style.setProperty("display", "none");
      document.body.style.setProperty("margin", "16px");
      // boundingBox() measures in the viewport and the clip is in the page: they agree only at the top
      window.scrollTo(0, 0);
    });
    const table = await page.locator(".sdt").boundingBox();
    const pager = await page.locator(".sdt-pager").boundingBox();
    if (!table || !pager)
      throw new Error("the table or its pager is not shown");
    const pad = 12;
    const x = Math.max(0, Math.min(table.x, pager.x) - pad);
    const y = Math.max(0, table.y - pad);
    await page.screenshot({
      path: OUT,
      clip: {
        x,
        y,
        width: Math.max(table.x + table.width, pager.x + pager.width) + pad - x,
        height: pager.y + pager.height + pad - y,
      },
    });
    process.stdout.write(`Wrote ${OUT}\n`);
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`readme-screenshot: ${String(error)}\n`);
  process.exitCode = CANNOT;
});
