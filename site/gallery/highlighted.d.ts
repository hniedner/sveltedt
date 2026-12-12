// An import of `<file>?highlight` (highlight.ts): the file's text and its tokens in order, each `[text, class]`, a
// line break `["\n"]`
declare module "*?highlight" {
  const code: { text: string; tokens: [string, string?][] };
  export default code;
}
