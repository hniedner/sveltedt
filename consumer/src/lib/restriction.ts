// The ids a page's address limits the table to, for example `?only=o03,o07`. Anyone can put any text in a link, so an
// id not written as yours are is left out, and more ids than your page writes are refused as a whole.

// The most ids the page writes into an address
const MAX = 100;

// `null` when the address has no limit: all rows. A limit that cannot be read is an empty list, which shows no row,
// never all of them
export function onlyIds(params: Pick<URLSearchParams, "get">): string[] | null {
  const text = params.get("only");
  if (text === null) return null;
  const ids = text.split(",", MAX + 1);
  return ids.length > MAX
    ? []
    : [...new Set(ids.filter((id) => /^o\d{1,9}$/.test(id)))];
}
