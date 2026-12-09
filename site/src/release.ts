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
  version: "0.11.0",
  features: [
    {
      name: "A sticky header",
      sentence:
        "With stickyHeader the header row sticks stickyTop CSS px below the viewport's top, under the application's fixed bar, while the page scrolls the rows under it, opaque over them; it sticks only while stickyTop plus its height is at most 30 % of the viewport's height, and a wide table then scrolls the page sideways: the sticky page with a 48 px bar shows 200 rows under a header that stays below the bar.",
      views: [
        {
          label: "The sticky page with a 48 px bar",
          href: "/sticky.html?stickyHeader&stickyTop=48&bar",
          shows: "Go Row 200",
        },
      ],
    },
    {
      name: "Sticky columns",
      sentence:
        "A column with sticky true stays at the inline start while the table scrolls sideways, the page with stickyHeader and the region without it, at an offset the table computes from the drawn widths; sticky columns come first, the box and details columns before them, and cannot be moved: the sticky page with 30 columns, Name and Code sticky, keeps Name and Code beside Column 30.",
      views: [
        {
          label: "The sticky page with Name and Code sticky",
          href: "/sticky.html?stickyHeader&stickyTop=48&bar&cols=30&stickyCols=name,code",
          shows: "Column 30",
        },
      ],
    },
    {
      name: "Focus clear of the sticky parts",
      sentence:
        "A control that receives keyboard focus under the bar, the stuck header or a sticky column is scrolled just far enough to uncover it: on the sticky page with a 48 px bar and Name and Code sticky, Shift+Tab back through the Go links keeps each one below the header and beside Code.",
      views: [
        {
          label:
            "The sticky page with a 48 px bar, Name and Code sticky and a far link in each row",
          href: "/sticky.html?stickyHeader&stickyTop=48&bar&cols=30&stickyCols=name,code&far",
          shows: "Go Row 200",
        },
      ],
    },
  ],
};
