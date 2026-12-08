// The people handler (spec/site.md section 7, API-06 to API-10). Stub: it refuses every request until it is built.

/** A row of the answer: the dataset row's id and the six columns the handler serves. */
export interface PeopleRow {
  id: string;
  name: string;
  position: string;
  office: string;
  age: number;
  start: string;
  salary: number;
}

/** The handler's answer: the protocol's body with status 200, or a refusal with no body. */
export type PeopleAnswer =
  | {
      status: 200;
      body: {
        draw: number;
        recordsTotal: number;
        recordsFiltered: number;
        data: PeopleRow[];
      };
    }
  | { status: 400 };

/** Answers a request's query string over the dataset's first 50,000 rows. */
export function answerPeople(query: URLSearchParams): PeopleAnswer {
  void query;
  return { status: 400 };
}
