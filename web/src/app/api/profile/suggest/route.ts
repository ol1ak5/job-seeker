import { CvNotUnderstood, GeminiQuota, type Profile } from "@/lib/profileFromCv";
import { searchFromCv, type Suggestion } from "@/lib/searchFromCv";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * Drafting a search from the saved CV. The form shows the draft, and the person
 * corrects and saves it.
 *
 * The draft is kept beside the CV, so opening the page again before saving does
 * not pay for a second reading. A new CV replaces the row, and the draft with it.
 */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }

  const { data: row, error } = await supabase
    .from("profiles")
    .select("data")
    .eq("name", "master")
    .maybeSingle();
  if (error) {
    return Response.json({ error: `Could not load your CV: ${error.message}` }, { status: 500 });
  }
  if (!row) {
    return Response.json({ error: "Upload a CV first." }, { status: 404 });
  }

  const profile = row.data as Profile & { suggestion?: Suggestion };
  if (profile.suggestion) return Response.json(profile.suggestion);

  try {
    const suggestion = await searchFromCv(profile);
    // Drafting takes a while: a CV uploaded or corrected meanwhile must not be
    // overwritten with the one this draft was made from.
    const { data: now } = await supabase
      .from("profiles")
      .select("data")
      .eq("name", "master")
      .maybeSingle();
    if (now && JSON.stringify(now.data) === JSON.stringify(row.data)) {
      const { error: saveError } = await supabase
        .from("profiles")
        .update({ data: { ...profile, suggestion } })
        .eq("name", "master");
      if (saveError) console.error("Keeping a drafted search failed:", saveError.message);
    }
    return Response.json(suggestion);
  } catch (exc) {
    if (exc instanceof CvNotUnderstood) {
      return Response.json({ error: exc.message }, { status: 422 });
    }
    if (exc instanceof GeminiQuota) {
      return Response.json({ error: exc.message }, { status: 429 });
    }
    console.error("Drafting a search from a CV failed:", exc);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
