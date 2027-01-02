// A row of the ranked search: a passage with its score, as the server gives it. A match by words can come without a
// score, and some databases send a decimal number as text
export interface Passage {
  id: string;
  title: string;
  score?: number | string | null;
}

// The score with two decimals, or nothing for a value that is no number. Where a `value` throws, the cell reads
// "Not readable"
export function scoreText({ score }: Passage): string {
  const number =
    typeof score === "string" && score.trim() !== "" ? Number(score) : score;
  return typeof number === "number" && Number.isFinite(number)
    ? number.toFixed(2)
    : "";
}
