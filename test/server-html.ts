import type { Component } from "svelte";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createServer } from "vite";

// The body Svelte's server renderer writes for a fixture under test/, in the simulated-DOM test that hydrates it. That
// test compiles components for the client, so the server build comes from a second Vite server with the same Svelte
// plugin and svelte.config.js; it renders through that build's own copy of svelte/server. In the async unit run
// (vitest.async.config.ts sets SVELTEDT_ASYNC) it compiles with `experimental.async` too, so a hydration test pairs the
// two compiles as an adopter's build does. `conditions` replaces the server build's resolve conditions, with this
// package's one dependency, esm-env, bundled under them as an adopter's bundler does (a Cloudflare Workers build
// resolves `browser` on the server)
export async function serverBody(
  fixture: string,
  props: Record<string, unknown> = {},
  conditions?: string[],
): Promise<string> {
  const server = await createServer({
    configFile: false,
    // Vitest runs from the project root
    root: process.cwd(),
    logLevel: "silent",
    plugins: [
      process.env.SVELTEDT_ASYNC === "1"
        ? svelte({
            configFile: false,
            compilerOptions: { runes: true, experimental: { async: true } },
          })
        : svelte(),
    ],
    // Its own cache of pre-bundled dependencies: bundled under other conditions, they would replace the ones a server
    // of another test file is loading at the same time, which Vite then refuses as outdated (measured)
    ...(conditions && {
      cacheDir: "node_modules/.vite-conditions",
      ssr: { noExternal: ["esm-env"], resolve: { conditions } },
    }),
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { render } = (await server.ssrLoadModule(
      "svelte/server",
    )) as typeof import("svelte/server");
    const { default: component } = (await server.ssrLoadModule(
      `/test/${fixture}`,
    )) as { default: Component<Record<string, unknown>> };
    return render(component, { props }).body;
  } finally {
    await server.close();
  }
}

// Puts a server body into `target` as a browser gets the page: parsed inside a body, so that its leading comment, one of
// Svelte's hydration marks, lands in the body and not before it. The one file that may parse markup (PRD-S2 keeps raw
// HTML out of what a consumer runs; no file under test/ is published).
export function plant(target: HTMLElement, body: string): void {
  const page = new DOMParser().parseFromString(
    `<!doctype html><body>${body}`,
    "text/html",
  );
  target.append(...page.body.childNodes);
}
