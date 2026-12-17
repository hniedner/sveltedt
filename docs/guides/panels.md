# A button that opens a panel

The table keeps no open state for its `panels` snippet and moves no focus for it: the application does both. The test
site's panels page (`/panels.html`, its source in [site/src/PanelsPage.svelte](../../site/src/PanelsPage.svelte)) shows
one way, proved by keyboard in Chromium, Firefox and WebKit (`spec/site.md`, section 9):

- the button in the `actions` snippet is a plain `<button type="button">` with `aria-expanded` (`"true"` while the
  panel shows) and `aria-controls` naming the panel's `id`, as the WAI-ARIA disclosure pattern describes; Enter and
  Space press it, and focus stays on it;
- the panel in the `panels` snippet is a block element, so it takes the table's width, and it stays in the document
  with the `hidden` attribute while closed, so `aria-controls` always names an element;
- a control inside the panel that closes it moves focus back to the button: without it, focus does not return to the
  button, and where it goes differs by browser.

The page, as the test site runs it:

<!-- quick start: site/src/PanelsPage.svelte -->

```svelte
<script lang="ts">
  import { DataTable, type DataTableColumn } from "@coding_doc/sveltedt";

  // The panels page: a button in the `actions` snippet opens and closes a panel in the `panels` snippet, as the
  // WAI-ARIA disclosure pattern describes. The table keeps no open state and moves no focus, so this page does both:
  // the panel stays in the document, hidden while closed, so `aria-controls` always names it, and its "Close" button
  // puts focus back on the button that opened it.
  interface Item {
    id: string;
    name: string;
  }
  const rows: Item[] = Array.from({ length: 3 }, (_, index) => ({
    id: `r${index + 1}`,
    name: `Item ${index + 1}`,
  }));
  const columns: DataTableColumn<Item>[] = [
    { id: "name", label: "Name", value: ({ row }) => row.name },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
  let open = $state(false);
  let toggle = $state<HTMLButtonElement>();
  const close = (): void => {
    open = false;
    toggle?.focus();
  };
</script>

{#snippet actions()}<button
    type="button"
    bind:this={toggle}
    aria-expanded={open}
    aria-controls="advanced-search"
    onclick={() => (open = !open)}
  >
    Advanced search
  </button>{/snippet}

{#snippet panels()}<div
    id="advanced-search"
    role="group"
    aria-label="Advanced search"
    hidden={!open}
  >
    <p>The application's own search fields go here.</p>
    <button type="button" onclick={close}>Close</button>
  </div>{/snippet}

<main>
  <h1>Panels</h1>
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    {actions}
    {panels}
  />
</main>
```
