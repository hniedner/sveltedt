import type { Component } from "svelte";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createServer } from "vite";

// The body Svelte's server renderer writes for a fixture under test/, in the simulated-DOM test that hydrates it. That
// test compiles components for the client, so the server build comes from a second Vite server with the same Svelte
// plugin and svelte.config.js; it renders through that build's own copy of svelte/server.
export async function serverBody(
  fixture: string,
  props: Record<string, unknown> = {},
): Promise<string> {
  const server = await createServer({
    configFile: false,
    // Vitest runs from the project root
    root: process.cwd(),
    logLevel: "silent",
    plugins: [svelte()],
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
