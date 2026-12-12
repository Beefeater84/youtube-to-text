import type { Metadata } from "next";
import Link from "next/link";
import { getAllJobs, getAllJobsCount } from "@/entities/transcript";
import { CreateTranscriptForm } from "@/features/create-transcript";
import { DashboardJobList, AutoRefresh } from "@/widgets/dashboard";
import { Pagination } from "@/shared/ui";
import { OPENAI_KEY_SETTING, getSetting } from "@/libs/settings";
import { getBackendConfig } from "@/libs/backend";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard — YouTube to Text",
  description: "Manage your transcript jobs.",
};

const IN_PROGRESS = ["pending", "queued", "processing", "waiting_dependency"];

/** Dashboard: form to submit a video and the list of all transcript jobs. */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const currentPage = Math.max(1, parseInt(pageParam ?? "1", 10) || 1);
  const pageSize = 20;

  const backend = await getBackendConfig();
  const [transcripts, totalCount, apiKey] = await Promise.all([
    getAllJobs(currentPage, pageSize),
    getAllJobsCount(),
    getSetting(OPENAI_KEY_SETTING),
  ]);

  const totalPages = Math.ceil(totalCount / pageSize);
  const hasActiveJobs = transcripts.some((t) => IN_PROGRESS.includes(t.status));

  return (
    <section className="mx-auto max-w-[960px] px-4 pb-12 pt-6 md:px-6">
      <h1 className="font-headline text-[clamp(1.5rem,4vw,2.2rem)] font-bold leading-tight">
        Your Transcripts
      </h1>

      <hr className="rule-double my-6" />

      <p className="mb-6 font-label text-[0.75rem] uppercase tracking-[0.1em] text-ink-muted">
        Stored on:{" "}
        <span className="text-ink">
          {backend.kind === "supabase" ? "Supabase (readable from any computer)" : "this computer"}
        </span>{" "}
        ·{" "}
        <Link href="/settings#storage" className="underline underline-offset-2 hover:text-ink">
          change
        </Link>
      </p>

      {!apiKey && (
        <div className="mb-6 border-3 border-ink bg-ink px-6 py-4 text-paper">
          <p className="font-body text-[0.9rem]">
            Add your OpenAI API key before transcribing.{" "}
            <Link href="/settings" className="font-bold underline underline-offset-2">
              Open Settings →
            </Link>
          </p>
        </div>
      )}

      <CreateTranscriptForm />

      <hr className="rule-thin my-8" />

      <h2 className="mb-4 font-headline text-[1.1rem] uppercase tracking-[0.12em]">
        Recent Jobs
      </h2>

      <DashboardJobList transcripts={transcripts} />
      <AutoRefresh enabled={hasActiveJobs} />

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        basePath="/dashboard"
      />
    </section>
  );
}
