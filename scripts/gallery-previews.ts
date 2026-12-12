// gallery-previews: the gallery entry page's previews (spec/site.md, section 14, "the previews"), taken from the built
// gallery so they can be redone whenever an example changes how it looks (issue #871). Build the site first, then run:
//   pnpm site:build && node scripts/gallery-previews.ts
// It serves site/dist on 127.0.0.1 at a free port, opens each example page in Playwright's Chromium in the light and
// the dark scheme, and writes the window's full width from just above the example (its card, or the table where it
// has none: the toolbar, the header and the first rows) to site/gallery/previews/<page>-<scheme>.png. The window, the
// clip, the data (the static data mode's fixed rows) and the motion setting are fixed, and the fonts are loaded before
// each picture.
// Exit codes (docs/engineering/gates.md, G1): 0 written, 3 could not serve, open or write.
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { siteServer } from "../site/server.ts";
import { HERE } from "./gate-step.ts";
import { CANNOT } from "./pinned.ts";

const ROOT = join(HERE, "..");
const OUT = join(ROOT, "site/gallery/previews");
const PAGES = ["staff", "plain", "tailwind", "shadcn", "daisyui", "bootstrap"];
// The size IndexPage.svelte gives each preview's width and height; the window is as wide as a preview
const WIDTH = 800;
const HEIGHT = 400;
const PAD = 16;

async function main(): Promise<void> {
  const server = siteServer(join(ROOT, "site/dist"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch();
    for (const scheme of ["light", "dark"] as const)
      for (const name of PAGES) {
        const page = await browser.newPage({
          viewport: { width: WIDTH, height: 900 },
          deviceScaleFactor: 1,
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.goto(
          `http://127.0.0.1:${String(port)}/gallery/${name}.html`,
        );
        await page.locator(".sdt tbody tr").nth(9).waitFor();
        await page
          .locator('nav.sdt-pager button[aria-current="page"]')
          .waitFor();
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await page.mouse.move(0, 0);
        // boundingBox() measures in the viewport and the clip is in the page: they agree only at the top
        await page.evaluate(() => {
          window.scrollTo(0, 0);
        });
        // The child of main that holds the table: the example's card, or the table's root
        const example = await page
          .locator("main > *")
          .filter({ has: page.locator(".sdt") })
          .or(page.locator("main > .sdt"))
          .first()
          .boundingBox();
        if (!example) throw new Error(`${name}: the table is not shown`);
        const path = join(OUT, `${name}-${scheme}.png`);
        await page.screenshot({
          path,
          animations: "disabled",
          caret: "hide",
          clip: {
            x: 0,
            y: Math.max(0, example.y - PAD),
            width: WIDTH,
            height: HEIGHT,
          },
        });
        await page.close();
        process.stdout.write(`Wrote ${path}\n`);
      }
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`gallery-previews: ${String(error)}\n`);
  process.exitCode = CANNOT;
});
