<script lang="ts">
  // Planted violations: the lint step fails could-not-check unless ESLint raises every rule and ban message
  // LINT_CANARY_RULES (scripts/check-repo.ts) lists for this extension; plants that share a message count once.
  let {
    rest,
    value = $bindable(),
  }: { rest: Record<string, string>; value: any } = $props();
  const act = (node: HTMLElement) => node;
  const attach = (node: HTMLElement) => node;
  const style = "color: red";
  // Refused by ban-ts-comment in a component too.
  // @ts-ignore
  const off: number = "one";
  let el: HTMLElement | undefined = $state();
  // Above the browser floor (PRD-E1): IdleDetector is missing from Firefox and Safari.
  const idle = new IdleDetector();
  const inject = (html: string) => {
    el?.setAttribute("STYLE", "color: red");
    if (el) el.innerHTML = html;
  };
  // Twenty optional links: complexity 21, over the limit of 20 that applies to these canary files.
  const deep = (o: typeof rest): unknown =>
    o?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a?.a;
  // PRD-S1 in a component: eval, a string timer and new Function.
  const run = (code: string): unknown => [
    eval(code),
    setTimeout(code, 1),
    new Function(code),
  ];
</script>

<!-- eslint-disable -->
<p {...rest}>
  a spread attribute behind an HTML disable comment: still reported
</p>
<!-- eslint-enable -->
<p class:on={true}>class directive</p>
<p use:act>action</p>
<input bind:value />
<p style:color="red">style directive</p>
<p {@attach attach}>attach</p>
<p {style}>style shorthand</p>
<svelte:element this="p" STYLE="color: red"
  >style attribute on svelte:element</svelte:element
>
<p bind:this={el}>bind:this is allowed</p>
<svelte:head><title>{inject}</title></svelte:head>
{@html rest.html}
<link rel="stylesheet" href="injected.css" />
<div>
  <script>
    alert(1);
  </script>
</div>
<svelte:element this="style">p {"{}"}</svelte:element>
<svelte:element this={"script"}></svelte:element>
<iframe srcdoc="<p>raw</p>" title="srcdoc"></iframe>
<x-raw innerHTML={rest.html}></x-raw>
<p>{String(idle)}{off}</p>

<style>
  p {
    margin: 0;
  }
</style>
