import { CvNotUnderstood, askGemini, parseJson, type Profile } from "./profileFromCv";
import { agentText } from "./profileText";
import { countryCode } from "./publicSearch";
import { COUNTRIES, type TrackData, type TrackFilters } from "./tracks";

/**
 * A first draft of a search, written from the CV for the person to correct.
 *
 * Where they may work is left out on purpose: a CV rarely says it, and a wrong
 * guess would silently drop every remote job.
 */
export type Suggestion = {
  label: string;
  data: Pick<TrackData, "adzuna_country" | "queries" | "scoring_guidance">;
  filters: Pick<
    TrackFilters,
    | "title_include"
    | "domain_include"
    | "title_exclude"
    | "function_exclude"
    | "max_years_experience"
    | "locations"
  >;
};

const INSTRUCTIONS = `You set up a job search for the person whose CV follows. Use only what the CV shows; do not invent experience.

Return ONLY one JSON object with these keys:
- label: the role to look for, 2 to 4 words
- country: two-letter code of the country they live in, or ""
- city: the city they live in, or ""
- queries: 3 to 5 job titles to type into a job board, the best fit first; each short and common in real adverts, at the level they can get now. Include one in the main language of the country when adverts there use it
- title_words: 5 to 10 single words, one of which a fitting job title contains, in English and in the language of the country
- subject_words: 10 to 16 words or short phrases naming the field of work, in both languages; a fitting advert contains at least one. Leave out words any advert may use, such as "impact", "data" or "team"
- exclude_levels: words in job titles above or below their level, in both languages, such as director, head of, manager, intern
- exclude_areas: 8 to 15 words in job titles for kinds of work that a search for these titles brings up and that do not fit them
- years_of_experience: full years of relevant work so far, as a number
- notes: 60 to 120 words in plain English, first person, for the person who scores each advert: the roles wanted, their strongest skills and tools, their languages with the level of each, and what should score low`;

/** Words as the form stores them: lower case, no repeats. */
function words(value: unknown, most: number): string[] {
  if (!Array.isArray(value)) return [];
  const clean = value
    .filter((word): word is string => typeof word === "string")
    .map((word) => word.replace(/,/g, " ").replace(/\s+/g, " ").trim().toLowerCase())
    .filter((word) => word && word.length <= 60);
  return [...new Set(clean)].slice(0, most);
}

function text(value: unknown, most: number): string {
  return typeof value === "string" ? value.trim().slice(0, most) : "";
}

/** The model's answer as form values, with anything unusable left empty. */
export function toSuggestion(answer: unknown): Suggestion {
  const raw = (answer && typeof answer === "object" ? answer : {}) as Record<string, unknown>;
  const queries = words(raw.queries, 5);
  if (!queries.length) {
    throw new CvNotUnderstood("No job titles came out of your CV. Try again.");
  }

  // Excluding a word of a wanted title would throw away the very jobs searched for.
  const wanted = queries.map((query) => ` ${query} `);
  const allowed = (word: string) => !wanted.some((query) => query.includes(` ${word} `));

  // Asked for as a code, but a model sometimes answers with the name.
  const place = text(raw.country, 40);
  const country = place.length === 2 ? place.toLowerCase() : countryCode(place);
  const city = text(raw.city, 60).toLowerCase();
  const years = raw.years_of_experience;

  return {
    label: text(raw.label, 40) || queries[0],
    data: {
      adzuna_country: COUNTRIES.find((c) => c.code === country)?.code ?? "",
      queries,
      scoring_guidance: text(raw.notes, 2000),
    },
    filters: {
      title_include: words(raw.title_words, 12),
      domain_include: words(raw.subject_words, 20),
      title_exclude: words(raw.exclude_levels, 20).filter(allowed),
      function_exclude: words(raw.exclude_areas, 20).filter(allowed),
      // Adverts often ask for a little more than they settle for.
      max_years_experience:
        typeof years === "number" && years >= 0 && years <= 40 ? Math.floor(years) + 2 : null,
      locations: city ? [city] : [],
    },
  };
}

/** The CV without the phone, email and links, which say nothing about the job. */
function cvForSearch(profile: Profile): string {
  const details = (profile.contact?.details ?? []).filter(
    (detail) => typeof detail === "string" && !/@|https?:|www\.|linkedin|\d{3}/i.test(detail),
  );
  return agentText({ ...profile, contact: { name: "", details } });
}

export async function searchFromCv(profile: Profile): Promise<Suggestion> {
  const today = new Date().toISOString().slice(0, 10);
  const answer = await askGemini(
    `${INSTRUCTIONS}\n\nToday is ${today}.\n\nCV:\n${cvForSearch(profile).slice(0, 20000)}`,
    ["gemini-flash-latest"],
  );
  let parsed: unknown;
  try {
    parsed = parseJson(answer);
  } catch {
    throw new CvNotUnderstood("The model did not return a readable answer. Try again.");
  }
  return toSuggestion(parsed);
}
