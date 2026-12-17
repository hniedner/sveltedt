// Counts how often the words are put into the status region of the table in `container`: a node added with them, or a
// text changed to them (A11Y-20's "added"). Shared by the component specs that state an announcement. The region is
// found by its aria-atomic="false", which sets it apart from a chooser's or a filter's own status line (COL-46)
export function watchAdditions(container: HTMLElement, words: string) {
  const region = container.querySelector(
    '[role="status"][aria-atomic="false"]',
  );
  if (!region) throw new Error("no status region");
  let added = 0;
  const count = (records: MutationRecord[]): void => {
    for (const record of records) {
      if (record.type === "childList") {
        for (const node of record.addedNodes) {
          if (node.textContent?.includes(words)) added += 1;
        }
      } else if (
        record.oldValue !== null &&
        !record.oldValue.includes(words) &&
        record.target.textContent?.includes(words)
      ) {
        added += 1;
      }
    }
  };
  const observer = new MutationObserver(count);
  observer.observe(region, {
    childList: true,
    characterData: true,
    characterDataOldValue: true,
    subtree: true,
  });
  return {
    inRegion: (): boolean => region.textContent?.includes(words) ?? false,
    added: (): number => {
      // The records still queued are counted first, so a read in the task of the change holds the whole step
      count(observer.takeRecords());
      return added;
    },
  };
}
