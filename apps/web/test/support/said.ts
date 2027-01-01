/**
 * What an element says, part by part, leaving out anything `aria-hidden`.
 *
 * A row reserves room for a chip it has not got by drawing it invisibly — see `Tags` —
 * so `textContent` would read `VUL` on every line. The hidden copy is exactly what a
 * screen reader skips, and so does this.
 */
export function said(element: Element): string {
  const parts: string[] = [];
  const walk = (node: Node): void => {
    if (node instanceof Element && node.getAttribute("aria-hidden") !== null) {
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (node instanceof Element && node.children.length === 0) {
      parts.push(node.textContent ?? "");
      return;
    }
    node.childNodes.forEach(walk);
  };
  walk(element);
  return (
    parts
      .map((part) => part.trim())
      .filter((part) => part !== "")
      .join(" ")
      // A contract's level and strain are separate elements, the strain coloured on its
      // own; they read as one token.
      .replace(/(\d) ([♠♥♦♣]|NT)/g, "$1$2")
  );
}
