import { expect, it } from "vitest";
import answers from "../../test/fixtures/datatables-backend-answers.json" with { type: "json" };
import ranked from "./ranked-answers.json" with { type: "json" };

// The ranked page answers from its own copy of the answer set's ranked answers, since the site builds without the
// repository's test fixtures (the release preview copies the site alone); the copy follows CONN-38's pinned set
it("the ranked page's answers are the ranked answers of the pinned datatables-backend answer set", () => {
  expect(ranked).toEqual(answers.ranked);
});
