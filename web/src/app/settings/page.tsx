import AppHeader from "@/components/AppHeader";
import PageIntro from "@/components/PageIntro";
import TrackForm from "@/components/TrackForm";
import { createClient } from "@/lib/supabase/server";
import { isSessionError } from "@/lib/supabase/session";
import type { TrackRow } from "@/lib/tracks";
import { redirect } from "next/navigation";

export const metadata = { title: "Your profile - Job Seeker" };

export default async function SettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data, error }, { data: cv }] = await Promise.all([
    supabase.from("tracks").select("id, name, label, data, enabled").order("name"),
    supabase.from("profiles").select("name").eq("name", "master").maybeSingle(),
  ]);

  if (isSessionError(error)) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen">
      <AppHeader />

      <section className="px-4 pt-14 pb-10 sm:px-6 sm:pt-20">
        <PageIntro title="Your profile." subtitle="What to look for, and what to skip." />
      </section>

      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        {error ? (
          <p className="text-sm text-red-700">
            Could not load your searches: {error.message}
          </p>
        ) : (
          <TrackForm initialTracks={(data ?? []) as TrackRow[]} userId={user.id} hasCv={Boolean(cv)} />
        )}
      </div>
    </main>
  );
}
