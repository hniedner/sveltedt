// The clipping check of PRD section 4.3 as the accessibility statements' views paragraph worded it, with its
// readings: the visually hidden parts (the caption, the elements marked `aria-live` and the texts the class hides)
// are left out and each asserted hidden; a cell's text range leaves out an open dialog inside it; part (c) compares
// the dialog's controls among themselves and the page's among themselves, each dialog control drawn on top, and does
// not compare a sticky column's control with one that scrolls under it, the sticky one drawn on top; an open dialog
// that scrolls vertically by design is left out of (a)'s height half (A11Y-49).
import type { Page } from "@playwright/test";

/** What the check found: a pass has every list empty, `dialog` "" and each part's count above 0. */
export type Clipping = {
  /** (a): elements whose content overflows their box where overflow is not visible */
  overflow: string[];
  /** (b): cells, and an open dialog's text holders, whose text leaves their border box */
  spill: string[];
  /** (c): pairs of visible controls overlapping by more than 1 px, and dialog controls drawn under something */
  overlap: string[];
  /** (d): elements outside the table that leave the viewport's width at horizontal scroll 0 */
  outside: string[];
  /** The open dialog's box outside the viewport; "" with none open or one within it */
  dialog: string;
  /** The visually hidden parts that are not hidden: shown, or not clipped to 1 by 1 px */
  shownHidden: string[];
  /** How many elements each part measured, how many on-top checks ran and how many hidden parts were left out */
  measured: {
    a: number;
    b: number;
    c: number;
    d: number;
    onTop: number;
    pager: number;
    hidden: number;
  };
  /** The on-top checks skipped because the control's centre lies outside the viewport */
  skipped: number;
  /** With a dialog open, its text holders (b) read and its controls (c) read on top; both 0 with none open */
  inDialog: { text: number; onTop: number };
};

/**
 * Run the clipping check on the page's one table with one dialog open or none, the window at horizontal scroll 0; the
 * region keeps its own scroll, as a dialog's trigger left it.
 */
export async function clipping(page: Page): Promise<Clipping> {
  await page.evaluate(() => window.scrollTo(0, window.scrollY));
  return page.evaluate(() => {
    const root = document.querySelector(".sdt")!;
    const pager = root.parentElement!.querySelector(":scope > .sdt-pager");
    const region = root.querySelector(".sdt-region")!;
    const table = region.querySelector("table")!;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const label = (el: Element) => {
      const classes = typeof el.className === "string" ? el.className : "";
      const name =
        el.getAttribute("aria-label") ??
        (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `${[el.tagName.toLowerCase(), ...classes.split(/\s+/).filter(Boolean)].join(".")} "${name}"`;
    };
    const box = (el: Element) => el.getBoundingClientRect();
    const span = (r: DOMRect) =>
      `${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`;
    const shown = (el: Element) => {
      const r = box(el);
      return (
        r.width > 0 &&
        r.height > 0 &&
        getComputedStyle(el).visibility !== "hidden"
      );
    };
    const dialog = [...root.querySelectorAll(".sdt-dialog")].find(shown);

    // The visually hidden parts: the caption, the elements marked `aria-live`, texts the class hides and the skip
    // link while it is not focused (A11Y-46). Each must be clipped to at most 1 by 1 px, so the class cannot hide a
    // visible element from the check
    const parts = [
      ...root.querySelectorAll(
        "caption, [aria-live], .sdt-sr-only, .sdt-skip:not(:focus)",
      ),
    ];
    const shownHidden = parts
      .filter((el) => {
        const r = box(el);
        const style = getComputedStyle(el);
        const clipped =
          style.clip === "rect(0px, 0px, 0px, 0px)" ||
          style.clipPath === "inset(50%)";
        return !(r.width <= 1 && r.height <= 1 && clipped);
      })
      .map((el) => `${label(el)}: ${span(box(el))}`);
    const leftOut = (el: Element) => parts.some((p) => p.contains(el));

    const all = [root, ...(pager ? [pager] : [])].flatMap((s) => [
      s,
      ...s.querySelectorAll("*"),
    ]);
    const CONTROL =
      "button, input, select, textarea, a[href], [role=separator], [role=button]";
    const holdsText = (el: Element) =>
      [...el.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== "",
      );
    // A box beyond `frame` by more than 1 px on any side, or only beyond its sides when `sides` is "inline"
    const beyond = (r: DOMRect, frame: DOMRect, sides = "all") =>
      r.left < frame.left - 1 ||
      r.right > frame.right + 1 ||
      (sides === "all" &&
        (r.top < frame.top - 1 || r.bottom > frame.bottom + 1));
    const viewport = new DOMRect(0, 0, vw, vh);

    // (a) every text-holding element and control but the region, where computed overflow is not visible
    function partA(): [number, string[]] {
      const found: string[] = [];
      const measured = all.filter(
        (el) =>
          el !== region &&
          !leftOut(el) &&
          shown(el) &&
          (holdsText(el) || el.matches(CONTROL)),
      );
      for (const el of measured) {
        const style = getComputedStyle(el);
        const scrolls = ["auto", "scroll"].includes(style.overflowY);
        const wide = el.scrollWidth > el.clientWidth + 1;
        const tall =
          el.scrollHeight > el.clientHeight + 1 && !(el === dialog && scrolls);
        if (
          (style.overflowX !== "visible" && wide) ||
          (style.overflowY !== "visible" && tall)
        )
          found.push(
            `${label(el)}: ${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight}`,
          );
      }
      return [measured.length, found];
    }

    // (b) every header and body cell, and each text holder of an open dialog: the box of its text, an open dialog
    // inside it and the hidden parts left out, within its border box
    function partB(): [number, string[], number] {
      const found: string[] = [];
      const holders = [
        ...table.querySelectorAll("th, td"),
        ...(dialog ? [...dialog.querySelectorAll("*")].filter(holdsText) : []),
      ].filter((el) => shown(el) && !leftOut(el));
      const range = document.createRange();
      for (const el of holders) {
        const skip = (n: Node) =>
          !n.textContent!.trim() ||
          (dialog && !dialog.contains(el) && dialog.contains(n)) ||
          leftOut(n as Element);
        const within = box(el);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const rects: DOMRect[] = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (skip(n)) continue;
          range.selectNodeContents(n);
          rects.push(...range.getClientRects());
        }
        const out = rects.find((r) => r.width > 0 && beyond(r, within));
        if (out)
          found.push(`${label(el)}: text ${span(out)} in ${span(within)}`);
      }
      const text = holders.filter((el) => dialog?.contains(el)).length;
      return [holders.length, found, text];
    }

    // (c) the visible controls of the toolbar, header cells, badges and pager, and an open dialog's: no two of one
    // side overlap by more than 1 px, and each dialog control is what its centre shows
    function partC(): [number, string[], number, number, number] {
      const found: string[] = [];
      const controls = all.filter(
        (el) =>
          el.matches(CONTROL) &&
          !el.closest("tbody") &&
          !leftOut(el) &&
          shown(el),
      );
      const inDialog = (el: Element) => !!dialog?.contains(el);
      // A control in a sticky column's cell, which the cells of the other columns scroll under (FULL-05)
      const sticky = (el: Element) => {
        const cell = el.closest("th, td");
        return !!cell && getComputedStyle(cell).position === "sticky";
      };
      const passedUnder = new Set<Element>();
      controls.forEach((one, i) => {
        for (const other of controls.slice(i + 1)) {
          if (inDialog(one) !== inDialog(other)) continue;
          if (one.contains(other) || other.contains(one)) continue;
          const cells = table.contains(one) && table.contains(other);
          if (cells && !inDialog(one) && sticky(one) !== sticky(other)) {
            passedUnder.add(sticky(one) ? one : other);
            continue;
          }
          const a = box(one);
          const b = box(other);
          const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 1 && y > 1)
            found.push(
              `${label(one)} and ${label(other)}: ${x.toFixed(1)} by ${y.toFixed(1)} px`,
            );
        }
      });
      // On top, at its centre: each dialog control the dialog draws (one it has scrolled out of its box has no centre
      // to check), and each sticky control the content of other columns may pass under, unless the dialog covers it
      const frame = dialog ? box(dialog) : undefined;
      const centre = (el: Element) => {
        const r = box(el);
        return new DOMRect(r.left + r.width / 2, r.top + r.height / 2, 0, 0);
      };
      // A centre outside the viewport is not drawn there, so elementFromPoint has nothing to read
      const onTop = [
        ...controls.filter(
          (el) => inDialog(el) && frame && !beyond(centre(el), frame),
        ),
        ...[...passedUnder].filter((el) => !frame || beyond(centre(el), frame)),
      ];
      // The centre is read at whole CSS px, without tolerance: elementFromPoint finds nothing past the viewport's edge,
      // and in Chromium nothing at y 254.84 in a viewport 255 px high either (MEASURED; the point is rounded, inferred)
      const point = (el: Element) => {
        const { x, y } = centre(el);
        return { x: Math.floor(x), y: Math.floor(y) };
      };
      const inside = ({ x, y }: { x: number; y: number }) =>
        x >= 0 && x < vw && y >= 0 && y < vh;
      const drawn = onTop.filter((el) => inside(point(el)));
      for (const control of drawn) {
        const { x, y } = point(control);
        const top = document.elementFromPoint(x, y);
        if (!top || !control.contains(top))
          found.push(
            `${label(control)} is under ${top ? label(top) : "nothing"} at ${x}, ${y} in ${vw} by ${vh}`,
          );
      }
      return [
        controls.length,
        found,
        drawn.length,
        onTop.length - drawn.length,
        drawn.filter(inDialog).length,
      ];
    }

    // (d) at horizontal scroll 0, every element outside the table within the viewport's width
    function partD(): [number, string[]] {
      const measured = all.filter(
        (el) => !table.contains(el) && !leftOut(el) && shown(el),
      );
      const found = measured
        .filter((el) => beyond(box(el), viewport, "inline"))
        .map((el) => `${label(el)}: ${span(box(el))} in 0..${vw}`);
      return [measured.length, found];
    }

    const [a, overflow] = partA();
    const [b, spill, dialogText] = partB();
    const [c, overlap, onTop, skipped, dialogOnTop] = partC();
    const [d, outside] = partD();
    // The open dialog's box within the viewport (+-1 px, FILT-34)
    const frame = dialog ? box(dialog) : undefined;
    return {
      overflow,
      spill,
      overlap,
      outside,
      dialog:
        dialog && frame && beyond(frame, viewport)
          ? `${label(dialog)}: ${span(frame)} in ${vw}x${vh}`
          : "",
      shownHidden,
      measured: {
        a,
        b,
        c,
        d,
        onTop,
        pager: pager
          ? [...pager.querySelectorAll("*")].filter(shown).length
          : 0,
        hidden: parts.length,
      },
      skipped,
      inDialog: { text: dialogText, onTop: dialogOnTop },
    };
  });
}
