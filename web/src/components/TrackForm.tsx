"use client";

import SingleTagInput from "@/components/SingleTagInput";
import TagInput from "@/components/TagInput";
import { createClient } from "@/lib/supabase/client";
import {
  COUNTRIES,
  emptyTrack,
  slugify,
  withDefaults,
  type TrackData,
  type TrackRow,
} from "@/lib/tracks";
import { countryCode } from "@/lib/publicSearch";
import type { Suggestion } from "@/lib/searchFromCv";
import { useEffect, useRef, useState } from "react";
import Section from "@/components/Section";

const FIELD =
  "w-full rounded-lg border border-field bg-field px-4 py-2.5 text-[15px] text-ink transition-colors duration-150 outline-none placeholder:text-ink-faint focus:border-brand";

type Draft = { id: string | null; label: string; data: TrackData };

function blankDraft(): Draft {
  return { id: null, label: "", data: emptyTrack() };
}

function draftOf(row: TrackRow): Draft {
  return { id: row.id, label: row.label || row.name, data: withDefaults(row.data) };
}

/**
 * The country is typed freely, in English or Spanish. Only the countries the
 * job index covers can be searched, so anything else is pointed out - with the
 * list of those that work - rather than saved.
 */
function CountryInput({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  const [text, setText] = useState(() => COUNTRIES.find((c) => c.code === code)?.name ?? "");
  const typed = text.trim() ? countryCode(text) : undefined;
  const covered = COUNTRIES.some((c) => c.code === typed);

  return (
    <div>
      <SingleTagInput
        id="country"
        label="Country"
        hint="The country where the search looks for jobs."
        value={text}
        shown={COUNTRIES.find((c) => c.code === typed)?.name}
        complete={covered}
        placeholder="Type a country"
        onChange={(next) => {
          setText(next);
          const match = countryCode(next);
          onChange(match && COUNTRIES.some((c) => c.code === match) ? match : "");
        }}
      />
      {text.trim() !== "" && !covered && (
        <p className="mt-1 text-xs leading-relaxed text-red-700">
          The search does not cover this country yet. It covers{" "}
          {COUNTRIES.map((c) => c.name).join(", ")}.
        </p>
      )}
    </div>
  );
}

/**
 * The screen where a search is defined.
 *
 * Everything the Python search graph consults - which phrases to send to the
 * job boards, which titles count, which city, what disqualifies a posting -
 * is edited here and saved to the `tracks` table. Row Level Security means the
 * browser can write straight to the database: it can only ever touch rows
 * belonging to the signed-in user.
 */
export default function TrackForm({
  initialTracks,
  userId,
  hasCv,
}: {
  initialTracks: TrackRow[];
  userId: string;
  /** Whether there is a CV to fill the form in from. */
  hasCv: boolean;
}) {
  const [tracks, setTracks] = useState(initialTracks);
  const [draft, setDraft] = useState<Draft>(() =>
    initialTracks.length ? draftOf(initialTracks[0]) : blankDraft(),
  );
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const startFromCv = hasCv && initialTracks.length === 0;
  const [filling, setFilling] = useState(startFromCv);
  const [fillNote, setFillNote] = useState<{ text: string; failed: boolean } | null>(null);
  // Some fields keep what is being typed to themselves; a new key resets them.
  const [fills, setFills] = useState(0);

  const filters = draft.data.filters;
  const name = slugify(draft.label);

  // Nothing to save: the form says what the database already holds.
  const stored = tracks.find((t) => t.id === draft.id);
  const isSaved = stored !== undefined && JSON.stringify(draftOf(stored)) === JSON.stringify(draft);

  function setData(patch: Partial<TrackData>) {
    setDraft((d) => ({ ...d, data: { ...d.data, ...patch } }));
    setStatus(null);
  }

  function setFilters(patch: Partial<TrackData["filters"]>) {
    setDraft((d) => ({
      ...d,
      data: { ...d.data, filters: { ...d.data.filters, ...patch } },
    }));
    setStatus(null);
  }

  /** Fills the form in from the CV. Nothing is stored until it is saved. */
  async function fillFromCv() {
    let note = { text: "Could not reach the server.", failed: true };
    try {
      const response = await fetch("/api/profile/suggest", { method: "POST" });
      const body = await response.json();
      if (!response.ok) {
        note = { text: body.error ?? "Could not read your CV.", failed: true };
      } else {
        const { label, data, filters: suggested } = body as Suggestion;
        setDraft((d) => ({
          ...d,
          label,
          data: { ...d.data, ...data, filters: { ...d.data.filters, ...suggested } },
        }));
        setFills((n) => n + 1);
        note = {
          text: "Filled in from your CV, not saved yet. Check each field and add where you are authorised to work.",
          failed: false,
        };
      }
    } catch {
      // The note already says it.
    }
    setFillNote(note);
    setFilling(false);
  }

  // The first search starts from the CV; later ones are for something else.
  const started = useRef(false);
  useEffect(() => {
    if (!startFromCv || started.current) return;
    started.current = true;
    fillFromCv();
  }, [startFromCv]);

  async function save() {
    if (!name) {
      setStatus("Give the search a name first.");
      return;
    }
    // Without a country the job index has nowhere to look, and the search
    // would quietly find nothing.
    if (!draft.data.adzuna_country) {
      setStatus("Type the country to search in.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const row = { user_id: userId, name, label: draft.label, data: draft.data };

    const { data, error } = draft.id
      ? await supabase.from("tracks").update(row).eq("id", draft.id).select().single()
      : await supabase.from("tracks").insert(row).select().single();

    setSaving(false);
    if (error) {
      setStatus(
        error.code === "23505"
          ? `You already have a search called "${name}". Pick another name.`
          : `Could not save: ${error.message}`,
      );
      return;
    }

    const saved = data as TrackRow;
    setTracks((prev) => {
      const rest = prev.filter((t) => t.id !== saved.id);
      return [...rest, saved].sort((a, b) => a.name.localeCompare(b.name));
    });
    setDraft(draftOf(saved));
    setFillNote(null);
    setStatus("Saved.");
  }

  async function remove() {
    if (!draft.id) return;
    if (!confirm(`Delete the "${draft.label}" search? Vacancies already found stay.`)) {
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("tracks").delete().eq("id", draft.id);
    if (error) {
      setStatus(`Could not delete: ${error.message}`);
      return;
    }
    const rest = tracks.filter((t) => t.id !== draft.id);
    setTracks(rest);
    setDraft(rest.length ? draftOf(rest[0]) : blankDraft());
    setStatus("Deleted.");
  }

  return (
    <div>
      {/* ------------------------------------------------- the saved searches */}
      <nav
        aria-label="Saved searches"
        className="mb-11 flex flex-wrap justify-center gap-x-8 gap-y-3 text-base"
      >
        {[...tracks, null].map((track) => {
          const current = draft.id === (track?.id ?? null);
          return (
            <button
              key={track?.id ?? "new"}
              disabled={filling}
              onClick={() => {
                setFillNote(null);
                setDraft(track ? draftOf(track) : blankDraft());
                setStatus(null);
              }}
              aria-current={current ? "true" : undefined}
              className={`cursor-pointer border-b-2 pb-1 transition-colors duration-150 ${
                current
                  ? "border-brand font-medium text-brand"
                  : "border-transparent text-ink-faint hover:text-brand"
              }`}
            >
              {track ? track.label || track.name : "+ New search"}
            </button>
          );
        })}
      </nav>

      {(filling || fillNote) && (
        <p
          role="status"
          className={`mx-auto mb-11 max-w-xl text-center text-[15px] leading-relaxed text-balance ${
            fillNote?.failed ? "text-red-700" : "text-ink-soft"
          }`}
        >
          {filling ? "Filling this in from your CV..." : fillNote?.text}
          {!filling && fillNote?.failed && (
            <button
              type="button"
              onClick={() => {
                setFilling(true);
                fillFromCv();
              }}
              className="ml-2 cursor-pointer text-brand hover:underline"
            >
              Try again
            </button>
          )}
        </p>
      )}

      {/* ------------------------------------------------------------ the form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <fieldset disabled={filling} className="min-w-0 transition-opacity duration-150 disabled:opacity-50">
        <Section title="The search" text="What it is called and where it looks.">
          <div className="space-y-5">
            <SingleTagInput
              key={`label-${draft.id ?? "new"}-${fills}`}
              id="label"
              label="Name"
              hint="What you are looking for, in a few words."
              value={draft.label}
              placeholder="Type a job title or field"
              onChange={(label) => {
                setDraft((d) => ({ ...d, label }));
                setStatus(null);
              }}
            />

            <div className="grid gap-x-7 gap-y-5 sm:grid-cols-2">
              <CountryInput
                key={`${draft.id ?? "new"}-${fills}`}
                code={draft.data.adzuna_country}
                onChange={(adzuna_country) => setData({ adzuna_country })}
              />

              <TagInput
                id="locations"
                places
                label="City"
                hint="Only these cities are kept. Leave empty for any."
                values={filters.locations}
                placeholder="Type a city"
                onChange={(locations) => setFilters({ locations })}
              />
            </div>

            <TagInput
              id="authorised_in"
              places
              label="Where you are authorised to work"
              hint="Remote roles based in other countries are left out, and postings that ask for the right to work elsewhere get a warning. Leave empty to skip this check."
              values={filters.authorised_in}
              placeholder="Type a country"
              onChange={(authorised_in) => setFilters({ authorised_in })}
            />

            <div>
              <p id="remote" className="text-sm font-medium text-ink">
                Remote roles
              </p>
              <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-lg bg-field px-4 py-2.5 text-[15px] text-ink">
                <input
                  type="checkbox"
                  aria-describedby="remote"
                  checked={filters.allow_remote}
                  onChange={(e) => setFilters({ allow_remote: e.target.checked })}
                  className="h-4 w-4 cursor-pointer accent-brand"
                />
                Keep them, wherever they are based
              </label>
            </div>
          </div>
        </Section>

        <Section title="What counts as a match" text="Leave a field empty to skip that check.">
          <div className="space-y-5">
            <TagInput
              id="queries"
              label="Job titles to search for"
              hint="Each one is searched on the job boards separately."
              values={draft.data.queries}
              placeholder="Type a job title"
              onChange={(queries) => setData({ queries })}
            />

            <TagInput
              id="title_include"
              label="Words in the job title"
              hint="Usually the level of the role. Leave empty for any title."
              values={filters.title_include}
              placeholder="Type a word"
              onChange={(title_include) => setFilters({ title_include })}
            />

            <TagInput
              id="domain_include"
              label="Words anywhere in the posting"
              hint="The field or subject of the work. Leave empty to skip this check."
              values={filters.domain_include}
              placeholder="Type a word"
              onChange={(domain_include) => setFilters({ domain_include })}
            />
          </div>
        </Section>

        <Section title="What to filter out" text="Checked against the job title.">
          <div className="space-y-5">
            <TagInput
              id="title_exclude"
              label="Seniority"
              hint="Levels you do not want, above or below yours. Checked against the job title."
              values={filters.title_exclude}
              placeholder="Type a word"
              onChange={(title_exclude) => setFilters({ title_exclude })}
            />

            <TagInput
              id="function_exclude"
              label="Areas"
              hint="Kinds of work you do not want to see. Checked against the job title."
              values={filters.function_exclude}
              placeholder="Type a word"
              onChange={(function_exclude) => setFilters({ function_exclude })}
            />

            <div className="grid gap-x-7 gap-y-5 sm:grid-cols-2">
              <div title="Postings that state nothing are kept.">
                <label htmlFor="years" className="block text-sm font-medium text-ink">
                  Maximum years of experience
                </label>
                <input
                  id="years"
                  name="search-years"
                  type="number"
                  placeholder="No limit"
                  min={0}
                  max={40}
                  value={filters.max_years_experience ?? ""}
                  onChange={(e) =>
                    setFilters({
                      max_years_experience: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className={`mt-2 ${FIELD}`}
                />
              </div>

              <div title="Stops a single large employer filling the list.">
                <label htmlFor="perCompany" className="block text-sm font-medium text-ink">
                  Most results from one company
                </label>
                <input
                  id="perCompany"
                  name="search-per-company"
                  type="number"
                  min={1}
                  max={50}
                  value={filters.max_per_company}
                  onChange={(e) =>
                    setFilters({ max_per_company: Number(e.target.value) || 1 })
                  }
                  className={`mt-2 ${FIELD}`}
                />
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Notes for the scorer"
          labelFor="guidance"
          text="In plain words: the level you want, firms you admire, and anything that should score badly."
        >
          <textarea
            id="guidance"
            name="search-guidance"
            rows={4}
            value={draft.data.scoring_guidance}
            onChange={(e) => setData({ scoring_guidance: e.target.value })}
            placeholder="Describe the roles you want, what makes you a strong fit, and what should score low."
            className={`block leading-relaxed ${FIELD}`}
          />
        </Section>

        <Section>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving || isSaved}
              className={`min-w-32 rounded-full border px-4 py-2 text-sm transition-colors duration-150 ${
                isSaved
                  ? "border-line text-ink-soft"
                  : "cursor-pointer border-brand bg-brand font-medium text-white hover:bg-brand-soft disabled:opacity-50"
              }`}
            >
              {saving ? "Saving..." : isSaved ? "Saved" : draft.id ? "Save changes" : "Create search"}
            </button>
            {draft.id && (
              <button
                type="button"
                onClick={remove}
                className="cursor-pointer rounded-full border border-line px-4 py-2 text-sm text-ink-soft transition-colors duration-150 hover:border-red-300 hover:text-red-700"
              >
                Delete
              </button>
            )}
            {status && (
              <p
                role="status"
                // The button already shows "Saved"; this only announces it.
                className={`text-sm ${status === "Saved." ? "sr-only" : ""} ${
                  status === "Saved." || status === "Deleted."
                    ? "text-ink-soft"
                    : "text-red-700"
                }`}
              >
                {status}
              </p>
            )}
          </div>
        </Section>
        </fieldset>
      </form>
    </div>
  );
}
