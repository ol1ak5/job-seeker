"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/**
 * Ask the engine to rewrite the CV for one vacancy.
 *
 * The same machinery as the search button - a job row, a runner, a poll - but
 * one model call rather than thirty, so it comes back in about a minute.
 */
export default function TailorButton({
  vacancyId,
  hasCv,
  runningJob = null,
}: {
  vacancyId: string;
  hasCv: boolean;
  /** The job already writing this CV when the page was loaded. */
  runningJob?: string | null;
}) {
  const [jobId, setJobId] = useState<string | null>(runningJob);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  // Still "Writing..." until the refreshed page brings the finished CV.
  const [refreshing, startRefresh] = useTransition();
  const working = starting || jobId !== null || refreshing;

  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(async () => {
      // A poll that fails is not an answer: the next one asks again.
      const poll = await fetch(`/api/jobs?id=${jobId}`).catch(() => null);
      if (!poll?.ok) return;
      const { job } = await poll.json();
      if (job?.status === "queued" || job?.status === "running") return;

      setJobId(null);
      if (job?.status === "done") {
        startRefresh(() => router.refresh());
      } else {
        setError(
          job?.error?.trim().split("\n").slice(-1)[0].slice(0, 200) ||
            "The CV could not be written.",
        );
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [jobId, router]);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "adapt", vacancy_id: vacancyId }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Could not start.");
      else setJobId(data.job.id);
    } catch {
      setError("Could not reach the server.");
    }
    setStarting(false);
  }

  // Small pills, like "Tailor CV" in the example on the front page.
  const pill =
    "cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors duration-150 disabled:opacity-50";
  return (
    <span className="inline-flex flex-wrap items-center gap-2 whitespace-nowrap">
      {hasCv && (
        <a
          href={`/cvs?vacancy=${vacancyId}`}
          className={`${pill} border-brand/20 bg-brand/10 font-medium text-brand hover:bg-brand/15`}
        >
          Open
        </a>
      )}
      <button
        onClick={start}
        disabled={working}
        title={hasCv ? "Write another CV for this vacancy" : "Write a CV for this vacancy. It takes about a minute."}
        className={
          hasCv && !error
            ? "cursor-pointer text-xs text-ink-faint transition-colors duration-150 hover:text-brand disabled:opacity-50"
            : `${pill} ${error ? "border-red-200 text-red-700" : "border-line text-ink-soft hover:border-brand/40 hover:text-brand"}`
        }
      >
        {working ? (
          "Writing..."
        ) : error ? (
          "Retry"
        ) : hasCv ? (
          "Redo"
        ) : (
          "Tailor CV"
        )}
      </button>
      {error && (
        <span role="status" className="w-full max-w-44 text-xs whitespace-normal text-red-700">
          {error}
        </span>
      )}
    </span>
  );
}
