/**
 * Plain-text rendering of Markdown for places that cannot show formatting:
 * project card snippets, invitation summaries and link-preview descriptions.
 * (Full descriptions are rendered with components/projects/ProjectDescription.)
 *
 * This is a display helper, not a sanitizer: the result must still be rendered
 * as text (React children / meta content), never as HTML.
 */

// Characters that carry Markdown meaning. Escaped (`\*`) and code-span
// occurrences are parked in the Unicode private-use area while the syntax is
// stripped, then restored, so literal text such as `a * b` in code or
// snake\_case survives untouched.
const PROTECTED_CHARS = "\\`*_~[]()<>#!|&-+.=:";
const PRIVATE_USE_START = 0xe000;

const protect = (text: string) =>
  Array.from(text, (char) => {
    const index = PROTECTED_CHARS.indexOf(char);
    return index === -1 ? char : String.fromCharCode(PRIVATE_USE_START + index);
  }).join("");

const restore = (text: string) =>
  text.replace(/[-]/g, (char) => {
    const original = PROTECTED_CHARS[char.charCodeAt(0) - PRIVATE_USE_START];
    return original ?? "";
  });

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

// A link/image destination: no spaces, one level of balanced parentheses,
// optionally followed by a quoted title.
const DESTINATION = String.raw`\(\s*(?:[^()\s]|\([^()\s]*\))*(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)`;
const IMAGE = new RegExp(String.raw`!\[([^\]]*)\](?:${DESTINATION}|\[[^\]]*\])`, "g");
const LINK = new RegExp(String.raw`\[([^\]]*)\](?:${DESTINATION}|\[[^\]]*\])`, "g");

export function markdownToPlainText(markdown: string | null | undefined): string {
  if (!markdown) return "";

  let text = markdown.replace(/\r\n?/g, "\n");

  // Backslash escapes first: `\*` is a literal asterisk, not emphasis.
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, (_match, char: string) => protect(char));

  // Code keeps its content verbatim; only the fences/backticks go.
  // A fence the author never closed runs to the end of the text.
  text = text.replace(
    /^[ \t]*(```+|~~~+)[^\n`]*\n((?:[\s\S]*?\n)?)[ \t]*\1[ \t]*$/gm,
    (_match, _fence: string, code: string) => protect(code)
  );
  text = text.replace(
    /^[ \t]*(?:```+|~~~+)[^\n`]*(?:\n([\s\S]*))?(?![\s\S])/m,
    (_match, code: string | undefined) => protect(code ?? "")
  );
  text = text.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (_match, _ticks: string, code: string) =>
    protect(code.trim())
  );

  // Autolinks (<https://…>, <me@example.com>) keep their address.
  text = text.replace(/<((?:https?:\/\/|mailto:)[^\s<>]+|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>/gi, (_match, address: string) =>
    protect(address)
  );
  // HTML comments and tags go; the text between tags stays.
  text = text.replace(/<!--[\s\S]*?(?:-->|$)/g, " ");
  text = text.replace(/<\/?[a-zA-Z][^<>]*>/g, " ");

  // Images -> alt text, links -> link text (inline and reference style);
  // reference definitions and footnote markers disappear.
  text = text.replace(IMAGE, "$1");
  text = text.replace(LINK, "$1");
  text = text.replace(/^[ \t]{0,3}\[[^\]]+\]:[ \t]*\S+.*$/gm, "");
  text = text.replace(/\[\^[^\]]+\]/g, "");

  // Block syntax, line by line.
  text = text
    .split("\n")
    .map((line) => {
      // Table separator rows, horizontal rules and setext heading underlines.
      if (/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/.test(line)) return "";
      if (/^[ \t]{0,3}([-*_])([ \t]*\1){2,}[ \t]*$/.test(line)) return "";
      if (/^[ \t]{0,3}(=+|-+)[ \t]*$/.test(line)) return "";
      return line
        .replace(/^[ \t]*(?:>[ \t]?)+/, "") // blockquote
        .replace(/^[ \t]{0,3}#{1,6}(?:[ \t]+|$)/, "") // ATX heading
        .replace(/[ \t]+#+[ \t]*$/, "") // closing heading hashes
        .replace(/^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+/, "") // list marker
        .replace(/^\[[ xX]\][ \t]+/, "") // task checkbox
        .replace(/\|/g, " "); // table cell borders
    })
    .join("\n");

  // Inline emphasis. Underscores only count at word boundaries, so
  // snake_case_names are left alone. Run twice for nested ***bold italic***.
  for (let pass = 0; pass < 2; pass += 1) {
    text = text
      .replace(/(\*\*|~~)(?=\S)([\s\S]*?\S)\1/g, "$2")
      .replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, "$1$2")
      .replace(/\*(?=[^\s*])([^*]*?[^\s*])\*/g, "$1")
      .replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, "$1$2");
  }

  text = text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, (entity) => HTML_ENTITIES[entity]);

  return restore(text).replace(/\s+/g, " ").trim();
}
