// CON-14's reading of src/lib/faults.ts (consumer.spec.ts): each fault code with its English text, and the fixed parts
// of STK-10's development warning, which a production build must leave out.
import ts from "typescript";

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
