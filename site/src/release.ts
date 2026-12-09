// The release list (spec/site.md, section 10): the version it describes and, in order, one entry per new feature with
// the example views that show it. The "New in this release" page is built from it; rewrite it for every release.

/** One example view of a feature: its link text, its site path and a text the view shows (NEW-03). */
export interface View {
  label: string;
  href: string;
  shows: string;
}
/** One new feature: its name, one sentence and its views. */
export interface Feature {
  name: string;
  sentence: string;
  views: View[];
}
export interface Release {
  version: string;
  features: Feature[];
}

// Each sentence is true of the views it links: where a test page only records a press, the sentence says so.
export const release: Release = {
  version: "0.8.3",
  features: [
    {
      name: "Focus stays inside a row that moves",
      sentence:
        "When rows changes while focus is on an element inside a row that stays, focus now stays on that element wherever the row moves, and a closing detail row that holds focus hands it to its row's details button also when the row moves in the same change; until now the move dropped focus to the page body. The selection page holds the rows and detail rows the browser tests move; it has no control of its own that moves rows.",
      views: [
        {
          label: "The selection page",
          href: "/select.html",
          shows: "Go Beta",
        },
      ],
    },
  ],
};
