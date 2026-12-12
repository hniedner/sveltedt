// gallery-previews: the gallery entry page's previews (spec/site.md, section 14, "the previews"), taken from the built
// gallery so they can be redone whenever an example changes how it looks (issue #871). Build the site first, then run:
//   pnpm site:build && node scripts/gallery-previews.ts
// It serves site/dist on 127.0.0.1 at a free port, opens each example page in Playwright's Chromium in the light and
// the dark scheme, and writes the table's root (its toolbar, header and first rows) to
// site/gallery/previews/<page>-<scheme>.png. Through the CSSOM, which the policy allows, the root gets one size, the
// same inset and its own surface as background on every page, and the rows that would be cut by its lower edge are
// hidden, so every preview is framed alike and shows whole rows only. The window, the data (the static data mode's
// fixed rows) and the motion setting are fixed, and the fonts are loaded before each picture.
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
// A preview's size, the one IndexPage.svelte gives its width and height, and the inset around the table
const WIDTH = 760;
const HEIGHT = WIDTH / 2;
const PAD = 20;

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
          viewport: { width: 1000, height: 900 },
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
        // The table's root at one size, inset and on its surface; the rows whose lower edge falls past the inset
        // hidden, all measured before any is hidden, so a hidden row cannot pull a later one up into the picture
        const box = await page.evaluate(
          ([width, height, pad]) => {
            const root = document.querySelector<HTMLElement>(".sdt");
            if (root === null) throw new Error("the table is not shown");
            for (const [name, value] of [
              ["box-sizing", "border-box"],
              ["inline-size", `${String(width)}px`],
              ["block-size", `${String(height)}px`],
              ["padding", `${String(pad)}px`],
              ["overflow", "hidden"],
              ["background", "var(--sdt-surface)"],
            ])
              root.style.setProperty(name, value);
            const bottom = root.getBoundingClientRect().bottom - pad;
            const cut = [
              ...document.querySelectorAll<HTMLElement>(".sdt tbody tr"),
            ].filter((row) => row.getBoundingClientRect().bottom > bottom);
            for (const row of cut) row.style.setProperty("display", "none");
            const { x, y } = root.getBoundingClientRect();
            return { x, y };
          },
          [WIDTH, HEIGHT, PAD],
        );
        const path = join(OUT, `${name}-${scheme}.png`);
        await page.screenshot({
          path,
          animations: "disabled",
          caret: "hide",
          clip: {
            x: box.x,
            y: box.y,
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
