import AppHeader from "@/components/AppHeader";
import DashboardToolbar from "@/components/DashboardToolbar";
import type { Job } from "@/components/SearchButton";
import GettingStarted from "@/components/GettingStarted";
import StatLine from "@/components/StatLine";
import VacancyTable from "@/components/VacancyTable";
import type { CustomColumn, Vacancy } from "@/lib/vacancies";

export type DashboardProps = {
  userId: string;
  tracks: string[];
  /** Whether a CV has been uploaded; the preview leaves it out. */
  hasCv?: boolean;
  vacancies: Vacancy[];
  stats: { total: number; strong: number; applied: number; inProcess: number };
  latestJob: Job | null;
  error: string | null;
  /** False until the database has migration 0005. */
  appliedTextReady?: boolean;
  customColumns?: CustomColumn[];
  /** False until the database has migration 0006. */
  customColumnsReady?: boolean;
  /** CVs being written right now: job id by vacancy id. */
  cvJobs?: Record<string, string>;
};

/**
 * The signed-in home page: a working sheet, not a pitch. The title and where
 * the search stands on the left, the two actions on the right, and everything
 * under them is the list.
 *
 * Kept apart from the page that loads the data so that it renders the same
 * from any source - the database in production, sample rows in a preview.
 */
export default function Dashboard({
  userId,
  tracks,
  hasCv = true,
  vacancies,
  stats,
  latestJob,
  error,
  appliedTextReady = true,
  customColumns = [],
  customColumnsReady = true,
  cvJobs,
}: DashboardProps) {
  return (
    <main className="min-h-screen">
      <AppHeader wide />

      <div className="mx-auto max-w-7xl px-4 pt-8 pb-20 sm:px-6">
        {error ? (
          <>
            <h1 className="text-3xl font-semibold tracking-tight text-ink">Vacancies</h1>
            <p className="mt-6 text-sm text-red-700">
              Could not load vacancies: {error}
            </p>
          </>
        ) : (
          <DashboardToolbar userId={userId} tracks={tracks} hasCv={hasCv} latestJob={latestJob}>
            <h1 className="text-3xl font-semibold tracking-tight text-ink">Vacancies</h1>
            <div className="mt-2">
              <StatLine {...stats} />
            </div>
          </DashboardToolbar>
        )}

        <div className="mt-8">
          {!error && vacancies.length === 0 && (
            <GettingStarted
              hasCv={hasCv}
              hasProfile={tracks.length > 0}
              searched={latestJob?.status === "done"}
            />
          )}

          {vacancies.length > 0 && <VacancyTable
              vacancies={vacancies}
              userId={userId}
              appliedTextReady={appliedTextReady}
              customColumns={customColumns}
              customColumnsReady={customColumnsReady}
              cvJobs={cvJobs}
              lastSearchAt={latestJob?.status === "done" ? latestJob.finished_at : null}
              newSince={latestJob?.status === "done" ? latestJob.created_at : null}
            />}
        </div>
      </div>
    </main>
  );
}
