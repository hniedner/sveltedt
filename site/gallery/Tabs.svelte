<script lang="ts">
  // The tabs pattern of the ARIA Authoring Practices with automatic activation (spec/site.md, section 14): the selected
  // tab alone is in the tab sequence; the arrows, Home and End select and focus a tab; each panel shows its text as
  // text and is focusable, since it holds no focusable element. A highlighted tab (highlight.ts) also has its tokens,
  // each shown as text, in a span with its class (a line break has none).
  interface Tab {
    readonly id: string;
    readonly label: string;
    readonly text: string;
    readonly tokens?: readonly (readonly [string, string?])[];
  }

  // `labelledby`: the id of the visible heading that names the tab list
  const { labelledby, tabs }: { labelledby: string; tabs: readonly Tab[] } =
    $props();

  let selected = $state(0);
  const buttons: HTMLButtonElement[] = [];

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
    <!-- No space between the tags: Prettier breaks lines inside a tag only, where they are not text -->
    <pre
      class="code">{#if tab.tokens}{#each tab.tokens as [text, name], t (t)}{#if name}<span
              class={name}>{text}</span
            >{:else}{text}{/if}{/each}{:else}{tab.text}{/if}</pre>
  </div>
{/each}
