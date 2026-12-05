// Counts how often the words are put into the status region of the table in `container`: a node added with them, or a
// text changed to them (A11Y-20's "added"). Shared by the component specs that state an announcement
export function watchAdditions(container: HTMLElement, words: string) {
  const region = container.querySelector('[role="status"]');
  if (!region) throw new Error("no status region");
  let added = 0;
  const observer = new MutationObserver((records) => {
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
  });
  observer.observe(region, {
    childList: true,
    characterData: true,
    characterDataOldValue: true,
    subtree: true,
  });
  return {
    inRegion: (): boolean => region.textContent?.includes(words) ?? false,
    added: (): number => {
      observer.takeRecords();
      return added;
    },
  };
}
