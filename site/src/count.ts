/** A count the protocol sends (`draw`, `start`, `length`): the decimal text of a safe non-negative integer, else undefined. */
export function count(text: string | null): number | undefined {
  const number = Number(text);
  return text !== null && /^\d+$/.test(text) && Number.isSafeInteger(number)
    ? number
    : undefined;
}
