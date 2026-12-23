import { describe, expect, it } from "vitest";
import { toSuggestion } from "./searchFromCv";

const answer = {
  label: "Investment Analyst",
  country: "ES",
  city: "Madrid",
  queries: ["Investment Analyst", "ESG analyst", "investment analyst", "Lead analyst"],
  title_words: ["Analyst", "analista"],
  subject_words: ["private equity", 7, ""],
  exclude_levels: ["Director", "lead", "intern"],
  exclude_areas: ["sales", "investment"],
  years_of_experience: 2.5,
  notes: "I want analyst roles.",
};

describe("a search drafted from a CV", () => {
  it("becomes form values, in lower case and without repeats", () => {
    const { label, data, filters } = toSuggestion(answer);
    expect(label).toBe("Investment Analyst");
    expect(data.adzuna_country).toBe("es");
    expect(data.queries).toEqual(["investment analyst", "esg analyst", "lead analyst"]);
    expect(filters.locations).toEqual(["madrid"]);
    expect(filters.domain_include).toEqual(["private equity"]);
    expect(filters.max_years_experience).toBe(4);
  });

  it("never excludes a word of a title it searches for", () => {
    const { filters } = toSuggestion(answer);
    expect(filters.title_exclude).toEqual(["director", "intern"]);
    expect(filters.function_exclude).toEqual(["sales"]);
  });

  it("leaves unusable values empty", () => {
    const { label, data, filters } = toSuggestion({ queries: ["nurse"], country: "xx", years_of_experience: "many" });
    expect(label).toBe("nurse");
    expect(data.adzuna_country).toBe("");
    expect(filters.max_years_experience).toBeNull();
    expect(filters.locations).toEqual([]);
  });

  it("takes the country by code or by name", () => {
    expect(toSuggestion({ ...answer, country: "Austria" }).data.adzuna_country).toBe("at");
  });

  it("does not guess where the person may work", () => {
    expect(toSuggestion(answer).filters).not.toHaveProperty("authorised_in");
  });

  it("asks to try again when there are no titles", () => {
    expect(() => toSuggestion({ label: "x" })).toThrow("Try again");
    expect(() => toSuggestion(null)).toThrow();
  });
});
