// A stand-in for a route of datatables-backend that ranks its rows by meaning or by words: with a search text its
// answer is the ranked list, best match first, until a column is sorted. Your route asks your own data store instead.
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "@sveltejs/kit";
import type { Passage } from "../../../lib/passages.ts";

const MEANING: Passage[] = [
  { id: "p3", title: "Sound for the hearing", score: 0.912 },
  { id: "p1", title: "A room for each witness", score: "0.80" },
  { id: "p2", title: "Breaks and water", score: null },
];
// A match by words has no score
const WORDS: Passage[] = [
  { id: "p2", title: "Breaks and water" },
  { id: "p3", title: "Sound for the hearing" },
];

export const GET: RequestHandler = ({ url }) => {
  const query = url.searchParams;
  const ranked = query.get("mode") === "meaning" ? MEANING : WORDS;
  const byTitle = (a: Passage, b: Passage): number =>
    a.title < b.title ? -1 : 1;
  const inOrder = query.has("order[0][column]") || !query.get("search[value]");
  return json({
    draw: Number(query.get("draw")),
    recordsTotal: MEANING.length,
    recordsFiltered: ranked.length,
    data: inOrder ? ranked.toSorted(byTitle) : ranked,
  });
};
