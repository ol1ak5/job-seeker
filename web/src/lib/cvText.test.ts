import { describe, expect, it } from "vitest";
import { linksInHtml, withLinks } from "./cvText";

describe("links in a CV", () => {
  it("lists each web address once, after the text", () => {
    const out = withLinks("My CV", [
      { label: " Linked\n in ", url: "https://linkedin.com/in/ab" },
      { label: "again", url: "https://linkedin.com/in/ab" },
      { label: "", url: "https://github.com/ab" },
      { label: "mail", url: "mailto:a@b.com" },
    ]);
    expect(out).toBe(
      "My CV\n\nLINKS IN THE FILE\n- Linked in: https://linkedin.com/in/ab\n- github.com: https://github.com/ab",
    );
  });

  it("leaves a CV without links as it is", () => {
    expect(withLinks("My CV", [])).toBe("My CV");
  });

  it("reads the links of a Word file", () => {
    expect(linksInHtml('<p><a href="https://x.com/?a=1&amp;b=2"><strong>Site</strong></a></p>')).toEqual([
      { label: "Site", url: "https://x.com/?a=1&b=2" },
    ]);
  });
});
