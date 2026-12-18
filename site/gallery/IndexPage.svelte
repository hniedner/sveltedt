<script lang="ts">
  // The entry page (spec/site.md, section 14): one tile per example, its preview in the scheme in effect, the name of
  // its styling stack and a line on how it is styled; the whole tile is the link
  import SchemeSwitch from "./SchemeSwitch.svelte";

  // The previews (scripts/gallery-previews.ts writes them), as the files Vite bundles
  const previews: Record<string, string> = import.meta.glob(
    "./previews/*.png",
    { eager: true, import: "default", query: "?url" },
  );

  const examples = [
    {
      page: "staff",
      name: "SvelteDT stylesheet",
      line: "The package's own stylesheet with its example token set.",
    },
    {
      page: "plain",
      name: "Plain CSS",
      line: "One plain stylesheet sets the tokens and styles the public classes.",
    },
    {
      page: "tailwind",
      name: "Tailwind 4",
      line: "Tailwind's palette as the tokens, utilities through the class hooks.",
    },
    {
      page: "shadcn",
      name: "shadcn-svelte",
      line: "shadcn-svelte's Neutral theme mapped onto the tokens.",
    },
    {
      page: "daisyui",
      name: "daisyUI",
      line: "daisyUI's light and dark themes mapped onto the tokens.",
    },
    {
      page: "bootstrap",
      name: "Bootstrap 5.3",
      line: "Bootstrap's light and dark colour modes mapped onto the tokens.",
    },
  ];
</script>

<main>
  <SchemeSwitch />
  <h1>SvelteDT examples</h1>
  <p>
    The same server-driven table of 50,000 rows, styled six ways. Each example
    shows its component and the server handler that answers it; every example
    but the first shows its stylesheet too.
  </p>
  <p><a href="docs/index.html">Documentation</a></p>
  <nav aria-label="Examples">
    <ul class="tiles">
      {#each examples as { page, name, line } (page)}
        <li>
          <a class="tile" href="{page}.html">
            {#each ["light", "dark"] as scheme (scheme)}
              <img
                class="preview preview-{scheme}"
                src={previews[`./previews/${page}-${scheme}.png`]}
                alt="The staff table styled with {name}, {scheme} scheme"
                width="760"
                height="380"
              />
            {/each}
            <span class="tile-name">{name}</span>
            <span class="tile-line">{line}</span>
          </a>
        </li>
      {/each}
    </ul>
  </nav>
  <p>
    <a href="https://github.com/hniedner/sveltedt">SvelteDT on GitHub</a>
  </p>
</main>
