/**
 * One entered value with its own remove button. Every text field on the
 * Profile page shows what it holds this way, whether it takes one or many.
 */
export default function Tag({
  text,
  onRemove,
  children,
}: {
  text: string;
  onRemove: () => void;
  /** Replaces the plain text, when the text itself can be clicked. */
  children?: React.ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1 rounded bg-line-soft px-2 py-0.5 text-xs text-ink-soft">
      {children ?? text}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${text}`}
        className="cursor-pointer text-ink-faint transition-colors duration-150 hover:text-red-700"
      >
        &times;
      </button>
    </span>
  );
}
