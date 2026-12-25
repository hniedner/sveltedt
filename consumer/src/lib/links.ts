// Addresses for links whose parts come from row data. `undefined` for a value that gives no address the page wants: an
// `<a>` without `href` is plain text.

// An order's own page in your application. An id that is not written as yours are gives no link: in a path, the id `..`
// would lead to another page even after `encodeURIComponent`, which throws for one half of a surrogate pair
export const orderHref = (id: string): string | undefined =>
  /^o\d+$/.test(id) ? `/orders/${id}` : undefined;

// A whole address kept in row data: only one of the web, never `javascript:` or `data:`. Svelte escapes the attribute
// but does not check the scheme
export function webHref(address: string): string | undefined {
  if (!URL.canParse(address)) return undefined;
  const { protocol, href } = new URL(address);
  return protocol === "https:" || protocol === "http:" ? href : undefined;
}
