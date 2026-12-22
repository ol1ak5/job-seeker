import Link from "next/link";

/**
 * What to do on an account with no vacancies yet: the CV, the profile, the
 * search, in that order, since each one needs the one before. Finished steps
 * are ticked and only the next one carries a button. The list of vacancies
 * takes its place as soon as there is one.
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
      body: "The job titles you want, the country and city, and what to leave out.",
      done: hasProfile,
      href: "/settings",
      action: "Fill in your profile →",
    },
    searched
      ? {
          title: "Widen your profile and search again",
          body: "The last search found nothing that fits. Add job titles or remove a filter.",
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
  const next = steps.findIndex((step) => !step.done);

  return (
    <section aria-labelledby="getting-started" className="max-w-3xl">
      <h2 id="getting-started" className="text-lg font-semibold tracking-tight text-ink">
        Three steps to your first vacancies
      </h2>
      <ol className="mt-4 divide-y divide-line border-y border-line">
        {steps.map((step, i) => (
          <li
            key={step.title}
            aria-current={i === next ? "step" : undefined}
            className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5"
          >
            <span
              className={`w-5 shrink-0 text-lg font-semibold ${
                i === next ? "text-ink" : "text-ink-faint"
              }`}
            >
              {step.done ? (
                <svg
                  viewBox="0 0 24 24"
                  className="size-5 text-brand"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  role="img"
                  aria-label="Done"
                >
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              ) : (
                i + 1
              )}
            </span>
            <div className="min-w-0 flex-1 basis-56">
              <h3 className={`font-medium ${i === next ? "text-ink" : "text-ink-faint"}`}>
                {step.title}
              </h3>
              {!step.done && (
                <p className={`mt-1 text-sm ${i === next ? "text-ink-soft" : "text-ink-faint"}`}>
                  {step.body}
                </p>
              )}
            </div>
            {i === next && step.href && (
              <Link
                href={step.href}
                className="ml-10 inline-flex rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-soft sm:ml-0"
              >
                {step.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
