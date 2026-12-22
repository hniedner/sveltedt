// State a test outside a component sets, for the probe's `follow` effect to read (CONN-50): the search the page wants,
// the version of the data an application's effect follows, and the failures an `onerror` records into a reactive list
export const wanted = $state({ search: "", version: 0 });
export const failures = $state({ list: [] as unknown[] });
