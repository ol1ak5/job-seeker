"use client";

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
 * makes it impossible to see where one keyword ends. Here each word carries its
 * own remove button. The text looks the same as in the plain fields beside it.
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
  hint?: string;
  values: string[];
  placeholder?: string;
  /** The words are cities or countries, shown with capitals. */
  places?: boolean;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    // Pasting "analyst, associate" should produce two words, not one.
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
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-line bg-surface px-3 py-2 focus-within:border-brand">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1.5 text-sm text-ink"
          >
            {places ? placeName(value) : value}
            <button
              type="button"
              onClick={() => onChange(values.filter((v) => v !== value))}
              aria-label={`Remove ${value}`}
              className="cursor-pointer text-ink-faint transition-colors duration-150 hover:text-red-700"
            >
              &times;
            </button>
          </span>
        ))}
        {/* Browsers read labels like "City" as an address form; a name that
            says "search" keeps their autofill icons out. */}
        <input
          id={id}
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
          className="min-w-16 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint"
        />
      </div>
    </div>
  );
}
