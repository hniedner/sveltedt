// check-consumer: the statements of spec/package.md part 2 (CON) over a copy of `consumer/` that the packed package is
// installed into: the Tailwind 4 app at its root, the plain app (no Tailwind) in its member plain/ and the Bootstrap app
// in its member bootstrap/.
//   node scripts/check-consumer.ts [--root <dir>]
// Exit codes (docs/engineering/gates.md, G1): 0 pass, 1 finding, 2 usage or crash, 3 could not check.
import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse } from "parse5";
import ts from "typescript";
import type { DefaultTreeAdapterTypes as Tree } from "parse5";
import {
  childEnv,
  COLOUR,
  isResult,
  missedRows,
  result,
  scriptMain,
} from "./gate-step.ts";
import type { Result, Row } from "./gate-step.ts";
import { packed, planted, run } from "./check-package.ts";
import type { Contents } from "./check-package.ts";
import { binaryOf, CANNOT, FINDING, PASS } from "./pinned.ts";

// CON-02: the list page's caption; its column is sortable (CON-18), so the table's hidden sort sentence follows "Orders"
const CAPTION = "Orders Column names that are buttons sort the table.";

export interface Finding {
  id: string;
  message: string;
}
const NAME = "@coding_doc/sveltedt";

/** What the checkout's committed consumer files held, as text. */
export interface Committed {
  manifest: string;
  lock: string;
}
/** The package as the copy installed it, and what the tarball holds. */
export interface Copy {
  dir: string;
  real: string;
  files: Contents;
  tarball: Contents;
  lock: string;
  tarballName: string;
}
/** What `svelte-check --output machine` reported: the files it read and its errors, as "file line:column message". */
export interface TypeReport {
  files: number;
  errors: string[];
}
/** What `pnpm peers check` printed and exited with. */
export interface PeerReport {
  status: number;
  text: string;
}
/** One answer of the consumer's production server: its status, its policy header and its HTML. */
export interface Page {
  status: number;
  csp: string;
  html: string;
}
/** What the checks read: the Tailwind 4 app's parts, and one part per member app (MEMBERS), keyed by its key. */
export interface State extends Record<MemberKey, App> {
  before: Committed;
  after: Committed;
  copy: Copy;
  /** The listener file the copy holds (static/csp-listener.js), which the server must answer with. */
  listener: string;
  /** `GET /`, `GET /` again, `GET /no-such-page` and `GET /csp-listener.js` on the production server. */
  http: { home: Page; again: Page; missing: Page; listener: Page };
  /** `real`: the consumer; `planted`: the same copy with a page that passes `rows={42}` and, in the Tailwind 4 app, a
   * query module whose call of createLocalQuery passes `rows: 42` (CON-09's second row). */
  types: { real: TypeReport; planted: TypeReport };
  /** `real`: the consumer with the real tarball; `planted`: with a tarball whose peer range is `^6.0.0` (CON-11's second row). */
  peers: { real: PeerReport; planted: PeerReport };
  /** CON-16: the packed manifest's peer range for svelte, and the Svelte version the Tailwind 4 app installed. */
  floor: { peer: string; installed: string };
  /** CON-14: the production client build's .js files by path, and what faults.ts gives for each fault code. */
  client: { files: Map<string, string> } & FaultTexts;
  /** CON-27's control: the .css files of the Tailwind 4 app's production client build, which must show both marks. */
  tailwindCss: Map<string, string>;
  /** CON-42: the version of bootstrap that the copy's Bootstrap app installed ("" when it holds none). */
  bootstrapVersion: string;
}
/** What the checks read of one member app, the copy's folder named by its key (its ids in MEMBER_BY_KEY). */
export interface App {
  /** The checkout's consumer/<key>/package.json before and after the test. */
  manifest: { before: string; after: string };
  /** Where <key>/node_modules/@coding_doc/sveltedt leads, and the files it holds. */
  real: string;
  files: Contents;
  listener: string;
  http: State["http"];
  types: State["types"];
  /** CON-16: the Svelte version its folder installed ("" when it holds none). */
  svelte: string;
  /** The .css files of its production client build by path. */
  css: Map<string, string>;
}
export type Canary = Row<State>;

/**
 * A member app of the consumer's workspace (PRD-W8), checked as the Tailwind 4 app is: its key (its folder under
 * consumer/ and its part of the state), the word that names it in findings, and the ids of its statements.
 */
type MemberKey = "plain" | "bootstrap";
export interface Member {
  key: MemberKey;
  label: string;
  ids: {
    install: string;
    list: string;
    style: string;
    policy: string;
    listener: string;
    types: string;
    css: string;
  };
}
// Every member by its key: a key left out does not compile, and none can appear twice
const MEMBER_BY_KEY: Record<MemberKey, Omit<Member, "key">> = {
  plain: {
    label: "plain",
    ids: {
      install: "CON-20",
      list: "CON-21",
      style: "CON-22",
      policy: "CON-23",
      listener: "CON-24",
      types: "CON-25",
      css: "CON-27",
    },
  },
  bootstrap: {
    label: "Bootstrap",
    ids: {
      install: "CON-31",
      list: "CON-32",
      style: "CON-33",
      policy: "CON-34",
      listener: "CON-35",
      types: "CON-36",
      css: "CON-38",
    },
  },
};
export const MEMBERS: readonly Member[] = (
  Object.keys(MEMBER_BY_KEY) as MemberKey[]
).map((key) => ({ key, ...MEMBER_BY_KEY[key] }));

/** One value per member, by its key, from a read that cannot fail. */
const byMember = <T>(read: (m: Member) => T): Record<MemberKey, T> =>
  Object.fromEntries(MEMBERS.map((m) => [m.key, read(m)])) as Record<
    MemberKey,
    T
  >;

/** The dependency fields of the committed manifest `file` that name the package. */
function names(manifest: string, file: string): string[] {
  const m = JSON.parse(manifest) as Record<string, unknown>;
  return [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]
    .filter((field) => {
      const deps = m[field];
      return typeof deps === "object" && deps !== null && NAME in deps;
    })
    .map((field) => `${file} names ${NAME} in ${field}`);
}

/** An installed package (`whose` names whose it is) is the tarball's files, linked from the copy's store. */
function asTarball(
  whose: string,
  real: string,
  files: Contents,
  s: State,
): string[] {
  const found: string[] = [];
  const store = `${s.copy.dir}/node_modules/.pnpm/`;
  if (!real.startsWith(store))
    found.push(
      `${whose} installed package resolves to ${real}, outside ${store}`,
    );
  for (const [path, bytes] of s.copy.tarball) {
    const got = files.get(path);
    if (!got) found.push(`${whose} installed package lacks ${path}`);
    else if (!got.equals(bytes))
      found.push(`${whose} installed ${path} differs from the tarball's`);
  }
  for (const path of files.keys())
    if (!s.copy.tarball.has(path))
      found.push(
        `${whose} installed package holds ${path}, not in the tarball`,
      );
  return found;
}

/** CON-01: nothing committed names the package, the test left the committed files alone, and the copy holds the tarball. */
function install(s: State): Finding[] {
  const found = names(s.after.manifest, "consumer/package.json");
  if (s.after.lock.includes(NAME))
    found.push(`consumer/pnpm-lock.yaml names ${NAME}`);
  if (s.after.manifest !== s.before.manifest || s.after.lock !== s.before.lock)
    found.push("the test changed a committed consumer file");
  const { copy } = s;
  found.push(...asTarball("the", copy.real, copy.files, s));
  if (
    !copy.lock.includes(`${NAME}@file:`) ||
    !copy.lock.includes(copy.tarballName)
  )
    found.push(
      `the copy's lockfile does not record ${copy.tarballName} as the source of ${NAME}`,
    );
  return found.map((message) => ({ id: "CON-01", message }));
}

/** CON-20 or CON-31: a member's committed manifest names not the package and is unchanged; its install is the
 * tarball's. */
function memberInstall(s: State, m: Member): Finding[] {
  const { manifest, real, files } = s[m.key];
  const file = `consumer/${m.key}/package.json`;
  const found = names(manifest.after, file);
  if (manifest.after !== manifest.before)
    found.push(`the test changed ${file}`);
  found.push(...asTarball(`the ${m.label} app's`, real, files, s));
  return found.map((message) => ({ id: m.ids.install, message }));
}

/** CON-09 or CON-25: an app's type check reports no error, with SvelteDT's types from the installed package. */
const types = (t: State["types"], id: string): Finding[] =>
  t.real.errors.map((message) => ({ id, message }));

const nodes = (n: Tree.Node): Tree.Node[] => [
  n,
  ...("childNodes" in n ? n.childNodes.flatMap(nodes) : []),
];
const elements = (html: string, tag: string): Tree.Element[] =>
  nodes(parse(html)).filter(
    (n): n is Tree.Element => "tagName" in n && n.tagName === tag,
  );
const textOf = (n: Tree.Node): string =>
  nodes(n)
    .filter((x): x is Tree.TextNode => x.nodeName === "#text")
    .map((x) => x.value)
    .join("")
    .trim();
/** The first cell of each body row, as text. */
const firstCells = (html: string): string[] =>
  nodes(parse(html))
    .filter(
      (n): n is Tree.Element =>
        "tagName" in n &&
        n.tagName === "tr" &&
        (n.parentNode as Tree.Element).tagName === "tbody",
    )
    .map((row) => {
      const cell = row.childNodes.find(
        (c) => "tagName" in c && c.tagName === "td",
      );
      return cell ? textOf(cell) : "";
    });
const ORDERS = "07 03 15 01 20 11 05 18 09 13 02 17 06 14 10 19 04 12 16 08"
  .split(" ")
  .map((n) => `Order ${n}`);

/** CON-02 or CON-21: the list page holds one table named "Orders" with the 20 rows of the fixed list, in its order. */
function listPage(http: State["http"], id: string): Finding[] {
  const html = http.home.html;
  const tables = elements(html, "table");
  const found: string[] = [];
  if (http.home.status !== 200)
    found.push(`the list page answered ${http.home.status}, not 200`);
  if (tables.length !== 1)
    found.push(`the list page holds ${tables.length} tables, not 1`);
  else {
    const caption = elements(html, "caption").map(textOf)[0];
    if (caption !== CAPTION)
      found.push(`the table's caption reads "${caption}", not "${CAPTION}"`);
    const cells = firstCells(html);
    if (cells.length !== 20)
      found.push(`the list page holds ${cells.length} body rows, not 20`);
    ORDERS.forEach((want, i) => {
      if (cells[i] !== want)
        found.push(
          `row ${i + 1} starts with "${cells[i] ?? ""}", not "${want}"`,
        );
    });
  }
  return found.map((message) => ({ id, message }));
}

/** CON-03 or CON-22: no element of the server's HTML, as a parser reads it, has a `style` attribute. */
function noStyle(http: State["http"], id: string): Finding[] {
  return (
    [
      ["list", http.home],
      ["404", http.missing],
    ] as const
  ).flatMap(([name, { html }]) =>
    nodes(parse(html))
      .filter(
        (n): n is Tree.Element =>
          "attrs" in n && n.attrs.some((a) => a.name === "style"),
      )
      .map((n) => ({
        id,
        message: `the ${name} page has a style attribute on <${n.tagName}>`,
      })),
  );
}

const NONCE = /'nonce-[\w+/=-]+'/;
const STRICT = [
  "default-src 'self'",
  "script-src 'self' 'nonce-N'",
  "style-src 'self'",
  "style-src-attr 'unsafe-hashes' 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=' 'report-sample'",
];

/** CON-04 or CON-23: each HTML answer carries the strict policy with one fresh nonce in `script-src` and no other addition. */
function policy(http: State["http"], id: string): Finding[] {
  const found: string[] = [];
  const nonces: string[] = [];
  for (const [name, { csp }] of [
    ["list", http.home],
    ["second list", http.again],
    ["404", http.missing],
  ] as const) {
    nonces.push(NONCE.exec(csp)?.[0] ?? "");
    const shape = csp
      .replace(NONCE, "'nonce-N'")
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .sort();
    if (shape.join("; ") !== [...STRICT].sort().join("; "))
      found.push(
        `the ${name} page's policy differs from the strict policy with one nonce: ${shape.join("; ")}`,
      );
  }
  if (new Set(nonces).size !== nonces.length)
    found.push("two responses carry the same nonce");
  return found.map((message) => ({ id, message }));
}

const attr = (n: Tree.Element, name: string): string | undefined =>
  n.attrs.find((a) => a.name === name)?.value;
const show = (n: Tree.Element): string =>
  `<script ${n.attrs.map((a) => `${a.name}="${a.value}"`).join(" ")}>`;

/** CON-05 or CON-24: the list page loads the listener from its own origin as a plain script, before every other script. */
function listenerFirst(
  http: State["http"],
  listener: string,
  id: string,
): Finding[] {
  const found: string[] = [];
  const scripts = elements(http.home.html, "script");
  const at = scripts.findIndex((n) => attr(n, "src") === "/csp-listener.js");
  if (at < 0)
    found.push(
      "no script loads /csp-listener.js from the consumer's own origin",
    );
  else {
    for (const a of ["async", "defer", "type"])
      if (attr(scripts[at], a) !== undefined)
        found.push(`the listener script has the ${a} attribute`);
    for (const n of scripts.slice(0, at))
      if (attr(n, "type") !== "module" || attr(n, "async") !== undefined)
        found.push(`a script comes before the listener: ${show(n)}`);
  }
  const { status, html } = http.listener;
  if (status !== 200)
    found.push(`the server answers /csp-listener.js with ${status}, not 200`);
  else if (html !== listener)
    found.push("/csp-listener.js is not the bytes of the listener");
  return found.map((message) => ({ id, message }));
}

/** CON-11: no issue of `pnpm peers check` names the package; an issue naming only others is not the statement's. */
function peers(p: State["peers"], id: string): Finding[] {
  const { status, text } = p.real;
  if (status === 0 || !text.includes(NAME)) return [];
  const issue = text.split("\n").find((l) => l.startsWith("✕")) ?? "an issue";
  return [
    {
      id,
      message: `pnpm peers check reports an issue that names ${NAME}: ${issue}`,
    },
  ];
}

/** CON-16: each app runs the lowest Svelte the peer range accepts, so CI runs the floor the package declares. Each
 * app pins its own Svelte, moved by hand when the floor rises, so each is read. */
function floor(s: State): Finding[] {
  const { peer, installed } = s.floor;
  const lowest = /^\^(\d+\.\d+\.\d+)$/.exec(peer)?.[1];
  if (!lowest)
    return [
      {
        id: "CON-16",
        message: `the peer range for svelte is ${peer}, not a caret range of one version`,
      },
    ];
  return [
    ["the consumer", installed],
    ...MEMBERS.map((m) => [`the ${m.label} app`, s[m.key].svelte]),
  ]
    .filter(([, version]) => version !== lowest)
    .map(([app, version]) => ({
      id: "CON-16",
      message: `${app} installs ${version ? `svelte ${version}` : "no svelte"}, not the peer range's lowest version ${lowest} (${peer})`,
    }));
}

/** CON-16's two values: the packed manifest's peer range for svelte ("none" when it has none) and the Svelte the copy
 * installed, or why the copy holds none. */
export function floorOf(
  copy: string,
  manifest: { peerDependencies?: Record<string, string> },
): State["floor"] | string {
  try {
    const { version } = JSON.parse(
      readFileSync(
        join(copy, "node_modules", "svelte", "package.json"),
        "utf8",
      ),
    ) as { version: string };
    return {
      peer: manifest.peerDependencies?.svelte ?? "none",
      installed: version,
    };
  } catch {
    return "the copy holds no installed svelte";
  }
}

/** What CON-14 reads from src/lib/faults.ts: each fault code with its English text, the fixed parts of STK-10's
 * development warning, and the entries it could not read. */
export interface FaultTexts {
  texts: Map<string, string>;
  /** The literal parts of the template `stickyWarning` returns, around the name it is given. */
  warning: string[];
  /** Properties of `texts` that are not a plain name with a plain printable-ASCII string without `"` or `\`: such a
   * text could reach the bundle escaped or split, where a substring search would not see it. */
  unread: string[];
}

/**
 * CON-14's texts: the `texts` object inside `faultLine` of src/lib/faults.ts, and the template `stickyWarning`
 * returns, read with TypeScript's parser, so a new fault is covered without a copied list. Nothing read when
 * `faultLine` holds no such object or `stickyWarning` returns no template.
 */
export function faultTexts(source: string): FaultTexts {
  const read: FaultTexts = { texts: new Map(), warning: [], unread: [] };
  const plain = (text: string) =>
    /^[\x20-\x7e]+$/.test(text) && !/["\\]/.test(text);
  const unwrap = (e: ts.Expression): ts.Expression =>
    ts.isParenthesizedExpression(e) ||
    ts.isAsExpression(e) ||
    ts.isSatisfiesExpression(e)
      ? unwrap(e.expression)
      : e;
  const readObject = (object: ts.ObjectLiteralExpression): void => {
    for (const p of object.properties) {
      const value =
        ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)
          ? unwrap(p.initializer)
          : undefined;
      if (value && ts.isStringLiteralLike(value) && plain(value.text))
        read.texts.set((p.name as ts.Identifier).text, value.text);
      else read.unread.push(p.getText());
    }
  };
  // The template's literal parts, each one the search must find as written
  const readWarning = (template: ts.TemplateExpression): void => {
    for (const part of [
      template.head,
      ...template.templateSpans.map((span) => span.literal),
    ])
      if (!part.text) continue;
      else if (plain(part.text)) read.warning.push(part.text);
      else read.unread.push(part.getText());
  };
  const visit = (node: ts.Node, inFaultLine: boolean): void => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "stickyWarning") {
      node.body?.statements.forEach((statement) => {
        const value =
          ts.isReturnStatement(statement) && statement.expression
            ? unwrap(statement.expression)
            : undefined;
        if (value && ts.isTemplateExpression(value)) readWarning(value);
      });
      return;
    }
    const here =
      inFaultLine ||
      (ts.isFunctionDeclaration(node) && node.name?.text === "faultLine");
    if (
      here &&
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "texts" &&
      node.initializer
    ) {
      const object = unwrap(node.initializer);
      if (ts.isObjectLiteralExpression(object)) readObject(object);
      else read.unread.push(node.getText());
      return;
    }
    ts.forEachChild(node, (child) => visit(child, here));
  };
  visit(
    ts.createSourceFile("faults.ts", source, ts.ScriptTarget.Latest, true),
    false,
  );
  return read;
}

// faultLine's production line starts with this; its presence shows the line, with its code, reached the bundle
const PRODUCTION_LINE = "SvelteDT: ";

/** CON-14: the production client build holds no fault text and no part of the warning's, faultLine's production line,
 * and every code as a string. */
function production(s: State): Finding[] {
  const { files, texts } = s.client;
  const bodies = [...files.values()];
  const found: string[] = [];
  if (!bodies.some((body) => body.includes(PRODUCTION_LINE)))
    found.push(`no file of the client build holds "${PRODUCTION_LINE}"`);
  for (const [path, body] of files)
    for (const part of s.client.warning)
      if (body.includes(part))
        found.push(`${path} holds the development text "${part}"`);
  for (const [code, text] of texts) {
    for (const [path, body] of files)
      if (body.includes(text))
        found.push(`${path} holds the development text "${text}"`);
    const quoted = new RegExp(`["'\`]${code}["'\`]`);
    if (!bodies.some((body) => quoted.test(body)))
      found.push(`no file of the client build holds the code ${code}`);
  }
  return found.map((message) => ({ id: "CON-14", message }));
}

// CON-27: Tailwind 4's output opens its theme layer with the first and names its own properties with the second
const TAILWIND = ["@layer theme", "--tw-"];

/** CON-27 or CON-38: no .css file of a member's production client build holds Tailwind's output. */
const noTailwind = (s: State, m: Member): Finding[] =>
  [...s[m.key].css].flatMap(([path, body]) =>
    TAILWIND.filter((mark) => body.includes(mark)).map((mark) => ({
      id: m.ids.css,
      message: `${path} holds Tailwind's output (${mark})`,
    })),
  );

/** CON-42: the Bootstrap app runs Bootstrap 5.3, the host PRD-T11 names, whatever an update of its pin brings. */
const bootstrapVersion = (s: State): Finding[] =>
  /^5\.3\.\d+$/.test(s.bootstrapVersion)
    ? []
    : [
        {
          id: "CON-42",
          message: `the Bootstrap app installs bootstrap ${s.bootstrapVersion}, not a 5.3 release (PRD-T11)`,
        },
      ];

// CON-43: a mark of each source the Bootstrap app's root layout imports, in its order (PRD-D9): Bootstrap 5.3's compiled
// CSS, the package's stylesheet, the app's own rule. Vite bundles the three into one file and keeps their order.
const BOOTSTRAP_MARK = "--bs-blue:#0d6efd";
const APP_MARK = ".app td";
const LOAD_ORDER = [BOOTSTRAP_MARK, ".sdt-", APP_MARK];

/** CON-43: the Bootstrap app's served list page links a stylesheet of its own build holding the three, unlayered. */
function bootstrapOrder(s: State): Finding[] {
  const { http, css } = s.bootstrap;
  const ordered = (body: string): boolean => {
    const at = LOAD_ORDER.map((mark) => body.indexOf(mark));
    return (
      !body.includes("@layer") &&
      at.every((i, n) => i >= 0 && (n === 0 || i > (at[n - 1] ?? i)))
    );
  };
  const linked = elements(http.home.html, "link")
    .filter((l) => attr(l, "rel") === "stylesheet")
    .map((l) => css.get((attr(l, "href") ?? "").replace(/^\.?\//, "")));
  return linked.some((body) => body !== undefined && ordered(body))
    ? []
    : [
        {
          id: "CON-43",
          message:
            "the Bootstrap app's list page links no stylesheet of its build that holds Bootstrap's rules, then the package's, then its own, unlayered",
        },
      ];
}

// CON-44: the Bootstrap app's own rules, CON-43's marks of Bootstrap 5.3's compiled CSS and of its src/app.css, which a
// passing CON-43 finds in its own build
const BOOTSTRAP_OWN = [BOOTSTRAP_MARK, APP_MARK];

/** CON-44 or CON-47: no .css file of the named apps' production client builds holds one of the `owner` app's marks. */
const noneOf = (
  id: string,
  owner: string,
  marks: readonly string[],
  apps: readonly (readonly [string, Map<string, string>])[],
): Finding[] =>
  apps.flatMap(([app, css]) =>
    [...css].flatMap(([path, body]) =>
      marks
        .filter((mark) => body.includes(mark))
        .map((mark) => ({
          id,
          message: `the ${app} app's ${path} holds a rule of the ${owner} app's own CSS (${mark})`,
        })),
    ),
  );

// CON-47: the plain app's own rule, its hook page's (CON-45), which its own build must hold for the mark to be trusted
const PLAIN_MARK = ".global-hook";

/** A member's statements, as the Tailwind 4 app's earlier ones read, in the spec's order. */
function memberFindings(s: State, m: Member): Finding[] {
  const app = s[m.key];
  return [
    ...memberInstall(s, m),
    ...listPage(app.http, m.ids.list),
    ...noStyle(app.http, m.ids.style),
    ...policy(app.http, m.ids.policy),
    ...listenerFirst(app.http, app.listener, m.ids.listener),
    ...types(app.types, m.ids.types),
    ...noTailwind(s, m),
  ];
}

/** Every statement over one state, in the spec's order. */
export function analyse(s: State): Finding[] {
  return [
    ...install(s),
    ...listPage(s.http, "CON-02"),
    ...listenerFirst(s.http, s.listener, "CON-05"),
    ...noStyle(s.http, "CON-03"),
    ...policy(s.http, "CON-04"),
    ...types(s.types, "CON-09"),
    ...peers(s.peers, "CON-11"),
    ...production(s),
    ...floor(s),
    ...MEMBERS.flatMap((m) => memberFindings(s, m)),
    ...bootstrapVersion(s),
    ...bootstrapOrder(s),
    ...noneOf("CON-44", "Bootstrap", BOOTSTRAP_OWN, [
      ["Tailwind 4", s.tailwindCss],
      ["plain", s.plain.css],
    ]),
    ...noneOf(
      "CON-47",
      "plain",
      [PLAIN_MARK],
      [
        ["Tailwind 4", s.tailwindCss],
        ["Bootstrap", s.bootstrap.css],
      ],
    ),
  ];
}

// CON-09's planted files, as svelte-check names them: the list page, and the Tailwind 4 app's query module, the one
// consumer file that imports ./query
const LIST_PAGE = "src/routes/+page.svelte";
const QUERY_MODULE = "src/lib/query-types.ts";

export const CANARIES: Canary[] = [
  ...(["dependencies", "devDependencies", "peerDependencies"] as const).map(
    (field): Canary => ({
      id: "CON-01",
      row: `${NAME} named in ${field} of the committed consumer/package.json`,
      // Before and after alike: only the naming, not a changed file, can give the finding
      plant: (s) => {
        const manifest = JSON.stringify({ [field]: { [NAME]: "link:.." } });
        return {
          ...s,
          before: { ...s.before, manifest },
          after: { ...s.after, manifest },
        };
      },
      found: true,
    }),
  ),
  {
    id: "CON-01",
    row: "the installed package resolving to a folder outside the copy",
    plant: (s) => ({ ...s, copy: { ...s.copy, real: "/repo/dist" } }),
    found: true,
  },
  {
    id: "CON-01",
    row: "an installed file that differs from the tarball's",
    plant: (s) => ({
      ...s,
      copy: {
        ...s.copy,
        files: new Map(s.copy.files).set("dist/index.js", Buffer.from("x")),
      },
    }),
    found: true,
  },
  ...(
    [
      ["no table (the render threw)", "<p>Internal Error</p>"],
      [
        "a table with a different caption",
        "<table><caption>x</caption></table>",
      ],
    ] as const
  ).map(([row, html]): Canary => ({
    id: "CON-02",
    row,
    plant: (s) => ({
      ...s,
      http: { ...s.http, home: { ...s.http.home, html } },
    }),
    found: true,
  })),
  ...(
    [
      [
        "the listener after the framework's bootstrap script",
        '<script nonce="n">boot()</script><script src="/csp-listener.js"></script>',
      ],
      [
        "the listener with an async attribute",
        '<script src="/csp-listener.js" async></script>',
      ],
    ] as const
  ).map(([row, html]): Canary => ({
    id: "CON-05",
    row,
    plant: (s) => ({
      ...s,
      http: {
        ...s.http,
        home: {
          ...s.http.home,
          html: `<html><head>${html}</head><body>${s.http.home.html}</body></html>`,
        },
      },
    }),
    found: true,
  })),
  {
    id: "CON-03",
    row: "SvelteKit's default page shell wrapper with a style attribute",
    plant: (s) => ({
      ...s,
      http: {
        ...s.http,
        missing: {
          ...s.http.missing,
          html: '<div style="display: contents"></div>',
        },
      },
    }),
    found: true,
  },
  {
    id: "CON-04",
    row: "'unsafe-inline' added to style-src",
    plant: (s) => ({
      ...s,
      http: {
        ...s.http,
        home: {
          ...s.http.home,
          csp: s.http.home.csp.replace(
            "style-src 'self'",
            "style-src 'self' 'unsafe-inline'",
          ),
        },
      },
    }),
    found: true,
  },
  {
    id: "CON-04",
    row: "the same nonce in two responses",
    plant: (s) => ({
      ...s,
      http: { ...s.http, again: { ...s.http.again, csp: s.http.home.csp } },
    }),
    found: true,
  },
  // One row per planted file, each given only that file's errors of the planted run, so each plant must be seen
  ...(
    [
      ["a page that passes rows={42} to DataTable gives an error", LIST_PAGE],
      [
        "a query module whose call of createLocalQuery passes rows: 42 gives an error",
        QUERY_MODULE,
      ],
    ] as const
  ).map(([row, file]): Canary => ({
    id: "CON-09",
    row,
    plant: (s) => ({
      ...s,
      types: {
        ...s.types,
        real: {
          ...s.types.planted,
          errors: s.types.planted.errors.filter((e) =>
            e.startsWith(`${file} `),
          ),
        },
      },
    }),
    found: true,
  })),
  {
    id: "CON-11",
    row: "a tarball whose peer range for svelte is above the installed version",
    plant: (s) => ({ ...s, peers: { ...s.peers, real: s.peers.planted } }),
    found: true,
  },
  {
    id: "CON-16",
    row: "a peer range raised above the Svelte version the consumer installs",
    plant: (s) => ({ ...s, floor: { ...s.floor, peer: "^5.99.0" } }),
    found: true,
  },
  {
    id: "CON-16",
    row: "a consumer that installs a Svelte above the peer range's lowest version",
    plant: (s) => ({ ...s, floor: { ...s.floor, installed: "5.99.0" } }),
    found: true,
  },
  // A member's pin left below the floor when the floor and the other apps' pins were raised
  ...MEMBERS.map((m): Canary => ({
    id: "CON-16",
    row: `the ${m.label} app installing a Svelte below the peer range's lowest version`,
    plant: (s) => ({ ...s, [m.key]: { ...s[m.key], svelte: "5.0.0" } }),
    found: true,
  })),
  {
    id: "CON-01",
    row: "a copy's lockfile without the tarball as the source",
    plant: (s) => ({
      ...s,
      copy: { ...s.copy, lock: "lockfileVersion: '9.0'\n" },
    }),
    found: true,
  },
  {
    id: "CON-14",
    row: "a fault's English text kept in a file of the production client build",
    plant: (s) => {
      const [path, body] = [...s.client.files][0] ?? ["none.js", ""];
      const text = [...s.client.texts.values()][0] ?? "";
      return {
        ...s,
        client: {
          ...s.client,
          files: new Map(s.client.files).set(path, `${body}"${text}"`),
        },
      };
    },
    found: true,
  },
  {
    id: "CON-14",
    row: "faultLine's production line dropped from the production client build",
    plant: (s) => ({
      ...s,
      client: {
        ...s.client,
        files: new Map(
          [...s.client.files].map(([path, body]) => [
            path,
            body.replaceAll(PRODUCTION_LINE, ""),
          ]),
        ),
      },
    }),
    found: true,
  },
  {
    id: "CON-14",
    row: "a fault code dropped from the production client build",
    plant: (s) => {
      const code = [...s.client.texts.keys()][0] ?? "";
      return {
        ...s,
        client: {
          ...s.client,
          files: new Map(
            [...s.client.files].map(([path, body]) => [
              path,
              body.replaceAll(code, ""),
            ]),
          ),
        },
      };
    },
    found: true,
  },
  ...MEMBERS.flatMap(memberCanaries),
  {
    id: "CON-42",
    row: "bootstrap 6.0.0 installed in the Bootstrap app",
    plant: (s) => ({ ...s, bootstrapVersion: "6.0.0" }),
    found: true,
  },
  {
    id: "CON-43",
    row: "the Bootstrap app's linked stylesheet wrapped in an @layer",
    plant: (s) => ({
      ...s,
      bootstrap: {
        ...s.bootstrap,
        css: new Map(
          [...s.bootstrap.css].map(([path, body]) => [
            path,
            `@layer x{${body}}`,
          ]),
        ),
      },
    }),
    found: true,
  },
  {
    id: "CON-43",
    row: "the plain app's list page served in the Bootstrap app's place",
    plant: (s) => ({ ...s, bootstrap: { ...s.bootstrap, http: s.plain.http } }),
    found: true,
  },
  {
    id: "CON-44",
    row: "one file of the plain app's client CSS planted with .app td{padding:4px}",
    plant: (s) => ({
      ...s,
      plain: {
        ...s.plain,
        css: new Map(s.plain.css).set("planted.css", ".app td{padding:4px}"),
      },
    }),
    found: true,
  },
  {
    id: "CON-44",
    row: "one file of the Tailwind 4 app's client CSS planted with --bs-blue:#0d6efd",
    plant: (s) => ({
      ...s,
      tailwindCss: new Map(s.tailwindCss).set(
        "planted.css",
        ":root{--bs-blue:#0d6efd}",
      ),
    }),
    found: true,
  },
  {
    id: "CON-47",
    row: "one file of the Bootstrap app's client CSS planted with .global-hook{padding:4px}",
    plant: (s) => ({
      ...s,
      bootstrap: {
        ...s.bootstrap,
        css: new Map(s.bootstrap.css).set(
          "planted.css",
          ".global-hook{padding:4px}",
        ),
      },
    }),
    found: true,
  },
  {
    id: "CON-47",
    row: "one file of the Tailwind 4 app's client CSS planted with .global-hook{padding:4px}",
    plant: (s) => ({
      ...s,
      tailwindCss: new Map(s.tailwindCss).set(
        "planted.css",
        ".global-hook{padding:4px}",
      ),
    }),
    found: true,
  },
];

/** One canary row per member statement read from files or HTTP (CON-20 to CON-27, CON-31 to CON-38), each planted in the
 * member's part. */
function memberCanaries(m: Member): Canary[] {
  const row = (
    id: string,
    text: string,
    part: (p: App) => Partial<App>,
  ): Canary => ({
    id,
    row: text,
    plant: (s) => ({ ...s, [m.key]: { ...s[m.key], ...part(s[m.key]) } }),
    found: true,
  });
  const page = (p: App, which: keyof App["http"], change: Partial<Page>) => ({
    http: { ...p.http, [which]: { ...p.http[which], ...change } },
  });
  return [
    row(
      m.ids.install,
      `${NAME} named in the committed consumer/${m.key}/package.json`,
      // Before and after alike: only the naming, not a changed file, can give the finding
      () => {
        const named = JSON.stringify({
          devDependencies: { [NAME]: "link:../.." },
        });
        return { manifest: { before: named, after: named } };
      },
    ),
    row(m.ids.list, `no table in the ${m.label} app's list page`, (p) =>
      page(p, "home", { html: "<p>Internal Error</p>" }),
    ),
    row(
      m.ids.style,
      `a style attribute in the ${m.label} app's 404 page`,
      (p) =>
        page(p, "missing", { html: '<div style="display: contents"></div>' }),
    ),
    row(
      m.ids.policy,
      `'unsafe-inline' added to the ${m.label} app's style-src`,
      (p) =>
        page(p, "home", {
          csp: p.http.home.csp.replace(
            "style-src 'self'",
            "style-src 'self' 'unsafe-inline'",
          ),
        }),
    ),
    row(
      m.ids.listener,
      `the ${m.label} app's listener after the framework's bootstrap script`,
      (p) =>
        page(p, "home", {
          html: `<html><head><script nonce="n">boot()</script><script src="/csp-listener.js"></script></head><body>${p.http.home.html}</body></html>`,
        }),
    ),
    row(
      m.ids.types,
      `the type report of a ${m.label} page that passes rows={42} to DataTable, as the real run plants it`,
      (p) => ({
        types: { ...p.types, real: p.types.planted },
      }),
    ),
    row(
      m.ids.css,
      `Tailwind's theme layer in a file of the ${m.label} client CSS`,
      (p) => ({
        css: new Map(p.css).set("planted.css", "@layer theme{}"),
      }),
    ),
  ];
}

/** The first lines a failed command printed, without colour, for the details of a could-not-check. */
const lines = (r: { stdout: string; stderr: string }): string[] =>
  `${r.stdout}${r.stderr}`
    .replace(COLOUR, "")
    .split("\n")
    .filter((l) => l.trim())
    .slice(0, 10);

/** Every file under `dir` by its path, as the bytes it holds. */
function readTree(dir: string): Contents {
  const files: Contents = new Map();
  for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }))
    if (!statSync(join(dir, f)).isDirectory())
      files.set(f, readFileSync(join(dir, f)));
  return files;
}

/** Every file ending in `ext` (CON-14: .js, CON-27: .css) of a production client build by its path under `dir`, as
 * text; none when there is no such folder. */
export function clientFiles(dir: string, ext = ".js"): Map<string, string> {
  const files = new Map<string, string>();
  if (!existsSync(dir)) return files;
  for (const [path, bytes] of readTree(dir))
    if (path.endsWith(ext)) files.set(path, bytes.toString("utf8"));
  return files;
}

/** The files git tracks under `consumer/` copied to `dest` without that prefix; how many, or undefined on a git error. */
function copyTracked(root: string, dest: string): number | undefined {
  const ls = spawnSync(
    "git",
    ["-C", root, "ls-files", "-z", "--", "consumer"],
    {
      encoding: "utf8",
      env: childEnv(),
    },
  );
  if (ls.status !== 0) return undefined;
  const files = ls.stdout.split("\0").filter(Boolean);
  for (const f of files) {
    const to = join(dest, f.slice("consumer/".length));
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(root, f), to);
  }
  return files.length;
}

const committed = (root: string): Committed => ({
  manifest: readFileSync(join(root, "consumer", "package.json"), "utf8"),
  lock: readFileSync(join(root, "consumer", "pnpm-lock.yaml"), "utf8"),
});

/** The report in `svelte-check --output machine` text, or undefined when it did not report on any file. */
export function parseTypeReport(out: string): TypeReport | undefined {
  const done = /^\d+ COMPLETED (\d+) FILES (\d+) ERRORS /m.exec(out);
  if (!done) return undefined;
  const errors = [
    ...out.matchAll(/^\d+ ERROR "([^"]*)" (\d+:\d+) "(.*)"$/gm),
  ].map((m) => `${m[1]} ${m[2]} "${m[3]}"`);
  return errors.length === Number(done[2])
    ? { files: Number(done[1]), errors }
    : undefined;
}

/** The peer report of a `pnpm peers check` run, or undefined when it printed neither of pnpm's two verdicts. */
export function parsePeerReport(r: {
  status: number | null;
  stdout: string;
}): PeerReport | undefined {
  return r.status !== null &&
    /No peer dependency issues found|Issues with peer dependencies found/.test(
      r.stdout,
    )
    ? { status: r.status, text: r.stdout }
    : undefined;
}

/** svelte-check in the copy, with its own configuration and tsconfig (CON-09). */
function typeCheck(copy: string): TypeReport | undefined {
  const r = run(
    join(copy, "node_modules", ".bin", "svelte-check"),
    [
      "--tsconfig",
      "./tsconfig.json",
      "--config",
      "vite.config.js",
      "--output",
      "machine",
    ],
    copy,
  );
  return parseTypeReport(r.stdout);
}

/** A free port on the loopback address. */
const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer().once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
const answer = async (url: string): Promise<Page> => {
  const r = await fetch(url, {
    redirect: "manual",
    headers: { accept: "text/html" },
    signal: AbortSignal.timeout(10_000),
  });
  return {
    status: r.status,
    csp: r.headers.get("content-security-policy") ?? "",
    html: await r.text(),
  };
};

/** An app's production server on a free port, asked for the three pages; the server is stopped afterwards. `name`
 * names the app in what it returns when it could not ask. */
async function serve(
  copy: string,
  name: string,
): Promise<State["http"] | string> {
  const port = await freePort();
  const server = spawn(process.execPath, ["build"], {
    cwd: copy,
    env: { ...childEnv(), HOST: "127.0.0.1", PORT: String(port) },
    stdio: "ignore",
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let tries = 0; tries < 60; tries++) {
      try {
        return {
          home: await answer(`${base}/`),
          again: await answer(`${base}/`),
          missing: await answer(`${base}/no-such-page`),
          listener: await answer(`${base}/csp-listener.js`),
        };
      } catch {
        if (server.exitCode !== null) return `the ${name} server exited`;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    return `the ${name} server did not answer within 15 s`;
  } finally {
    server.kill();
  }
}

/** The planted tarball's raised peer range was reported: the check failed, naming the package and that range (a
 * failure for another package's peer, or another range, would let a check that never saw it pass as having seen it). */
const plantedSeen = (p: State["peers"]): boolean =>
  p.planted.status !== 0 &&
  p.planted.text.includes(NAME) &&
  p.planted.text.includes(RAISED);

/** Why a member's part cannot be checked, or undefined: the guards the Tailwind 4 app's part has, and its CSS. */
function memberUnread(s: State, m: Member): string | undefined {
  const p = s[m.key];
  const app = `the ${m.label} app`;
  if (p.http.missing.status !== 404)
    return `${app}'s /no-such-page answered ${p.http.missing.status}`;
  if (!p.types.real.files || !p.types.planted.files)
    return `the type check read no file of ${app}`;
  if (!p.css.size) return `${app}'s client build holds no .css file`;
  return undefined;
}

/** Why CON-27's marks cannot be trusted, or undefined: they are read from Tailwind's real output, so a Tailwind that
 * wrote other ones cannot pass CON-27 unseen. */
function marksUnseen(s: State): string | undefined {
  const bodies = [...s.tailwindCss.values()];
  const unseen = TAILWIND.filter(
    (mark) => !bodies.some((b) => b.includes(mark)),
  );
  return unseen.length
    ? `the Tailwind 4 app's client CSS holds no ${unseen.join(" and no ")}: CON-27's marks are not Tailwind's output`
    : undefined;
}

/** The verdict on one state: the statements, then the canary rows that show they can fail. */
export function verdict(s: State): Result {
  if (s.http.missing.status !== 404)
    return result(CANNOT, `/no-such-page answered ${s.http.missing.status}`);
  if (!plantedSeen(s.peers))
    return result(
      CANNOT,
      "pnpm peers check did not report the planted peer range",
    );
  if (!s.types.real.files || !s.types.planted.files)
    return result(CANNOT, "the type check read no file of the consumer copy");
  if (
    !s.client.texts.size ||
    !s.client.warning.length ||
    s.client.unread.length
  )
    return result(
      CANNOT,
      "src/lib/faults.ts: faultLine's texts or stickyWarning's template could not be read in full",
      s.client.unread,
    );
  if (!s.client.files.size)
    return result(CANNOT, "the consumer's client build holds no .js file");
  for (const m of MEMBERS) {
    const why = memberUnread(s, m);
    if (why) return result(CANNOT, why);
  }
  if (!s.bootstrapVersion)
    return result(
      CANNOT,
      "the copy's Bootstrap app holds no installed bootstrap",
    );
  const marks = marksUnseen(s);
  if (marks) return result(CANNOT, marks);
  if (![...s.plain.css.values()].some((body) => body.includes(PLAIN_MARK)))
    return result(
      CANNOT,
      `the plain app's client CSS holds no ${PLAIN_MARK}: CON-47's mark is not its own rule`,
    );
  const findings = analyse(s);
  if (findings.length)
    return result(
      FINDING,
      `${findings.length} finding(s)`,
      findings.map((f) => `${f.id} ${f.message}`),
    );
  const missed = missedRows(s, CANARIES, analyse);
  if (missed.length)
    return result(
      CANNOT,
      "a canary row did not give its stated result",
      missed,
    );
  return result(
    PASS,
    "the packed package installed into the consumer copy; canaries found",
  );
}

/**
 * CON-01's add of the tarball `tgz` as a development dependency; at the workspace root (`root`) with pnpm's `-w`, which
 * a workspace of more than one member requires there (ERR_PNPM_ADDING_TO_ROOT, MEASURED 2026-12-04, pnpm 12.19.0).
 */
const addTarball = (tgz: string, root: boolean): string[] => [
  "add",
  "-D",
  "--prefer-offline",
  ...(root ? ["-w"] : []),
  tgz,
];

/** The packed package installed into a built copy of the consumer, as the checks and the browser tests read it. */
export interface Prepared {
  made: { contents: Contents; tgz: string };
  copy: string;
  /** Where the copy's node_modules/@coding_doc/sveltedt link leads, and each member's <key>/node_modules one. */
  real: string;
  reals: Record<MemberKey, string>;
}

/**
 * Pack, copy the tracked consumer/, install from its lockfile, add the tarball to the Tailwind 4 app and to each member
 * app, build them: or why one step could not run.
 */
export function prepare(root: string, dir: string): Prepared | Result {
  const made = packed(root, dir);
  if (typeof made === "string") return result(CANNOT, made);
  const copy = join(dir, "copy");
  if (!copyTracked(root, copy))
    return result(CANNOT, "no file is tracked under consumer/");
  const pnpm = binaryOf("pnpm");
  const steps: [string, string, string[], string][] = [
    [
      "pnpm install",
      pnpm,
      ["install", "--frozen-lockfile", "--prefer-offline"],
      copy,
    ],
    ["pnpm add", pnpm, addTarball(made.tgz, true), copy],
    ...MEMBERS.map((m): [string, string, string[], string] => [
      `pnpm add in ${m.key}/`,
      pnpm,
      addTarball(made.tgz, false),
      join(copy, m.key),
    ]),
    // The build writes SvelteKit's generated tsconfig, which the consumer's extends (CON-09)
    ["vite build", join(copy, "node_modules", ".bin", "vite"), ["build"], copy],
    ...MEMBERS.map((m): [string, string, string[], string] => [
      `vite build in ${m.key}/`,
      join(copy, m.key, "node_modules", ".bin", "vite"),
      ["build"],
      join(copy, m.key),
    ]),
  ];
  for (const [name, cmd, args, cwd] of steps) {
    const r = run(cmd, args, cwd);
    if (r.status !== 0)
      return result(
        CANNOT,
        `${name} exited ${r.status ?? "without a status"} in the consumer copy${cmd === pnpm ? " (no registry or warm store?)" : ""}`,
        lines(r),
      );
  }
  const linked = (app: string): string | undefined => {
    try {
      return realpathSync(join(app, "node_modules", NAME));
    } catch {
      return undefined;
    }
  };
  const real = linked(copy);
  if (!real) return result(CANNOT, `the copy holds no installed ${NAME}`);
  const reals = {} as Prepared["reals"];
  for (const m of MEMBERS) {
    const linkedTo = linked(join(copy, m.key));
    if (!linkedTo)
      return result(
        CANNOT,
        `the copy's ${m.label} app holds no installed ${NAME}`,
      );
    reals[m.key] = linkedTo;
  }
  return { made, copy, real, reals };
}

/** CON-09's canary: the list page with a number where the table's rows go, or undefined if it has no `rows={visible}`. */
export function plantRows(source: string): string | undefined {
  return source.includes("rows={visible}")
    ? source.replace("rows={visible}", "rows={42}")
    : undefined;
}

/** CON-09's canary: the query module with a number where createLocalQuery's rows go, or undefined if it has no
 * `rows: orders`. */
export function plantQuery(source: string): string | undefined {
  return source.includes("rows: orders")
    ? source.replace("rows: orders", "rows: 42")
    : undefined;
}

/** A file of an app's folder and how its canary plants it, or undefined when it holds nothing to plant. */
type Plant = [file: string, plant: (source: string) => string | undefined];

/** CON-09's, CON-25's or CON-36's two type reports for an app folder: its own, then with each of its `plants` planted
 * (rows={42} in its list page; in the Tailwind 4 app, rows: 42 in its query module too). */
function typeReports(
  app: string,
  id: string,
  plants: Plant[],
): State["types"] | Result {
  const real = typeCheck(app);
  const files = [];
  for (const [file, plant] of plants) {
    const path = join(app, file);
    const source = readFileSync(path, "utf8");
    const planted = plant(source);
    if (planted === undefined)
      return result(CANNOT, `${id}'s canary found nothing to plant in ${file}`);
    files.push({ path, source, planted });
  }
  for (const f of files) writeFileSync(f.path, f.planted);
  const planted = typeCheck(app);
  for (const f of files) writeFileSync(f.path, f.source);
  if (!real || !planted)
    return result(
      CANNOT,
      `svelte-check exited without a report in the consumer copy (${id})`,
    );
  return { real, planted };
}

/** The Tailwind 4 app's project in the copy's workspace, by the `name` of its manifest: CON-11's. */
export const PROJECT = "sveltedt-consumer";

/** The peer report of the Tailwind 4 app at `copy`, the check run for it alone, or undefined without one. */
export const peerReport = (copy: string): PeerReport | undefined =>
  parsePeerReport(
    run(binaryOf("pnpm"), ["--filter", PROJECT, "peers", "check"], copy),
  );

/** CON-11's two peer reports for the Tailwind 4 app: with the real tarball, then with `tgz` (a raised peer range) added. */
function peerReports(copy: string, tgz: string): State["peers"] | Result {
  const pnpm = binaryOf("pnpm");
  const peersCheck = () => peerReport(copy);
  const real = peersCheck();
  const added = run(pnpm, addTarball(tgz, true), copy);
  const planted = added.status === 0 ? peersCheck() : undefined;
  if (!real || !planted)
    return result(
      CANNOT,
      `pnpm peers check gave no report for ${PROJECT} in the consumer copy`,
      lines(added),
    );
  return { real, planted };
}

// CON-11's planted peer range for svelte, above any Svelte 5 the consumer installs
const RAISED = "^6.0.0";

/** The tarball with its peer range for svelte raised to ^6.0.0 (CON-11's planted row). */
function raisedPeer(
  made: Prepared["made"],
  manifest: { peerDependencies?: Record<string, string> },
  dir: string,
): string {
  const raised = {
    ...manifest,
    peerDependencies: { ...manifest.peerDependencies, svelte: RAISED },
  };
  return planted(
    new Map(made.contents).set(
      "package.json",
      Buffer.from(JSON.stringify(raised)),
    ),
    dir,
    "peer6",
  );
}

/** The version of the package `name` installed in the app folder `app`, or "" when it holds none. */
export function installedVersion(app: string, name: string): string {
  const manifest = join(app, "node_modules", name, "package.json");
  if (!existsSync(manifest)) return "";
  const { version } = JSON.parse(readFileSync(manifest, "utf8")) as {
    version?: unknown;
  };
  return typeof version === "string" ? version : "";
}

/** A member's committed manifest in the checkout, consumer/<key>/package.json. */
const memberManifest = (root: string, m: Member): string =>
  readFileSync(join(root, "consumer", m.key, "package.json"), "utf8");

export async function check(root: string): Promise<Result> {
  const dir = mkdtempSync(join(tmpdir(), "consumer-"));
  try {
    const prepared = prepare(root, dir);
    if (isResult(prepared)) return prepared;
    // After the preparation, which reads nothing but the tracked files: a missing lockfile ends it, not this read
    const before = committed(root);
    // Each member's parts, read in the order the steps must run in; a loop that can fail sets every key or returns
    type ByMember<T> = Record<MemberKey, T>;
    const manifestsBefore = byMember((m) => memberManifest(root, m));
    const { made, copy, real, reals } = prepared;
    const folder = (m: Member): string => join(copy, m.key);
    const typed = typeReports(copy, "CON-09", [
      [LIST_PAGE, plantRows],
      [QUERY_MODULE, plantQuery],
    ]);
    if (isResult(typed)) return typed;
    const memberTypes = {} as ByMember<State["types"]>;
    for (const m of MEMBERS) {
      const t = typeReports(folder(m), m.ids.types, [[LIST_PAGE, plantRows]]);
      if (isResult(t)) return t;
      memberTypes[m.key] = t;
    }
    const http = await serve(copy, "Tailwind 4 app's");
    if (typeof http === "string") return result(CANNOT, http);
    const memberHttp = {} as ByMember<State["http"]>;
    for (const m of MEMBERS) {
      const h = await serve(folder(m), `${m.label} app's`);
      if (typeof h === "string") return result(CANNOT, h);
      memberHttp[m.key] = h;
    }
    // What the real tarball installed, read before CON-11's peer check replaces it with a planted one
    const installedCopy: Copy = {
      dir: realpathSync(copy),
      real,
      files: readTree(real),
      tarball: made.contents,
      lock: readFileSync(join(copy, "pnpm-lock.yaml"), "utf8"),
      tarballName: made.tgz.slice(dir.length + 1),
    };
    const memberFiles = byMember((m) => readTree(reals[m.key]));
    const memberSvelte = byMember((m) => installedVersion(folder(m), "svelte"));
    const manifest = JSON.parse(
      made.contents.get("package.json")?.toString() ?? "",
    ) as {
      peerDependencies?: Record<string, string>;
    };
    const floorState = floorOf(copy, manifest);
    if (typeof floorState === "string") return result(CANNOT, floorState);
    const tgz6 = raisedPeer(made, manifest, dir);
    const peerState = peerReports(copy, tgz6);
    if (isResult(peerState)) return peerState;
    const apps = byMember((m): App => ({
      manifest: {
        before: manifestsBefore[m.key],
        after: memberManifest(root, m),
      },
      real: reals[m.key],
      files: memberFiles[m.key],
      listener: readFileSync(
        join(folder(m), "static", "csp-listener.js"),
        "utf8",
      ),
      http: memberHttp[m.key],
      types: memberTypes[m.key],
      svelte: memberSvelte[m.key],
      css: clientFiles(join(folder(m), "build", "client"), ".css"),
    }));
    return verdict({
      before,
      after: committed(root),
      http,
      listener: readFileSync(join(copy, "static", "csp-listener.js"), "utf8"),
      types: typed,
      peers: peerState,
      floor: floorState,
      copy: installedCopy,
      client: {
        files: clientFiles(join(copy, "build", "client")),
        ...faultTexts(
          readFileSync(join(root, "src", "lib", "faults.ts"), "utf8"),
        ),
      },
      tailwindCss: clientFiles(join(copy, "build", "client"), ".css"),
      bootstrapVersion: installedVersion(join(copy, "bootstrap"), "bootstrap"),
      ...apps,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

await scriptMain("check-consumer", import.meta.url, check);
