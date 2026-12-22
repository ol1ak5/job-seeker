import { describe, expect, it } from "vitest";
import { enDash } from "./dash";

describe("enDash", () => {
  it("shortens the dash and gives it a space on each side", () => {
    expect(enDash("LLM Engineer \u2014 Post-Training")).toBe("LLM Engineer \u2013 Post-Training");
    expect(enDash("Remote\u2014EU")).toBe("Remote \u2013 EU");
  });

  it("keeps a range of numbers together", () => {
    expect(enDash("2020\u20142024")).toBe("2020\u20132024");
  });

  it("leaves hyphens, en dashes and line breaks alone", () => {
    expect(enDash("Post-Training \u2013 EU")).toBe("Post-Training \u2013 EU");
    expect(enDash("One\n\u2014 two")).toBe("One\n\u2013 two");
  });
});
