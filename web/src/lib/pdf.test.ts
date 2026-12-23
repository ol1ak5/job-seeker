import { describe, expect, it } from "vitest";
import { fitToPage } from "./pdf";

const PAGE = (271 * 96) / 25.4;
const WIDTH = (178 * 96) / 25.4;

/** A text that takes `fill` of a page at its normal size and wraps as it grows. */
const text = (fill: number) => async (width: number) => (PAGE * fill * WIDTH) / width;

describe("fitting a CV to its page", () => {
  it("enlarges a short one, up to a limit", async () => {
    expect(await fitToPage(text(0.8))).toBe(1.11);
    expect(await fitToPage(text(0.3))).toBe(1.15);
  });

  it("shrinks one that runs a few lines over", async () => {
    expect(await fitToPage(text(1.08))).toBe(0.96);
  });

  it("keeps the size of one that needs two pages", async () => {
    expect(await fitToPage(text(1.6))).toBe(1);
  });
});
