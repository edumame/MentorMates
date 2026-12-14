import { markdownToPlainText } from "./markdown-text";

describe("markdownToPlainText", () => {
  it("turns the audited card description into readable text (audit M10)", () => {
    expect(
      markdownToPlainText("# Heading\nA **bold** description with [link](https://example.com/a_(b))")
    ).toBe("Heading A bold description with link");
  });

  it.each([null, undefined, "", "   \n\t", "#", "***", "```\n```", "<br/>"])(
    "returns an empty string when %p has no text",
    (value) => {
      expect(markdownToPlainText(value)).toBe("");
    }
  );

  it("leaves plain prose untouched apart from collapsing whitespace", () => {
    expect(markdownToPlainText("  A simple app.\r\n\r\nIt costs $5 * 2 = $10, 3 > 2 & 1 < 2.  ")).toBe(
      "A simple app. It costs $5 * 2 = $10, 3 > 2 & 1 < 2."
    );
  });

  it.each([
    ["ATX headings", "## Title ##\n###### Deep", "Title Deep"],
    ["setext headings", "Title\n=====\nSub\n---\nBody", "Title Sub Body"],
    ["bold and italic", "**bold** __bold__ *it* _it_ ***both*** ~~gone~~", "bold bold it it both gone"],
    ["emphasis across punctuation", "(*note*), _really_.", "(note), really."],
    ["inline links", '[site](https://x.test "Title") and [empty]()', "site and empty"],
    ["reference links", "[site][ref] and [other][]\n\n[ref]: https://x.test", "site and other"],
    ["images", "![Screenshot](https://x.test/a.png) ![](b.png) ![logo][ref]", "Screenshot logo"],
    ["linked images", "[![Badge](https://x.test/b.svg)](https://x.test)", "Badge"],
    ["autolinks", "See <https://x.test/a_b> or <me@x.test>", "See https://x.test/a_b or me@x.test"],
    ["inline code", "Run `npm run dev` then ``a ` b``", "Run npm run dev then a ` b"],
    ["fenced code", "Intro\n```ts\nconst a = b * c * d;\n```\nOutro", "Intro const a = b * c * d; Outro"],
    ["tilde fences", "~~~\n# not a heading\n~~~", "# not a heading"],
    ["an unclosed fence", "Intro\n```\nconst _x_ = 1;", "Intro const _x_ = 1;"],
    ["a fence with nothing after it", "Intro\n```js", "Intro"],
    ["two fenced blocks", "```\na*b*\n```\nmid\n```\nc_d_\n```", "a*b* mid c_d_"],
    ["unordered lists", "- one\n* two\n+ three\n  - nested", "one two three nested"],
    ["ordered lists", "1. one\n2) two\n10. ten", "one two ten"],
    ["task lists", "- [ ] todo\n- [x] done", "todo done"],
    ["blockquotes", "> quoted\n> > nested **bold**", "quoted nested bold"],
    ["horizontal rules", "above\n\n---\n***\n_ _ _\nbelow", "above below"],
    ["tables", "| Name | Role |\n|:-----|-----:|\n| Ada | Lead |", "Name Role Ada Lead"],
    ["HTML tags", '<div align="center"><b>Bold</b><br/>line <img src="a.png" /></div>', "Bold line"],
    ["HTML comments", "Shown <!-- hidden\nnote --> text", "Shown text"],
    ["HTML entities", "Tom &amp; Jerry &lt;3&nbsp;&quot;cats&quot; &#39;n&#39; dogs", "Tom & Jerry <3 \"cats\" 'n' dogs"],
    ["footnotes", "Claim[^1].\n\n[^1]: https://x.test source", "Claim."],
  ])("strips %s", (_name, markdown, expected) => {
    expect(markdownToPlainText(markdown)).toBe(expected);
  });

  it.each([
    ["snake_case identifiers", "uses my_var_name and file_name.py", "uses my_var_name and file_name.py"],
    ["escaped syntax", String.raw`\*not italic\* \# not heading \[x\](y) 1\. item`, "*not italic* # not heading [x](y) 1. item"],
    ["stray asterisks and math", "2 * 3 * 4 and a*", "2 * 3 * 4 and a*"],
    ["hashtags and issue numbers", "Fixes #12 for #hackathon; C# rocks", "Fixes #12 for #hackathon; C# rocks"],
    ["hyphenated and negative text", "well-known -5 degrees", "well-known -5 degrees"],
    ["bracketed text that is not a link", "array[0] and [note] here", "array[0] and [note] here"],
    ["comparison operators", "a < b and c > d", "a < b and c > d"],
    ["markdown inside code", "`**kept**` and `[a](b)`", "**kept** and [a](b)"],
    ["encoded tags as text", "&lt;script&gt;", "<script>"],
  ])("keeps %s", (_name, markdown, expected) => {
    expect(markdownToPlainText(markdown)).toBe(expected);
  });

  it("never returns markup for the caller to interpret", () => {
    const text = markdownToPlainText('<script>alert("x")</script><a href="javascript:1">go</a>');
    expect(text).toBe('alert("x") go');
  });
});
