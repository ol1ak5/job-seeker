import { enDash } from "./dash";

/**
 * Facts about a vacancy that both halves of the app need.
 *
 * This file carries no "use client" marker, so it stays neutral: a Server
 * Component may call these functions directly, and a Client Component may
 * import them too. A helper defined inside a "use client" file cannot be called
 * from the server at all - React only knows how to send components across that
 * boundary, not plain functions - which is why these live here rather than in
 * VacancyTable.
 */

export type Vacancy = {
  id: string;
  track: string;
  title: string;
  company: string;
  location: string | null;
  url: string;
  source: string;
  posted: string | null;
  score: number | null;
  verdict: string | null;
  matching_points: string[] | null;
  gaps: string[] | null;
  flags: string[] | null;
  applications:
    | {
        status: string;
        applied_at: string | null;
        notes?: string | null;
        applied_text?: string | null;
        /** Values of the columns you added, keyed by column id. */
        extra?: Record<string, string> | null;
      }[]
    | null;
  cvs: { id: string }[] | null;
  /** When the search first saved it. */
  created_at?: string;
  /** Set when you removed it from the list; absent before migration 0007. */
  hidden_at?: string | null;
};

/** The vacancy with the short dash in everything written outside the site. */
export function withEnDashes(vacancy: Vacancy): Vacancy {
  const all = (points: string[] | null) => points?.map(enDash) ?? null;
  return {
    ...vacancy,
    title: enDash(vacancy.title),
    company: enDash(vacancy.company),
    location: vacancy.location && enDash(vacancy.location),
    matching_points: all(vacancy.matching_points),
    gaps: all(vacancy.gaps),
    flags: all(vacancy.flags),
  };
}

export function statusOf(vacancy: Vacancy): string {
  return vacancy.applications?.[0]?.status ?? "interested";
}

/** Stages that mean you acted on a vacancy, so clearing the list keeps it. */
export const ACTIVE_STATUSES = ["applied", "interview", "offer"];

/** A column you added to the table yourself. */
export type CustomColumn = { id: string; name: string };
