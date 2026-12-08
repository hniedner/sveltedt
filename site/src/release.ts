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
  version: "0.8.1",
  features: [
    {
      name: "Focus kept when a control goes, also under experimental.async",
      sentence:
        'When "Try again" or "Cancel" goes while it has focus, focus moves to the table, and when a detail row closes while focus is inside it, to that row\'s details button, not to the page body, now also when the application compiles with Svelte\'s experimental.async: the failing connection page shows "Try again"; press it with the keyboard and focus moves to the table. This site is compiled without that option, which the unit tests cover.',
      views: [
        {
          label: "Try again on the failing connection page",
          href: "/connection.html?fail",
          shows: "The data could not be loaded.",
        },
      ],
    },
  ],
};
