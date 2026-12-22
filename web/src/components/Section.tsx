/**
 * One block of a signed-in page: its title and a short explanation on the
 * left, its content on the right, and a line above that separates it from the
 * block before. Profile and My CV are both built from these, so their type
 * and spacing always match. On a phone the title sits above the content.
 */
export default function Section({
  title,
  text,
  labelFor,
  children,
}: {
  /** Left out for the closing row of buttons. */
  title?: string;
  text?: string;
  /** The field this title names, when the block holds a single one. */
  labelFor?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`grid gap-x-15 gap-y-6 border-t border-line lg:grid-cols-[20.625rem_1fr] ${
        title ? "py-12" : "pt-8"
      }`}
    >
      {title && (
        <div>
          <h2 className="text-[22px] leading-snug font-semibold tracking-tight text-ink">
            {labelFor ? <label htmlFor={labelFor}>{title}</label> : title}
          </h2>
          {text && <p className="mt-1.5 max-w-64 text-sm leading-relaxed text-ink-faint">{text}</p>}
        </div>
      )}
      <div className="min-w-0 lg:col-start-2">{children}</div>
    </section>
  );
}
