<!-- Adapted from ontoprism, frontend/src/lib/components/Pagination.svelte (Apache License 2.0, the owner's own
     project): the nav, the aria-disabled step buttons, the keyed number row and its gaps. -->
<!--
@component
The pager. Its props are {@link PaginationProps}.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { faultLine } from "./faults.js";
  import { handOver } from "./hand-over.svelte.js";
  import { defaultPagerMessages, mergeMessages } from "./messages.js";
  import PageSize from "./PageSize.svelte";
  import { infoLine, pageNumbers, pagerState, validatePager } from "./pager.js";
  import type { PageSizeProps, PaginationProps } from "./types.js";

  const props: PaginationProps = $props();
  const words = $derived(mergeMessages(defaultPagerMessages, props.messages));
  const fault = $derived(validatePager(props));
  // The cause of a fault goes to the developer (PAGE-41), as the table's does (RND-17): once for each change of the
  // derived code, and never on the server
  $effect(() => {
    if (fault !== null) console.error(faultLine(fault));
  });
  const place = $derived(pagerState(props.offset, props.limit, props.total));
  // Read at once, by the hand-over below, so also with a fault, whose numbers may be none
  const items = $derived(
    fault === null ? pageNumbers(place.page - 1, place.pages) : [],
  );
  const sizes = $derived(props.sizes ?? []);
  const info = $derived(infoLine(words, props, props.emptyPage));

  // Focus inside the pager when the next props are about to change it, and the pager's element: a page number the next
  // props remove while it has focus drops focus to the page body, so focus goes to the button of the page the pager
  // stands on, the last page's when none is current (PAGE-45, PRD-A3)
  // Stryker's runner has no browser: the hand-off's mutants disabled below are held by PAGE-45's rows (pager.spec.ts),
  // each measured by planting, but for the two named on their line. The focus's options stay under Vitest (PAGE-45's
  // row in Pagination.test.ts)
  let pagerNav = $state<HTMLElement | null>();
  // Asked of the pager's own root: inside a shadow root `document.activeElement` is the host (#1758)
  const holdsFocus = (nav: HTMLElement): boolean =>
    nav.contains((nav.getRootNode() as Document | ShadowRoot).activeElement);
  // Stryker disable next-line BooleanLiteral: equivalent, the hand-over below sets it before the $effect first reads it
  let held = false;
  // The numbers are drawn from a copy, so focus is found before they change, in Svelte's default compile and under
  // experimental.async alike, where the blocks of the markup run before an `$effect.pre`
  const shownItems = handOver(
    () => items,
    // Stryker disable next-line BlockStatement: held in the browser, see above
    () => {
      // Stryker disable next-line LogicalOperator,BooleanLiteral: held in the browser, see above
      held ||= !!pagerNav && holdsFocus(pagerNav);
    },
  );
  // It reads the drawn numbers alone: run by another change, such as the page's, it would come before the numbers are
  // drawn under experimental.async
  $effect(() => {
    void shownItems.drawn;
    untrack(giveBack);
  });
  // Stryker disable next-line BlockStatement: held in the browser, see above
  function giveBack(): void {
    const was = held;
    // Stryker disable next-line BooleanLiteral: held in the browser, see above
    held = false;
    // Stryker disable next-line ConditionalExpression,BooleanLiteral: held in the browser, see above
    if (!was || !pagerNav || holdsFocus(pagerNav)) return;
    const label = words.pageLabel(place.page);
    // `?.` unreachable: the page the pager stands on always has its button, as pageNumbers keeps the current and the last
    // Stryker disable next-line ArrayDeclaration,OptionalChaining: held in the browser and unreachable, see above
    [...pagerNav.querySelectorAll("button")]
      // Stryker disable next-line ArrowFunction,ConditionalExpression,EqualityOperator,StringLiteral: held in the browser
      .find((button) => button.getAttribute("aria-label") === label)
      ?.focus({ preventScroll: true });
  }

  // A pressed button takes focus, without scrolling, also where a click does not give it (A11Y-19, A11Y-17), before the
  // callback so an application that moves focus itself keeps its choice. A step that cannot move stays a focusable
  // button and emits nothing (PAGE-05, PAGE-13)
  function step(event: MouseEvent, can: boolean, offset: number): void {
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    if (can) props.onpage(offset);
  }
</script>

{#if fault !== null}
  <div role="alert">{words.invalidInput}</div>
{:else}
  <nav class="sdt-pager" aria-label={props.label} bind:this={pagerNav}>
    <!-- The select is PageSize's (PRD-B9), which renders nothing for no sizes; validatePager has checked its props,
         so it shows no alert of its own. `onsize` is given whenever sizes is not empty (sizeHandlerMissing); were it
         ever not, PageSize's own check would show its alert, not a select that does nothing -->
    <PageSize
      limit={props.limit}
      {sizes}
      onsize={props.onsize as PageSizeProps["onsize"]}
      messages={words}
    />
    <span>{info}</span>
    <button
      class="sdt-button"
      type="button"
      aria-label={words.firstPage}
      aria-disabled={!place.canPrevious}
      onclick={(event) => step(event, place.canPrevious, 0)}
    >
      <span aria-hidden="true">«</span>
    </button>
    <button
      class="sdt-button"
      type="button"
      aria-label={words.previousPage}
      aria-disabled={!place.canPrevious}
      onclick={(event) => step(event, place.canPrevious, place.previous)}
    >
      <span aria-hidden="true">‹</span>
    </button>
    {#each shownItems.current as item (item)}
      {#if typeof item === "number"}
        <!-- The current page emits only when `offset` is off its own grid offset (PAGE-12, PAGE-27) -->
        <button
          class="sdt-button"
          type="button"
          aria-label={words.pageLabel(item + 1)}
          aria-current={item + 1 === place.current ? "page" : undefined}
          onclick={(event) =>
            step(
              event,
              item * props.limit !== props.offset,
              item * props.limit,
            )}
        >
          {words.pageNumber(item + 1)}
        </button>
      {:else}
        <span aria-hidden="true">…</span>
      {/if}
    {/each}
    <button
      class="sdt-button"
      type="button"
      aria-label={words.nextPage}
      aria-disabled={!place.canNext}
      onclick={(event) => step(event, place.canNext, place.next)}
    >
      <span aria-hidden="true">›</span>
    </button>
    <button
      class="sdt-button"
      type="button"
      aria-label={words.lastPage}
      aria-disabled={!place.canNext}
      onclick={(event) => step(event, place.canNext, place.last)}
    >
      <span aria-hidden="true">»</span>
    </button>
  </nav>
{/if}
