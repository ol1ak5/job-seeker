import Link from "next/link";

/**
 * What to do on an account with no vacancies yet: the CV, the profile, the
 * search, in that order, since each one needs the one before. A bar
 * shows how far you are, and only the next step is explained and carries a
 * button. The list of vacancies takes its place as soon as there is one.
 */
export default function GettingStarted({
  hasCv,
  hasProfile,
  searched,
}: {
  hasCv: boolean;
  /** Whether at least one search is saved on the Profile page. */
  hasProfile: boolean;
  /** Whether a search has already finished, and so found nothing. */
  searched: boolean;
}) {
  const steps = [
    {
      title: "Upload your CV",
      body: "A PDF, Word or text file. Check that nothing was lost when it was read.",
      done: hasCv,
      href: "/profile",
      action: "Upload your CV →",
    },
    {
      title: "Fill in your profile",
      body: "The jobs you want and what to leave out. It is filled in from your CV, for you to check.",
      done: hasProfile,
      href: "/settings",
      action: "Fill in your profile →",
    },
    searched
      ? {
          title: "Search again",
          body: "The last search found nothing that fits. Add job titles or remove a filter in your profile, then run it again.",
          done: false,
          href: "/settings",
          action: "Edit your profile →",
        }
      : {
          title: "Run the search",
          body: "Use the button at the top of this page. It takes several minutes, then each vacancy appears with a score against your CV.",
          done: false,
        },
  ];
  // The last step is never done here: its result replaces this guide.
  const next = steps.findIndex((step) => !step.done);
  const current = steps[next];

  return (
    <section aria-labelledby="getting-started" className="border-t border-line pt-16 text-center">
      <h2 id="getting-started" className="text-2xl font-semibold tracking-tight text-ink">
        Three steps to your first vacancies
      </h2>

      <ol className="mx-auto mt-10 grid max-w-3xl grid-cols-3 gap-3">
        {steps.map((step, i) => (
          <li key={step.title} aria-current={i === next ? "step" : undefined}>
            <span
              aria-hidden="true"
              className={`block h-1 ${i <= next ? "bg-brand" : "bg-line"}`}
            />
            <span
              className={`mt-3 block text-sm ${
                i === next ? "font-medium text-ink" : i < next ? "text-ink-soft" : "text-ink-faint"
              }`}
            >
              {step.done ? "✓" : `${i + 1}.`} {step.title}
              {step.done && <span className="sr-only">, done</span>}
            </span>
          </li>
        ))}
      </ol>

      <p className="mx-auto mt-12 max-w-xl leading-relaxed text-balance text-ink-soft">
        {current.body}
      </p>
      {current.href && (
        <Link
          href={current.href}
          className="mt-6 inline-flex rounded-full bg-brand px-6 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-soft"
        >
          {current.action}
        </Link>
      )}
    </section>
  );
}
