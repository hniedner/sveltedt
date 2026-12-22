// ESLint for the repository's scripts and Svelte components. The reasons are in
// docs/decisions/001-quality-tooling.md or beside the rule.
// This file stays JavaScript: ESLint would need a further dependency (jiti) to load a TypeScript config.
import js from "@eslint/js";
import compat from "eslint-plugin-compat";
import svelte from "eslint-plugin-svelte";
import ts from "typescript-eslint";
import vitest from "@vitest/eslint-plugin";
import playwright from "eslint-plugin-playwright";

// The Node globals the .mjs scripts use, listed by hand instead of a package: a missing name fails loudly.
const node = {
  Buffer: "readonly",
  URL: "readonly",
  console: "readonly",
  process: "readonly",
  setTimeout: "readonly",
  structuredClone: "readonly",
};

// Method section 5 (complexity) and PRD-S1 (no eval, new Function or string timers), for every script.
// For .ts the preset brings @typescript-eslint/no-implied-eval, which knows types, in place of the core rule.
const shared = {
  complexity: ["error", 20],
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
};
// The library's length limits (the owner, 2026-12-22), blank lines and script comments not
// counted (a component's markup and style comments are): a file, and a function
const maxLines = (max) => ({
  "max-lines": ["error", { max, skipBlankLines: true, skipComments: true }],
});
const maxLinesPerFunction = (max) => ({
  "max-lines-per-function": [
    "error",
    { max, skipBlankLines: true, skipComments: true },
  ],
});
// No inline configuration: a comment cannot switch a rule off.
const linterOptions = {
  noInlineConfig: true,
  reportUnusedDisableDirectives: "error",
};

// What to write instead, shared by the bans below: every ban message names it (the reader is often a coding agent).
// Each text holds in a library component, a site component and a script. The markup bans fire only in components.
const asText =
  "set textContent, or write the value as text in markup ({value})";
const element =
  "take the element with bind:this and pass it to a function in a .ts or .svelte.ts module, run from an $effect";
const styleProps =
  "use a class (sdt-... in the library), or set el.style properties from an $effect";
const noFiles =
  "use classes whose rules sit in the stylesheet of the package (src/lib/styles.css, its classes start with sdt-) or of the site (site/src/app.css), and an imported module for code";
const sheetClasses =
  "use classes whose rules sit in the stylesheet of the package (src/lib/styles.css, its classes start with sdt-) or of the site (site/src/app.css)";
// Markup a component may not use. PRD-G2(b): forms the mutation tool does not mutate (the spread, which only the
// library's components may not use, is below the list). PRD-S1: a style attribute
// in any case on any element (the plugin's svelte/no-inline-styles, not enabled, checks only lowercase style on plain
// HTML elements), the {style} shorthand and style, link or script elements. PRD-S1 and PRD-B19: no svelte:head.
// PRD-T3: no <style> block. PRD-S2: no srcdoc, innerHTML or outerHTML attribute.
const markupBans = [
  [
    "SvelteDirective[kind='Class']",
    "class: directive (PRD-G2 b): use a class attribute expression",
  ],
  ["SvelteDirective[kind='Action']", `use: action (PRD-G2 b): ${element}`],
  [
    "SvelteDirective[kind='Binding']:not([key.name.name='this'])",
    "bind: other than bind:this (PRD-G2 b): on an element set the attribute it binds (value, checked) and update from oninput or onchange; on a component pass a prop down and a callback up",
  ],
  [
    "SvelteStyleDirective",
    `style: directive (PRD-G2 b, PRD-S1): ${styleProps}`,
  ],
  ["SvelteAttachTag", `{@attach} (PRD-G2 b): ${element}`],
  [
    "SvelteAttribute[key.name=/^style$/i]",
    `style attribute (PRD-S1): ${styleProps}`,
  ],
  [
    "SvelteShorthandAttribute[key.name=/^style$/i]",
    `{style} shorthand (PRD-S1): ${styleProps}`,
  ],
  [
    "SvelteElement[kind='special'][name.name='svelte:head']",
    "svelte:head (PRD-S1, PRD-B19): set the title and meta in the page's own HTML (the application's head)",
  ],
  [
    "SvelteStyleElement",
    "<style> block (PRD-T3, PRD-T15): use classes, and write their rules in the stylesheet of the package (src/lib/styles.css, its classes start with sdt-) or of the site (site/src/app.css)",
  ],
  [
    "SvelteElement[kind='html'][name.name=/^(style|link|script)$/i]",
    `style, link or script element (PRD-S1): ${noFiles}`,
  ],
  [
    "SvelteElement[name.name='svelte:element'] > SvelteStartTag > SvelteAttribute[key.name='this'][value.0.value=/^(style|link|script)$/i]",
    `svelte:element as style, link or script (PRD-S1): ${noFiles}`,
  ],
  [
    "SvelteSpecialDirective[kind='this'][expression.value=/^(style|link|script)$/i]",
    `svelte:element this={...} as style, link or script (PRD-S1): ${noFiles}`,
  ],
  [
    ":matches(SvelteAttribute, SvelteShorthandAttribute)[key.name=/^srcdoc$/i]",
    "srcdoc attribute (PRD-S2): write the page as a file or element, never as a string",
  ],
  [
    ":matches(SvelteAttribute, SvelteShorthandAttribute)[key.name=/^(innerHTML|outerHTML)$/]",
    `innerHTML or outerHTML attribute (PRD-S2: a custom element sets it as a property): ${asText}`,
  ],
].map(([selector, message]) => ({ selector, message }));
// PRD-G2(b) for the library alone: the mutation tool mutates only src/lib, so a site component may spread a helper's
// prop set, as the consumer apps and the guides do (they are outside this config) (#467)
const spreadBan = {
  selector: "SvelteSpreadAttribute",
  message: "spread attribute (PRD-G2 b): write each attribute out",
};
// The one ban the site's test files and the planting helper of the hydration tests may break (below)
const DOMPARSER =
  "DOMParser (PRD-S2): to check markup, assert on the rendered DOM or its text in a site test; to show a value, set textContent";
// The one ban POL-06's spec may break (below)
const INSERT_ADJACENT =
  "insertAdjacentHTML (PRD-S2): use insertAdjacentText or insertAdjacentElement";
// Code no file may hold: every .js, .mjs and .ts file and every component, the repository's scripts included.
// PRD-S1: no injected style, link or script. PRD-S2: no raw HTML, through a property, an object literal, an
// attribute, or an inserting or parsing call. PRD-T3 (with PRD-S1): no constructed or inserted style sheet.
const scriptBans = [
  [
    "CallExpression[callee.property.name='setAttribute'][arguments.0.value=/^style$/i]",
    "setAttribute style (PRD-S1): set el.style properties",
  ],
  [
    "CallExpression[callee.property.name='createElement'][arguments.0.value=/^(style|link|script)$/i]",
    `createElement of style, link or script (PRD-S1): ${noFiles}`,
  ],
  [
    "CallExpression[callee.property.name='createElementNS'][arguments.1.value=/^(style|link|script)$/]",
    `createElementNS of style, link or script (PRD-S1): ${noFiles}`,
  ],
  [
    "CallExpression[callee.property.name='setAttribute'][arguments.0.value=/^(srcdoc|on\\w+)$/i]",
    "setAttribute srcdoc or an on* handler (PRD-S1, PRD-S2: script or markup from a string): for a handler pass a function (addEventListener in script, onclick={fn} in markup); for srcdoc write the page as a file or element, never as a string",
  ],
  [
    "AssignmentExpression:matches([left.property.name=/^(innerHTML|outerHTML|srcdoc)$/], [left.property.value=/^(innerHTML|outerHTML|srcdoc)$/])",
    `assigning innerHTML, outerHTML or srcdoc (PRD-S2): ${asText}`,
  ],
  [
    "ObjectExpression > Property:matches([key.name=/^(innerHTML|outerHTML|srcdoc)$/], [key.value=/^(innerHTML|outerHTML|srcdoc)$/])",
    `innerHTML, outerHTML or srcdoc in an object literal (PRD-S2): ${asText}`,
  ],
  [
    "Identifier[name=/^(setHTMLUnsafe|parseHTMLUnsafe|createContextualFragment)$/]",
    `setHTMLUnsafe, parseHTMLUnsafe or createContextualFragment (PRD-S2): ${asText}`,
  ],
  ["Identifier[name='DOMParser']", DOMPARSER],
  [
    "Identifier[name=/^(setHTML|createRawSnippet)$/]",
    `setHTML or createRawSnippet (PRD-S2: markup from a value): ${asText}`,
  ],
  [
    "Identifier[name=/^(CSSStyleSheet|adoptedStyleSheets)$/]",
    `constructed or inserted style sheet (PRD-S1, PRD-T3): ${sheetClasses}`,
  ],
  [
    "MemberExpression[property.name=/^(insertRule|addRule)$/]",
    `a rule inserted into a style sheet (PRD-S1, PRD-T3): ${sheetClasses}`,
  ],
  [
    "MemberExpression[property.name=/^(write|writeln)$/]:matches([object.name=/^(document|ownerDocument|contentDocument)$/], [object.property.name=/^(document|ownerDocument|contentDocument)$/])",
    `document.write (PRD-S2): ${asText}`,
  ],
  ["Identifier[name='insertAdjacentHTML']", INSERT_ADJACENT],
  [
    "CallExpression[callee.property.name='execCommand'][arguments.0.value=/^inserthtml$/i]",
    `execCommand insertHTML (PRD-S2): ${asText}`,
  ],
  [
    "MemberExpression[property.name='parseHTML']:matches([object.name='Document'], [object.property.name='Document'])",
    `Document.parseHTML (PRD-S2: markup from a value): ${asText}`,
  ],
  // Every sink name of the bans above, in brackets, except innerHTML, outerHTML and srcdoc, whose bans read the quoted
  // form themselves (reading them is allowed): keep the list in step with them.
  [
    "MemberExpression[computed=true][property.value=/^(insertAdjacentHTML|setHTML|setHTMLUnsafe|parseHTML|parseHTMLUnsafe|createContextualFragment|createRawSnippet|DOMParser|write|writeln|execCommand|setAttribute|createElement|createElementNS|CSSStyleSheet|adoptedStyleSheets|insertRule|addRule)$/]",
    "a sink name in brackets (PRD-S1, PRD-S2, PRD-T3): do not use the sink; the ban of the same name written with a dot says what to write instead",
  ],
].map(([selector, message]) => ({ selector, message }));

// THEME-08: classes handled from a script, out of sight of the class-literal ban below; for the library's source only.
// A name is matched as a string or as a template without substitutions (quasis.0 is then the whole name).
const classFromScript =
  "classList, className or a class attribute set from a script (THEME-08: the class-literal ban of PRD-T15 reads markup only): write the class in the markup's class attribute, from state (an sdt- class or a hook prop's value)";
const named = (path, re) =>
  `:matches([${path}.value=${re}], [${path}.expressions.length=0][${path}.quasis.0.value.cooked=${re}])`;
const classBans = [
  [
    `MemberExpression[property.name='classList'], MemberExpression${named("property", "/^classList$/")}`,
  ],
  [
    `AssignmentExpression[left.property.name='className'], AssignmentExpression${named("left.property", "/^className$/")}`,
  ],
  ["ObjectPattern > Property[computed=false][key.name='classList']"],
  [
    `CallExpression[callee.property.name='setAttribute']${named("arguments.0", "/^class$/i")}`,
  ],
  [
    `CallExpression[callee.property.name='setAttributeNS']${named("arguments.1", "/^class$/i")}`,
  ],
].map(([selector]) => ({ selector, message: classFromScript }));

// PRD-T15: every class the library's markup writes as a literal is sdt or sdt-*: a class attribute's text, and in its
// expression a string, a template's text or an object's key, at any depth of an array, &&, ||, ?? or ?:. A value from a
// hook prop (column.class, headerClass, rowClass, cellClass) is no literal and passes; a class: directive is banned
// in markupBans. Svelte copies the markup into the built package as written, so the source holds the package too.
// Text beside a {value} or ${value} is read by its place: before one it may end in a name's sdt- start (sdt-{kind}),
// after one it may go on with the value's name (sdt-{x}-end); every whole name in it is sdt or sdt-*.
const N = "sdt(-[a-z0-9-]+)?";
const START = "sdt-[a-z0-9-]*";
const GOES_ON = "[a-z0-9-]*";
const SDT = `/^\\s*(${N}(\\s+${N})*)?\\s*$/`;
const textBans = (node, attribute) =>
  [
    [":first-child:last-child", SDT],
    [":first-child:not(:last-child)", `/^\\s*(${N}\\s+)*(${START})?$/`],
    [":last-child:not(:first-child)", `/^${GOES_ON}(\\s+${N})*\\s*$/`],
    [
      ":not(:first-child):not(:last-child)",
      `/^${GOES_ON}(\\s+${N})*(\\s+(${START})?)?$/`,
    ],
  ].map(([at, re]) => `${node}${at}:not([${attribute}=${re}])`);
const inClass = "SvelteAttribute[key.name=/^class$/i]";
const OBJECT =
  ":matches(SvelteMustacheTag, ArrayExpression, LogicalExpression, ConditionalExpression) > ObjectExpression > Property";
const classLiterals = [
  ...textBans(`${inClass} > SvelteLiteral`, "value"),
  ...textBans(`${inClass} TemplateLiteral > TemplateElement`, "value.cooked"),
  ...[
    "SvelteMustacheTag > Literal.expression",
    "ArrayExpression > Literal",
    "LogicalExpression > Literal",
    "ConditionalExpression > Literal.consequent",
    "ConditionalExpression > Literal.alternate",
    `${OBJECT} > Literal.key`,
  ].map((at) => `${inClass} ${at}[value=type(string)]:not([value=${SDT}])`),
  `${inClass} ${OBJECT}[computed=false] > Identifier.key:not([name=${SDT}])`,
].map((selector) => ({
  selector,
  message:
    "a class that is not sdt or sdt-* (PRD-T15): the library's own classes start with sdt-; an application's class comes from a hook prop (column.class, headerClass, rowClass, cellClass)",
}));

// EXP-07 (PRD-S3): the library's source (its tests aside) starts no request, sets no cookie, uses no web storage and
// starts no download; data comes in through the props and goes out through the application's `send`. A name below is
// banned as any identifier, so a global call, a member of window, globalThis, self, navigator or document and a
// destructured name are all caught; the bracket form is the MemberExpression[computed=true] ban, the globals `open`
// and `history` the no-restricted-globals block below. A name reached through a variable or built from strings is
// left to review. The stylesheet's url(), src() and image-set() are EXP-07's finding in stylelint.config.mjs, its
// @import THEME-04's.
const S3 =
  "a request, a cookie, web storage or a download (PRD-S3, EXP-07): the table, the local data source and the connection helper start none; data comes in through the props and goes out through the application's send";
const S3_NAMES =
  "fetch|XMLHttpRequest|WebSocket|WebTransport|EventSource|RTCPeerConnection|sendBeacon|Worker|SharedWorker|serviceWorker|importScripts|cookie|cookieStore|localStorage|sessionStorage|indexedDB|caches|createObjectURL|showSaveFilePicker|showOpenFilePicker|showDirectoryPicker|fetchLater|WebSocketStream|location|navigation|Image|Audio";
// The attributes and properties whose value the browser loads, follows or submits to
const URL_PROPS = "src|srcset|href|action|formAction|poster|ping|download";
const URL_ATTRS = `${URL_PROPS}|xlink:href|data|background|manifest`;
// The elements that load, submit or navigate by themselves
const LOADERS = "form|iframe|frame|object|embed|portal|base|meta";
// A CSS function that loads a resource, in a string of a script or of markup (an inline style set from a script, an
// SVG paint); url(#id), a reference inside the document, loads nothing
const LOADS = "/\\b(url|src|image-set)\\((?!['\"]?#)/i";
// The object at path passes one of the tests, either behind up to three casts or `!` ((window as unknown as Window)!)
const on = (path, ...tests) =>
  `:matches(${[
    "",
    ".expression",
    ".expression.expression",
    ".expression.expression.expression",
  ]
    .flatMap((cast) => tests.map((test) => test(`${path}${cast}`)))
    .join(", ")})`;
const isName = (name) => (p) => `[${p}.name=${name}]`;
const isMember = (name) => (p) => `[${p}.property.name=${name}]`;
// A window or a document: one of the names below, a member named window, defaultView, document or ownerDocument
// (el.ownerDocument.defaultView), or one of the names below as a member of either, itself behind casts or `!`
// (window.top, el.ownerDocument.defaultView!.parent); not a member named top or parent of anything else, which is a
// tree's own
const WINDOW = "/^(window|globalThis|self|top|parent|opener|frames|document)$/";
const WINDOW_MEMBER = "/^(window|defaultView|document|ownerDocument)$/";
const onWindow = (path) =>
  on(
    path,
    isName(WINDOW),
    isMember(WINDOW_MEMBER),
    (p) =>
      `[${p}.property.name=${WINDOW}]${on(`${p}.object`, isName(WINDOW), isMember(WINDOW_MEMBER))}`,
  );
const requestBans = [
  // not as a key of an object literal, a class or an interface: such a name is the application's own (a drop's
  // `location`), not the browser's API
  [
    `Identifier[name=/^(${S3_NAMES})$/]:not(ObjectExpression > Property[computed=false] > Identifier.key, PropertyDefinition[computed=false] > Identifier.key, MethodDefinition[computed=false] > Identifier.key, AccessorProperty[computed=false] > Identifier.key, TSAbstractAccessorProperty[computed=false] > Identifier.key, TSAbstractPropertyDefinition[computed=false] > Identifier.key, TSAbstractMethodDefinition[computed=false] > Identifier.key, TSPropertySignature[computed=false] > Identifier.key, TSMethodSignature[computed=false] > Identifier.key)`,
  ],
  ["ImportExpression"],
  [
    `MemberExpression[computed=true]${named("property", `/^(${S3_NAMES}|open|submit|requestSubmit|${URL_PROPS})$/`)}`,
  ],
  // open called on a window or a document, and destructured from one; the library's own open (a dialog's) stays
  [`CallExpression[callee.property.name='open']${onWindow("callee.object")}`],
  [
    `VariableDeclarator${onWindow("init")} > ObjectPattern > Property[key.name=/^(open|history)$/]`,
  ],
  ["CallExpression[callee.property.name=/^(submit|requestSubmit)$/]"],
  [`MemberExpression[property.name='history']${onWindow("object")}`],
  [
    `MemberExpression[property.name='storage']${on("object", isName("'navigator'"), isMember("'navigator'"))}`,
  ],
  // a worklet's module (CSS.paintWorklet, an audio context's audioWorklet)
  [
    `MemberExpression[property.name='addModule']${on("object", isName("/Worklet$/"), isMember("/Worklet$/"))}`,
  ],
  [`Literal[value=${LOADS}]`],
  [`TemplateElement[value.cooked=${LOADS}]`],
  [
    `CallExpression[callee.property.name='setAttribute']${named("arguments.0", `/^(${URL_ATTRS})$/i`)}`,
  ],
  [
    `CallExpression[callee.property.name='setAttributeNS']${named("arguments.1", `/^(${URL_ATTRS})$/i`)}`,
  ],
  // an element's property assigned or set through Object.assign; a field of the library's own class (this.action)
  // is not an element's
  [
    `AssignmentExpression[left.object.type!='ThisExpression'][left.property.name=/^(${URL_PROPS})$/]`,
  ],
  [
    `CallExpression[callee.object.name='Object'][callee.property.name='assign'] > ObjectExpression > Property:matches([key.name=/^(${URL_PROPS})$/], [key.value=/^(${URL_PROPS})$/])`,
  ],
].map(([selector]) => ({ selector, message: S3 }));
const requestMarkupBans = [
  [
    `SvelteElement[kind!='component'] > SvelteStartTag > :matches(SvelteAttribute, SvelteShorthandAttribute)[key.name=/^(${URL_ATTRS})$/i]:not([key.name=/^(xlink:)?href$/i])`,
  ],
  // a link to a place in the page (`#end`, the skip link) loads nothing
  [
    "SvelteElement[kind!='component'] > SvelteStartTag > :matches(SvelteAttribute, SvelteShorthandAttribute)[key.name=/^(xlink:)?href$/i]:not([value.0.type='SvelteLiteral'][value.0.value=/^#/])",
  ],
  // a button or input that submits the application's form around the table
  [
    "SvelteElement[kind='html'][name.name=/^(button|input)$/i] > SvelteStartTag > SvelteAttribute[key.name=/^type$/i][value.0.value=/^(submit|image)$/i]",
  ],
  [`SvelteLiteral[value=${LOADS}]`],
  [`SvelteElement[kind='html'][name.name=/^(${LOADERS})$/i]`],
  [
    `SvelteElement[name.name='svelte:element'] > SvelteStartTag > SvelteAttribute[key.name='this'][value.0.value=/^(${LOADERS})$/i]`,
  ],
  [`SvelteSpecialDirective[kind='this'][expression.value=/^(${LOADERS})$/i]`],
].map(([selector]) => ({ selector, message: S3 }));

// #276: no module mocking. Each message names what to write instead.
const moduleMocks = {
  mock: "vi.mock (#276): pass the dependency in, spy on a method of an object or global with vi.spyOn, or for esm-env's DEV use inProduction from test/console-spy.ts",
  doMock:
    "vi.doMock (#276): pass the dependency in, spy on a method of an object or global with vi.spyOn, or for esm-env's DEV use inProduction from test/console-spy.ts",
};
const internal = (regex, message) => [
  "error",
  { patterns: [{ regex, message }] },
];
// Record 004 (#276): a part or view.svelte.ts reached through src/lib/ from outside the library
const outsideParts = {
  regex: "(^|/)src/lib/(parts(/|$)|view\\.svelte)",
  message:
    "a part or view.svelte.ts from outside src/lib (record 004: internal to the table): import DataTable or Pagination from the package entry, and test through a mounted DataTable",
};
// IMP-01 (PRD-W1): SvelteDT from outside its exports, for the site's and its browser specs' blocks below
const siteExports = {
  regex:
    "^(\\./)?(\\.\\./)+(src/lib|dist)(/|$)|^@coding_doc/sveltedt/(src|dist)(/|$)",
  message:
    "SvelteDT from outside its exports (IMP-01, PRD-W1): the site imports it as a consumer does, from @coding_doc/sveltedt or a subpath its exports field names",
};

// GATE-14: a browser spec reads the browser's state only through a web-first assertion or expect.poll,
// which retry until the browser settles. An await anywhere inside expect(...) or expect.soft(...), or inside the
// matcher call after it (.toBe(await read()), also after .not, .resolves or .rejects), reads once right after an input
// and fails when an engine settles late (run 49180725498). An await inside a function there is left alone:
// expect(async () => ...).toPass() retries it (one without toPass is review's).
const expectCalls = [
  "[callee.name='expect']",
  "[callee.object.name='expect'][callee.property.name='soft']",
  "[callee.object.callee.name='expect']",
  "[callee.object.object.callee.name='expect']",
  "[callee.object.callee.object.name='expect'][callee.object.callee.property.name='soft']",
  "[callee.object.object.callee.object.name='expect'][callee.object.object.callee.property.name='soft']",
]
  .map((test) => `CallExpression${test}`)
  .join(", ");
const readBan = {
  selector: `:matches(${expectCalls}) AwaitExpression:not(:matches(${expectCalls}) :function AwaitExpression)`,
  message:
    "a one-shot read of the browser's state (GATE-14): use a web-first assertion (await expect(locator).toBeFocused(), toHaveCSS, toHaveJSProperty, toHaveCount) or await expect.poll(() => read(page)).toEqual(...); for a value that does not change, await expect(promise).resolves",
};

export default [
  // What the builds, the test run and Stryker write; the consumer project's own code, linted in its own install
  // (CON-09); the Windows tests, whose own install exists only on a Windows runner (their types are checked in
  // the Windows workflow); the gate's planted canaries, read byte for byte (a built script among them); and the
  // git-ignored tmp/ folder of local scratch, which Prettier skips too (#908)
  {
    ignores: [
      "tmp/**",
      "scripts/canaries/**",
      "site/dist/**",
      "dist/**",
      "reports/**",
      "coverage/**",
      "test-results/**",
      ".svelte-kit/**",
      ".stryker-tmp/**",
      "consumer/build/**",
      "consumer/src/**",
      "consumer/plain/build/**",
      "consumer/plain/src/**",
      "consumer/bootstrap/build/**",
      "consumer/bootstrap/src/**",
      "windows/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.mjs", "**/*.js"],
    languageOptions: { globals: node },
    linterOptions,
    rules: { ...shared, "no-restricted-syntax": ["error", ...scriptBans] },
  },
  {
    // The test site's plain scripts, served as they are (Vite's public folder, the documentation pages' scheme
    // script): browser globals, listed by hand
    files: [
      "site/public/**/*.js",
      "site/gallery/docs-scheme.js",
      "consumer/static/**/*.js",
      "consumer/plain/static/**/*.js",
      "consumer/bootstrap/static/**/*.js",
    ],
    languageOptions: {
      globals: {
        window: "writable",
        document: "readonly",
        sessionStorage: "readonly",
      },
    },
  },
  ...ts.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: ["**/*.ts", "**/*.svelte"],
  })),
  {
    files: ["**/*.ts", "**/*.svelte"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: [".svelte"],
      },
    },
    linterOptions,
    rules: {
      complexity: shared.complexity,
      "no-eval": shared["no-eval"],
      "no-new-func": shared["no-new-func"],
      // node:test's test() and describe() return a promise the runner awaits; typescript-eslint's documented way.
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          allowForKnownSafeCalls: [
            {
              from: "package",
              package: "node:test",
              name: ["test", "describe", "it", "suite"],
            },
          ],
        },
      ],
      // TypeScript checks undefined names itself; typescript-eslint advises turning this rule off (origin: docs/decisions/001).
      "no-undef": "off",
      "no-restricted-syntax": ["error", ...scriptBans],
    },
  },
  {
    // The site's test files read the site's own build with DOMParser: PRD-S2 keeps raw HTML out of the component and
    // the site's source, not out of a test of the build. Only that one ban is lifted (reviewer's ruling, 2026-11-18).
    // The hydration tests (ID-03, LOCAL-34) plant the server's render the same way, through the one helper in
    // test/server-html.ts, outside src/lib (owner, 2026-12-04, #379), so no file under src/lib is exempt.
    files: ["site/**/*.test.ts", "test/server-html.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...scriptBans.filter((ban) => ban.message !== DOMPARSER),
      ],
    },
  },
  {
    // Library code (src/lib outside its test files) keeps cyclomatic complexity at 5 or less (#278, the owner's
    // decision); scripts, the test site and tests keep the 20 above.
    files: ["src/lib/**"],
    ignores: ["**/*.test.ts"],
    rules: {
      complexity: ["error", 5],
      ...maxLines(500),
      ...maxLinesPerFunction(100),
    },
  },
  // The places over a length limit when it came, each held at its length of that day, so none grows. Lower the number
  // when a place shrinks; an entry goes with its issue, and none is added.
  { files: ["src/lib/DataTable.svelte"], rules: maxLines(957) }, // #1780
  { files: ["src/lib/local/query.ts"], rules: maxLines(720) }, // #1781
  { files: ["src/lib/validate.ts"], rules: maxLines(537) }, // #1782
  {
    files: ["src/lib/connection/connection.svelte.ts"],
    rules: maxLinesPerFunction(292), // #1783
  },
  {
    files: ["src/lib/local/source.svelte.ts"],
    rules: maxLinesPerFunction(210), // #1783
  },
  // After the TypeScript blocks: the Svelte parser reads components and .svelte.ts runes, TypeScript inside them.
  ...svelte.configs.recommended,
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { parser: ts.parser } },
    // No PostCSS: for a <style lang="postcss"> block the plugin would load, and so run, any PostCSS config from the
    // working directory up to the home directory, untracked ones included.
    settings: { svelte: { compileOptions: { postcss: false } } },
    linterOptions,
    rules: {
      // An HTML comment (<!-- eslint-disable -->) would switch rules off despite noInlineConfig (measured).
      "svelte/comment-directive": "off",
      // svelte-check type-checks only a script with lang="ts", so every component has one (measured, svelte-check 4.7.8)
      "svelte/block-lang": [
        "error",
        { enforceScriptPresent: true, script: "ts" },
      ],
      "no-restricted-syntax": ["error", ...scriptBans, ...markupBans],
    },
  },
  // THEME-08 and EXP-07: the library's source (its tests aside) writes no class from a script, so every class it
  // writes stays in its markup, and starts no request. The second block replaces the first for runes files.
  {
    files: ["src/lib/**/*.ts", "src/lib/**/*.js"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...scriptBans,
        ...classBans,
        ...requestBans,
      ],
    },
  },
  {
    files: ["src/lib/**/*.svelte", "src/lib/**/*.svelte.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...scriptBans,
        ...markupBans,
        spreadBan,
        ...classBans,
        ...classLiterals,
        ...requestBans,
        ...requestMarkupBans,
      ],
      // EXP-07: a button with no type submits the application's form around the table (a submit type is the
      // markup ban's)
      "svelte/button-has-type": "error",
    },
  },
  {
    // EXP-07: the globals `open` (window.open) and `history` (a navigation); scope-aware, so a local of either name
    // stays allowed
    files: ["src/lib/**"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "open", message: S3 },
        { name: "history", message: S3 },
      ],
    },
  },
  // PRD-E1: browser APIs above the support floor, in TypeScript and components (the Node scripts use none). It flags only part of
  // them (docs/decisions/001-quality-tooling.md, Browser floor).
  {
    ...compat.configs["flat/recommended"],
    files: ["**/*.ts", "**/*.svelte"],
    settings: {
      browsers: [
        "chrome >= 114",
        "edge >= 114",
        "firefox >= 128",
        "safari >= 17",
      ],
    },
  },
  // Vitest's rules fire on test calls imported from "vitest" or used as globals; calls imported from node:test
  // (scripts/) are left alone. Not scoped by path: the rules are silent where no Vitest test is.
  {
    files: ["**/*.ts"],
    plugins: { vitest },
    rules: {
      // Method section 4: a test without an assertion, a skipped test or an expect without a matcher cannot fail,
      // and a focused test stops the others in its file from running.
      "vitest/expect-expect": "error",
      "vitest/no-focused-tests": "error",
      "vitest/no-disabled-tests": "error",
      // test.todo runs nothing and passes: no runner reports it
      "vitest/warn-todo": "error",
      "vitest/valid-expect": "error",
      // #276: a module mock replaces the module under test for the whole file, so the test proves the mock.
      "vitest/no-restricted-vi-methods": ["error", moduleMocks],
    },
  },
  {
    // The one exception (#213): inProduction mocks esm-env's DEV, which vi.stubEnv does not flip (measured); vi.mock
    // stays banned here. The rule reads the method, not the module: review keeps vi.doMock here to esm-env.
    files: ["test/console-spy.ts"],
    rules: {
      "vitest/no-restricted-vi-methods": ["error", { mock: moduleMocks.mock }],
    },
  },
  // Record 004's structure (#276): parts/ and view.svelte.ts are the table's own. Every file: no path through
  // src/lib/ to them (the library's own files import them as ./parts/ and ./view.svelte.js); the second block replaces
  // the first for library tests, the connection helper, the local data source and the package entries, which may not
  // import them at all; the third replaces the second for a part's own folder tests, which may not import a sibling
  // either. Static imports and export ... from only: ESLint does not read a dynamic import() (eslint.org,
  // rules/no-restricted-imports).
  {
    files: ["**/*.ts", "**/*.svelte", "**/*.js", "**/*.mjs"],
    rules: { "no-restricted-imports": ["error", { patterns: [outsideParts] }] },
  },
  // IMP-01 (PRD-W1): the test site imports SvelteDT only as a consumer does, by the package name, which resolves
  // through the `exports` field: no relative path into the repository's src/lib/ (all of its src/) or dist/, and no
  // subpath of the package name into src/ or dist/. A relative path is read as written, not resolved, so the site
  // keeps no folder of its own named src/lib or dist to import from. The block replaces the one above for the site,
  // so it repeats record 004's pattern.
  {
    files: [
      "site/**/*.ts",
      "site/**/*.svelte",
      "site/**/*.js",
      "site/**/*.mjs",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [outsideParts, siteExports],
        },
      ],
    },
  },
  // GATE-14: the read ban above for every browser file, budget/ included, with no exception
  {
    files: ["site/browser/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...scriptBans, readBan] },
  },
  // POL-06 (#989): each row's last read writes a plain string to an HTML sink to prove the engine enforces Trusted
  // Types (the enforcement canary), so that one spec may name insertAdjacentHTML; every other ban holds (reviewer's
  // ruling, 2026-12-14)
  {
    files: ["site/browser/trusted-types.spec.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...scriptBans.filter((ban) => ban.message !== INSERT_ADJACENT),
        readBan,
      ],
    },
  },
  // Type tests (`*.test-d.ts`, run by Vitest's typecheck mode) assert with expectTypeOf, which the rule does not know
  {
    files: ["**/*.test-d.ts"],
    rules: { "vitest/expect-expect": "off" },
  },
  // GATE-14: Playwright's own rules (eslint-plugin-playwright) for every browser file, budget/ included.
  // Only site/browser/: the plugin knows test and expect by name, so it would read Vitest files too. Not enabled:
  // no-conditional-in-test (an engine limit returns early, as a test.skip is refused by no-skipped-test, and
  // data rows branch) and expect-expect (rows assert through helpers; review holds it).
  {
    files: ["site/browser/**/*.ts"],
    plugins: { playwright },
    rules: Object.fromEntries(
      [
        "missing-playwright-await",
        "no-element-handle",
        "no-eval",
        "no-focused-test",
        "no-force-option",
        "no-networkidle",
        "no-page-pause",
        "no-skipped-test",
        "no-unnecessary-assertions",
        "no-unsafe-references",
        "no-unused-locators",
        "no-useless-await",
        "no-useless-not",
        "no-wait-for-navigation",
        "no-wait-for-selector",
        "no-wait-for-timeout",
        "prefer-to-have-count",
        "prefer-web-first-assertions",
        "valid-describe-callback",
        "valid-expect",
        "valid-expect-in-promise",
        "valid-test-tags",
        "valid-title",
      ].map((rule) => [
        `playwright/${rule}`,
        // A skip, conditional or not, and a test.fixme (a skip by another name) are refused: no runner reports them
        rule === "no-skipped-test"
          ? ["error", { disallowFixme: true }]
          : "error",
      ]),
    ),
  },
  {
    // test.fail passes when its test fails: an expected failure is a defect to fix, not a result
    files: ["site/browser/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "test",
          property: "fail",
          message:
            "test.fail passes on a failing test: fix the test or the code",
        },
      ],
    },
  },
  {
    // The two calls a few rows need, each behind one helper whose comment says why; its users are a frozen list in
    // scripts/lint-bans.test.ts
    files: ["site/browser/exempt.ts"],
    rules: {
      "playwright/no-force-option": "off",
      "playwright/no-wait-for-timeout": "off",
    },
  },
  {
    files: [
      "src/lib/**/*.test.ts",
      "src/lib/index.ts",
      "src/lib/connection/**",
      "src/lib/local/**",
    ],
    rules: {
      "no-restricted-imports": internal(
        "(^|/)(parts(/|$)|view\\.svelte)",
        "a part or view.svelte.ts in a library test, the connection helper, the local data source or a package entry (record 004): a test mounts DataTable, Pagination or PageSize; a helper imports no part (pass what it needs in as a parameter); an entry exports DataTable, Pagination, PageSize and their types (or createConnection and its types in the helper's own index, createLocalSource and its types in the local source's), and never imports a part or view.svelte.ts",
      ),
    },
  },
  {
    files: ["src/lib/parts/**/*.test.ts"],
    rules: {
      "no-restricted-imports": internal(
        "^\\./|(^|/)(parts(/|$)|view\\.svelte)",
        "a sibling file, a part or view.svelte.ts in a part's own test (record 004): a test mounts DataTable or Pagination; put shared helpers in test/",
      ),
    },
  },
];
