<script lang="ts">
  import {
    PageSize,
    Pagination,
    type PaginationMessages,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser pager tests (spec/table.md section 8): one Pagination. It never pages by itself: a
  // test passes the consumer's steps (offset, limit, total, sizes, messages, mounted) through window.__pager.set and
  // reads every onpage and onsize call from window.__pages and window.__sizes. ?long puts 2000 px above and below the
  // pager and leaves it unmounted until a test sets mounted (PAGE-33, as FOOT-03); ?unmounted only leaves it unmounted
  // (PAGE-03); ?nofocus stops the browser's own focus-on-click, as WebKit on macOS does not give it (A11Y-19);
  // ?part=size renders PageSize alone in place of the pager, from the same steps (section 8's preamble)
  const params = new URLSearchParams(location.search);
  const sizeAlone = params.get("part") === "size";
  if (params.has("nofocus"))
    addEventListener("mousedown", (event) => event.preventDefault(), true);
  const pager = $state<{
    offset: number;
    limit: number;
    total: number;
    sizes: number[];
    messages: Partial<PaginationMessages>;
    mounted: boolean;
  }>({
    offset: 0,
    limit: 10,
    total: 95,
    sizes: [],
    messages: {},
    mounted: !params.has("long") && !params.has("unmounted"),
  });

  const pages: number[] = [];
  const sizes: number[] = [];
  Object.assign(window, {
    __pages: pages,
    __sizes: sizes,
    __pager: {
      set: (next: Partial<typeof pager>): void => {
        for (const key of Object.keys(next))
          if (!(key in pager)) throw new Error(`unknown prop ${key}`);
        Object.assign(pager, next);
      },
    },
  });
  const onpage = (offset: number): void => {
    pages.push(offset);
  };
  const onsize = (size: number): void => {
    sizes.push(size);
  };
</script>

{#snippet view()}
  {#if pager.mounted && sizeAlone}
    <PageSize
      limit={pager.limit}
      sizes={pager.sizes}
      messages={pager.messages}
      {onsize}
    />
  {:else if pager.mounted}
    <Pagination
      offset={pager.offset}
      limit={pager.limit}
      total={pager.total}
      label="Items pages"
      sizes={pager.sizes}
      messages={pager.messages}
      {onpage}
      {onsize}
    />
  {/if}
{/snippet}

<main>
  <h1>Pager</h1>
  {#if params.has("long")}
    <div class="spacer"></div>
    {@render view()}
    <div class="spacer"></div>
  {:else}
    {@render view()}
  {/if}
</main>
