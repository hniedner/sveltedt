// A table whose rows are relations beside a second view of the records they join (#1816): from relations to records and
// back. A record's id and a relation's id are never in one set
export interface Relation {
  readonly source: string;
  readonly kind: string;
  readonly target: string;
  // Which one it is, where several of one kind join the same two records in the same direction. Stored, not counted
  readonly number?: number;
}

// The row's id. JSON keeps the parts apart, whatever characters they hold
export const relationId = ({
  source,
  kind,
  target,
  number = 1,
}: Relation): string => JSON.stringify([source, kind, target, number]);

// The records at the ends of these relations
export const endsOf = (relations: Iterable<Relation>): Set<string> => {
  const ends = new Set<string>();
  for (const { source, target } of relations) ends.add(source).add(target);
  return ends;
};

// The relations that have one of these records at either end
export const touching = <Row extends Relation>(
  relations: readonly Row[],
  records: ReadonlySet<string>,
): Row[] =>
  relations.filter(
    ({ source, target }) => records.has(source) || records.has(target),
  );

// Where a second view marks one record at a time: the end that is not the record the table is about
export const otherEnd = (
  { source, target }: Relation,
  about: string,
): string => (source === about ? target : source);
