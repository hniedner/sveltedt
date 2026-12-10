// State a test outside a component sets, for the probe's `follow` effect to read (CONN-50): the search the page wants,
// and the failures an `onerror` records into a reactive list
export const wanted = $state({ search: "" });
export const failures = $state({ list: [] as unknown[] });
