import { describe, expect, it } from "vitest";
import { isRefusal, quotaMessage } from "./profileFromCv";

const perMinute = new Error(
  '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan and billing details. Quota: GenerateRequestsPerMinutePerProjectPerModel-FreeTier","status":"RESOURCE_EXHAUSTED"}}',
);
const perDay = new Error(
  '{"error":{"code":429,"message":"Quota: GenerateRequestsPerDayPerProjectPerModel-FreeTier","status":"RESOURCE_EXHAUSTED"}}',
);

describe("reading Gemini's refusals", () => {
  it("tries the next model when one is refused or missing", () => {
    expect(isRefusal(perMinute)).toBe(true);
    expect(isRefusal(new Error('{"error":{"code":404,"status":"NOT_FOUND"}}'))).toBe(true);
  });

  it("does not hide other errors behind a retry", () => {
    expect(isRefusal(new Error("Unexpected token in JSON"))).toBe(false);
  });

  it("names a daily limit", () => {
    expect(quotaMessage(perDay)).toBe("Gemini's daily limit ran out.");
  });

  it("tells a per-minute limit apart", () => {
    expect(quotaMessage(perMinute)).toBe("Gemini is busy. Try again in a minute.");
  });

  it("treats an overloaded model as busy", () => {
    const overloaded = new Error('{"error":{"code":503,"message":"The model is overloaded.","status":"UNAVAILABLE"}}');
    expect(isRefusal(overloaded)).toBe(true);
    expect(quotaMessage(overloaded)).toBe("Gemini is busy. Try again in a minute.");
  });

  it("says nothing for an error that is not about quota", () => {
    expect(quotaMessage(new Error("network down"))).toBeNull();
  });
});
