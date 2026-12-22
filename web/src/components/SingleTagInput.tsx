"use client";

import Tag from "@/components/Tag";
import { useState } from "react";

/**
 * A field that holds one value, shown like the lists of TagInput: plain text
 * while it is typed, a tag once it is finished. Clicking the tag's text edits
 * it, and its cross clears it.
 */
export default function SingleTagInput({
  id,
  label,
  hint,
  value,
  shown = value,
  complete = value.trim() !== "",
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  /** Shown on hover and read out by a screen reader. */
  hint?: string;
  value: string;
  /** What the tag says, when it is not what was typed. */
  shown?: string;
  /** Whether the value can be shown as a tag; until then it stays text. */
  complete?: boolean;
  placeholder?: string;
  onChange: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  // Keeps the keyboard's place when the text and the tag swap.
  const [takeFocus, setTakeFocus] = useState(false);

  function edit() {
    setTakeFocus(true);
    setEditing(true);
  }

  return (
    // The hint is a tooltip, so that the page stays a clean list of fields.
    <div title={hint}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="sr-only">
          {hint}
        </p>
      )}

      <div className="mt-2 flex items-center rounded-lg border border-field bg-field px-4 py-2.5 transition-colors duration-150 focus-within:border-brand">
        {complete && !editing ? (
          <Tag
            text={shown}
            onRemove={() => {
              onChange("");
              edit();
            }}
          >
            <button
              id={id}
              type="button"
              autoFocus={takeFocus}
              onClick={edit}
              aria-label={`${label} ${shown}. Edit`}
              className="cursor-text truncate"
            >
              {shown}
            </button>
          </Tag>
        ) : (
          <input
            id={id}
            aria-describedby={hint && `${id}-hint`}
            name={`search-${id}`}
            value={value}
            autoFocus={takeFocus}
            onFocus={() => setEditing(true)}
            onBlur={() => {
              setTakeFocus(false);
              setEditing(false);
            }}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (!complete) return;
              setTakeFocus(true);
              setEditing(false);
            }}
            placeholder={placeholder}
            autoComplete="off"
            data-1p-ignore
            data-lpignore="true"
            data-form-type="other"
            className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-faint"
          />
        )}
      </div>
    </div>
  );
}
