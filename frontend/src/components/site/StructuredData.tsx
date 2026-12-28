import { Children, isValidElement } from "react";

/** What a page is about, in the vocabulary search engines share (schema.org). */
export function StructuredData({ data }: { data: Record<string, unknown> }) {
  // "<" is escaped so that no text can close the script early.
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/** The words of a piece of page, without its links. */
export function textOf(node: React.ReactNode): string {
  return Children.toArray(node)
    .map((n) => (isValidElement<{ children?: React.ReactNode }>(n) ? textOf(n.props.children) : String(n)))
    .join("");
}
