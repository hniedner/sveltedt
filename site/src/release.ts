// The release list: the version it describes and, in order, one entry per new feature with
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
  version: "0.19.0",
  features: [
    {
      name: "sdt-control and sdt-box are public classes",
      sentence:
        "sdt-control and sdt-box join the public classes, nine in all, so a rule of yours can size the selection and details columns or style the selection box: on the selection page, the cells of the selection column and the details column carry sdt-control, and the label around each selection box carries sdt-box, as the browser's element inspector shows.",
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
