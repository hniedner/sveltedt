<script lang="ts">
  // The tabs pattern of the ARIA Authoring Practices with automatic activation (spec/site.md, section 14): the selected
  // tab alone is in the tab sequence; the arrows, Home and End select and focus a tab. Each panel, focusable as the
  // scroller of its text, holds "Copy" and its status above the text, shown as text in a pre; a highlighted tab
  // (highlight.ts, exchange.ts) has tokens, each shown as text in a span with its class (a line break has none), its
  // text theirs joined. A hidden panel holds its text plain: a 1000-row response is some 30,000 spans, which would
  // slow every exchange behind a tab nobody looks at (MEASURED: a sort 2.5x slower).
  import { tick } from "svelte";

  type Tab = { readonly id: string; readonly label: string } & (
    | { readonly text: string }
    | { readonly tokens: readonly (readonly [string, string?])[] }
  );

  // `labelledby`: the id of the visible heading that names the tab list
  const { labelledby, tabs }: { labelledby: string; tabs: readonly Tab[] } =
    $props();

  let selected = $state(0);
  const buttons: HTMLButtonElement[] = [];

  const textOf = (tab: Tab) =>
    "text" in tab ? tab.text : tab.tokens.map(([text]) => text).join("");

  // Each panel's status. A press empties every panel's, so only the newest result shows, and draws that before the
  // result, so a second "Copied" is announced again; one timer empties it 3 s after
  const statuses: Record<string, string> = $state({});
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(timer));

  async function copy(tab: Tab): Promise<void> {
    clearTimeout(timer);
    for (const id of Object.keys(statuses)) statuses[id] = "";
    const text = textOf(tab);
    await tick();
    let said = "Copied";
    try {
      // A missing navigator.clipboard (an insecure origin) throws here, as a refused write rejects
      await navigator.clipboard.writeText(text);
    } catch {
      said = "Copy failed: the browser refused the clipboard";
    }
    // A press made while this one waited may have armed the timer meanwhile
    clearTimeout(timer);
    statuses[tab.id] = said;
    timer = setTimeout(() => (statuses[tab.id] = ""), 3000);
  }

  function onkeydown(event: KeyboardEvent): void {
    // A key held with a modifier is the browser's or the system's (Alt+Left goes back)
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const last = tabs.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: selected === last ? 0 : selected + 1,
      ArrowLeft: selected === 0 ? last : selected - 1,
      Home: 0,
      End: last,
    };
    // Own keys only: an inherited name such as "toString" is no move
    if (!Object.hasOwn(moves, event.key)) return;
    const next = moves[event.key] ?? 0;
    event.preventDefault();
    selected = next;
    buttons[next]?.focus();
  }
</script>

<div class="tablist" role="tablist" aria-labelledby={labelledby}>
  {#each tabs as tab, i (tab.id)}
    <button
      bind:this={buttons[i]}
      id="tab-{tab.id}"
      type="button"
      role="tab"
      aria-selected={i === selected}
      aria-controls="panel-{tab.id}"
      tabindex={i === selected ? 0 : -1}
      onclick={() => (selected = i)}
      {onkeydown}
    >
      {tab.label}
    </button>
  {/each}
</div>
{#each tabs as tab, i (tab.id)}
  <div
    class="tabpanel"
    id="panel-{tab.id}"
    role="tabpanel"
    aria-labelledby="tab-{tab.id}"
    tabindex="0"
    hidden={i !== selected}
  >
    <div class="copy code">
      <button type="button" onclick={() => copy(tab)}>Copy</button>
      <span role="status">{statuses[tab.id] ?? ""}</span>
    </div>
    <!-- No space between the tags: Prettier breaks lines inside a tag only, where they are not text -->
    <pre
      class="code">{#if "tokens" in tab && i === selected}{#each tab.tokens as [text, name], t (t)}{#if name}<span
              class={name}>{text}</span
            >{:else}{text}{/if}{/each}{:else}{textOf(tab)}{/if}</pre>
  </div>
{/each}
