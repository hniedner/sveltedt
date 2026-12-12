// An import of `<file>?highlight` (highlight.ts): the file's tokens in order, each `[text, class]`, a line break
// `["\n"]`; joined, they are the file's text
declare module "*?highlight" {
  const code: { tokens: [string, string?][] };
  export default code;
}
