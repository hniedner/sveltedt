// The README's Size table against the sizes measured (#1807): scripts/size-probes.ts calls it with what it built
const ROW = /^\| (.+?) +\| +(\d+\.\d) kB +\|$/;
// How far a figure may stand from the measured one, as the README says: more than CI's and a laptop's build differ by
const MARGIN = 300;

/** The findings: each measured size (bytes, by the first cell of its row) whose row is missing or off, and each row nothing measures. */
export function sizeTable(
  readme: string,
  measured: Readonly<Record<string, number>>,
): string[] {
  const section = readme.split(/^## /m).find((part) => /^Size\n/.test(part));
  const shown = new Map<string, number>();
  for (const line of section?.split("\n") ?? []) {
    const [, label, figure] = ROW.exec(line) ?? [];
    if (label !== undefined)
      shown.set(label, Math.round(Number(figure) * 1000));
  }
  return [
    ...Object.entries(measured).flatMap(([label, bytes]) => {
      const figure = shown.get(label);
      if (figure === undefined) return [`no row "${label}"`];
      return !(Math.abs(figure - bytes) <= MARGIN)
        ? [`"${label}" says ${figure} B, measured ${bytes} B`]
        : [];
    }),
    ...[...shown.keys()]
      .filter((label) => !Object.hasOwn(measured, label))
      .map((label) => `nothing measures the row "${label}"`),
  ];
}
