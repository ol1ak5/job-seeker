import { GoogleGenAI } from "@google/genai";

/**
 * Reading a CV into the structured profile the pipeline runs on.
 *
 * The schema below is the same one src/profile.py renders back out, so a
 * profile produced here and a profile written by hand are indistinguishable
 * downstream. If you change the schema, change both.
 *
 * This is the only place a CV is interpreted. The `jobseeker import-cv`
 * command did the same job in Python and is being retired: importing happens
 * on the site now, so there is one implementation, not two drifting ones.
 */

export type Profile = {
  contact: { name: string; details: string[] };
  headline: unknown;
  sections: { title: string; type: string; items: unknown[] }[];
  /** Your corrections, by section title; each replaces that section's text. */
  section_edits?: Record<string, string>;
};

export class CvNotUnderstood extends Error {}

/** Gemini refused because the account is out of requests, not because of the CV. */
export class GeminiQuota extends Error {}

/**
 * Pro reads a CV best, but the free tier gives it far fewer requests than
 * Flash, sometimes none. When Pro is refused or unavailable, Flash does the job.
 */
const MODELS = ["gemini-pro-latest", "gemini-flash-latest"];

/** Whether a failed call is worth repeating with the next model. */
export function isRefusal(error: unknown): boolean {
  return /\b(429|402|404|503)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|NOT_FOUND/.test(String(error));
}

/** Gemini is overloaded for a moment: the same model may answer seconds later. */
export function isBusy(error: unknown): boolean {
  return /\b503\b|UNAVAILABLE|overloaded/i.test(String(error));
}

/** The words for a refusal: a daily limit, or one that passes in a minute. */
export function quotaMessage(error: unknown): string | null {
  const text = String(error);
  if (/\b(429|402)\b|RESOURCE_EXHAUSTED/.test(text)) {
    return /per ?day|prepayment/i.test(text)
      ? "Gemini's daily limit ran out."
      : "Gemini is busy. Try again in a minute.";
  }
  return isBusy(error) ? "Gemini is busy. Try again in a minute." : null;
}

function instructions(tracks: string[]) {
  return `You convert a CV into a structured profile. Output ONLY data that appears in the CV - never invent employers, dates, metrics, skills or qualifications. Omit anything the CV does not state.

Schema:
- contact: {name, details: [strings - location, phone, email, links]}. Write a link as [label](address), taking its address from LINKS IN THE FILE when the CV shows only a label such as LinkedIn. That list is not a section of the CV
- headline: {default: '<one-line positioning that fits any role>', variants: {<track>: '<one-line positioning>'}} with a variant for each of these tracks: ${tracks.join(", ")}
- sections: ordered list; each {title, type, items, tracks?} where type is:
  * entries - jobs/projects: items have heading, subheading?, dates?, bullets[{default: text}], subitems?
  * categories - skills: items have label and values[]
  * inline - one line joined by dots: items are plain strings
  * list - certifications/education: items have text and dates?
  * text - paragraphs: items are plain strings

Use the CV's own section titles and order. Put a job's location in subheading and its period in dates. If a section belongs to only some tracks, add tracks: [..] to it.

Return ONLY a single JSON object - no markdown fences, no commentary before or after.`;
}

/** The JSON in a model's answer, with or without a code fence around it. */
export function parseJson(raw: string): unknown {
  const text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return JSON.parse(fenced ? fenced[1].trim() : text);
}

function parseProfile(raw: string): Profile {
  let data: unknown;
  try {
    data = parseJson(raw);
  } catch {
    throw new CvNotUnderstood(
      "The model did not return a readable profile. Try uploading again.",
    );
  }
  const profile = data as Profile;
  if (!profile?.contact || !Array.isArray(profile?.sections)) {
    throw new CvNotUnderstood(
      "The model could not find a name or any sections in that file. Is it a CV?",
    );
  }
  return profile;
}

/**
 * One question to Gemini, asked of each model in turn until one answers.
 * Returns the text, which may be empty.
 */
export async function askGemini(contents: string, models: string[]): Promise<string> {
  const apiKey = (process.env.GOOGLE_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "");
  if (!apiKey) {
    throw new CvNotUnderstood("CV reading is not configured on this deployment.");
  }

  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown;
  // Each model gets a second try when Gemini is only overloaded.
  const attempts = models.flatMap((model) => [model, model]);
  for (const [i, model] of attempts.entries()) {
    if (i % 2 === 1 && !isBusy(lastError)) continue;
    if (i % 2 === 1) await new Promise((resolve) => setTimeout(resolve, 3000));
    try {
      const response = await ai.models.generateContent({ model, contents });
      return response.text ?? "";
    } catch (error) {
      lastError = error;
      // Logged so the deployment's logs say what Gemini answered.
      console.error(`Asking ${model} failed:`, String(error).slice(0, 500));
      if (!isRefusal(error)) throw error;
    }
  }
  throw new GeminiQuota(quotaMessage(lastError) ?? "Gemini did not answer. Try again later.");
}

export async function profileFromCv(
  cvText: string,
  tracks: string[],
): Promise<Profile> {
  const answer = await askGemini(
    `${instructions(tracks.length ? tracks : ["general"])}

CV TEXT:
${cvText.slice(0, 20000)}

Produce the profile now.`,
    MODELS,
  );
  if (!answer) {
    throw new CvNotUnderstood("The model returned nothing. Try uploading again.");
  }
  return parseProfile(answer);
}
