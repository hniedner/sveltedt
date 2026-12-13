<script lang="ts">
  import { pointerDrag, type DragSide } from "../drag.js";

  type Props = {
    // While the grip holds a drag (COL-49)
    held: boolean;
    // The chooser's side of a drag of this grip (COL-50)
    side: (grip: HTMLElement) => DragSide;
  };

  const { held, side }: Props = $props();
  let element = $state<HTMLSpanElement | null>(null);
  // The drag lives as long as the grip: the effect tracks the element alone (the side reads no state when it is made),
  // so a new `columns` or `columnState`, or `held` itself, does not end a drag (COL-51)
  $effect(() => {
    const grip = element;
    // Equivalent as true: the effect first runs once bind:this has set the element, and is torn down with it; made
    // false, every drag row fails
    // Stryker disable next-line ConditionalExpression: see above
    if (grip) return pointerDrag(grip, side(grip));
  });
</script>

<!-- A chooser entry's grip: hidden from assistive technology and no Tab stop, as the buttons are the keyboard way
     (COL-49) -->
<span
  class={["sdt-grip", held && "sdt-grip-held"]}
  data-sdt-grip
  aria-hidden="true"
  tabindex="-1"
  bind:this={element}
></span>
