"use client";

import Tag from "@/components/Tag";
import { useState } from "react";

/** Words are stored in lower case; a place is shown the way it is written. */
function placeName(value: string): string {
  if (value.length <= 3) return value.toUpperCase(); // uk, usa, uae
  return value.replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase());
}

/**
 * A list of words, entered one at a time.
 *
 * Every filter in a track is a list of keywords, and a comma-separated text box
 * makes it impossible to see where one keyword ends. Tags make the list
 * countable at a glance and removable one by one.
 */
export default function TagInput({
  id,
  label,
  hint,
  values,
  placeholder,
  places = false,
  onChange,
}: {
  id: string;
  label: string;
  /** Shown on hover and read out by a screen reader. */
  hint?: string;
  values: string[];
  placeholder?: string;
  /** The words are cities or countries, shown with capitals. */
  places?: boolean;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    // Pasting "analyst, associate" should produce two tags, not one.
    const added = raw
      .split(",")
      .map((word) => word.trim().toLowerCase())
      .filter((word) => word && !values.includes(word));
    if (added.length) onChange([...values, ...added]);
    setDraft("");
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(draft);
    } else if (event.key === "Backspace" && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    // The hint is a tooltip, so that the page stays a clean list of fields.
    <div title={hint}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        {values.length > 1 && (
          <button
            type="button"
            onClick={() => onChange([])}
            aria-label={`Clear all: ${label}`}
            className="shrink-0 cursor-pointer text-sm text-ink-faint transition-colors duration-150 hover:text-red-700"
          >
            Clear all
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="sr-only">
          {hint}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-lg border border-field bg-field px-4 py-2.5 transition-colors duration-150 focus-within:border-brand">
        {values.map((value) => (
          <Tag
            key={value}
            text={places ? placeName(value) : value}
            onRemove={() => onChange(values.filter((v) => v !== value))}
          />
        ))}
        {/* Browsers read labels like "City" as an address form; a name that
            says "search" keeps their autofill icons out. */}
        <input
          id={id}
          aria-describedby={hint && `${id}-hint`}
          name={`search-${id}`}
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft && add(draft)}
          placeholder={values.length ? "" : placeholder}
          className="min-w-16 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-faint"
        />
      </div>
    </div>
  );
}
