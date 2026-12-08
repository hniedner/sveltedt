<script lang="ts">
  // The tabs pattern of the ARIA Authoring Practices with automatic activation (spec/site.md, section 14): the selected
  // tab alone is in the tab sequence; the arrows, Home and End select and focus a tab; each panel shows its text as
  // text and is focusable, since it holds no focusable element.
  interface Tab {
    readonly id: string;
    readonly label: string;
    readonly text: string;
  }

  // `labelledby`: the id of the visible heading that names the tab list
  const { labelledby, tabs }: { labelledby: string; tabs: readonly Tab[] } =
    $props();

  let selected = $state(0);
  const buttons: HTMLButtonElement[] = [];

  function onkeydown(event: KeyboardEvent): void {
    const last = tabs.length - 1;
    const next = {
      ArrowRight: selected === last ? 0 : selected + 1,
      ArrowLeft: selected === 0 ? last : selected - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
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
    <pre>{tab.text}</pre>
  </div>
{/each}
