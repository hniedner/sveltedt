// What the scripts that take pictures of the built site share (readme-screenshot.ts, gallery-previews.ts): site/dist
// served on 127.0.0.1 at a free port and Playwright's Chromium, both closed when `take` ends; a failure is written as
// "<name>: <error>" with exit code 3 (docs/engineering/gates.md, G1: could not serve, open or write).
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { siteServer } from "../site/server.ts";
import { HERE } from "./gate-step.ts";
import { CANNOT } from "./pinned.ts";

export const ROOT = join(HERE, "..");

export function siteShots(
  name: string,
  take: (browser: Browser, origin: string) => Promise<void>,
): void {
  const run = async () => {
    const server = siteServer(join(ROOT, "site/dist"));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch();
      await take(browser, `http://127.0.0.1:${String(port)}`);
    } finally {
      await browser?.close();
      server.close();
    }
  };
  run().catch((error: unknown) => {
    process.stderr.write(`${name}: ${String(error)}\n`);
    process.exitCode = CANNOT;
  });
}
