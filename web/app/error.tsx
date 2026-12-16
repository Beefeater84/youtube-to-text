"use client";

import Link from "next/link";

/** Friendly fallback instead of Next's "Application error" screen. */
export default function ErrorPage() {
  return (
    <section className="mx-auto max-w-[960px] px-4 pb-12 pt-10 text-center md:px-6">
      <h1 className="font-headline text-[1.6rem] font-bold">Something went wrong</h1>
      <p className="mt-3 font-body text-[0.95rem] text-ink-muted">
        The app may have just been updated. Reload the page and try again.
      </p>
      <p className="mt-2 font-body text-[0.95rem] text-ink-muted">
        Still not working? If you keep transcripts in Supabase and changed its
        password or key,{" "}
        <Link href="/settings#storage" className="underline underline-offset-2 hover:text-ink">
          enter the new ones in Settings
        </Link>
        .
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 cursor-pointer border-2 border-ink bg-ink px-6 py-2.5 font-body text-[0.9rem] font-bold text-paper hover:bg-paper hover:text-ink"
      >
        Reload page
      </button>
    </section>
  );
}
