"""Worker entry point: polls Postgres for pending jobs and processes them."""

from __future__ import annotations

import logging
import signal
import time

from dotenv import load_dotenv

load_dotenv()

from src import config  # noqa: E402 — must load .env before config reads os.environ
from src.db import (  # noqa: E402
    MissingApiKey,
    apply_schema,
    ensure_storage_dir,
    grab_next_job,
    has_openai_key,
    mark_job_done,
    mark_job_failed,
    recover_stale_jobs,
    refresh_backend,
    requeue_job,
    wait_for_db,
)
from src.models import DependencyPending  # noqa: E402
from src.pipeline.run import run_pipeline  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="[worker] %(asctime)s %(levelname)s %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger(__name__)

_shutting_down = False


def _handle_signal(signum: int, _frame: object) -> None:
    """Set shutdown flag on SIGINT/SIGTERM so the current job can finish."""
    global _shutting_down
    sig_name = signal.Signals(signum).name
    logger.info("received %s, finishing current job...", sig_name)
    _shutting_down = True


def main() -> None:
    """Main polling loop: grabs pending jobs from Postgres and runs the pipeline."""
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    logger.info("starting...")

    wait_for_db()
    apply_schema()
    recover_stale_jobs()
    ensure_storage_dir()

    logger.info(
        "polling every %.1fs (stale=%dmin, maxRetries=%d)",
        config.POLL_INTERVAL_S,
        config.STALE_MINUTES,
        config.MAX_RETRIES,
    )

    key_warning_shown = False
    backend_error: str | None = None
    loop_error: str | None = None

    while not _shutting_down:
        try:
            # Follow the storage backend chosen on the Settings page.
            # Only here, between jobs, so a job never moves mid-way.
            try:
                refresh_backend()
                if backend_error:
                    logger.info("storage backend reachable again")
                    backend_error = None
            except Exception as e:
                message = (str(e).strip().splitlines() or [type(e).__name__])[0]
                if message != backend_error:
                    logger.error(
                        "cannot use the storage backend from Settings, "
                        "staying on the previous one: %s",
                        message,
                    )
                    backend_error = message

            if not has_openai_key():
                if not key_warning_shown:
                    logger.warning(
                        "OpenAI API key is not set, jobs will wait in the queue. "
                        "Open the Settings page of the app and paste your key."
                    )
                    key_warning_shown = True
                time.sleep(config.POLL_INTERVAL_S)
                continue
            key_warning_shown = False

            job = grab_next_job()
            loop_error = None

            if job is None:
                time.sleep(config.POLL_INTERVAL_S)
                continue

            logger.info("processing job %s (video=%s)", job.id, job.youtube_video_id)

            try:
                result = run_pipeline(job)
                mark_job_done(
                    job.id,
                    result.markdown_url,
                    result.duration_seconds,
                    video_id=job.youtube_video_id,
                )
                logger.info("job %s done", job.id)
            except DependencyPending:
                logger.info("job %s waiting for EN dependency, requeued", job.id)
            except MissingApiKey:
                logger.warning("job %s: OpenAI key missing, back to queue", job.id)
                requeue_job(job.id)
            except Exception as e:
                message = str(e) or "Unknown pipeline error"
                logger.error("job %s failed: %s", job.id, message)
                mark_job_failed(job.id, message)

        except Exception as e:
            # The same error on every poll is logged once.
            if str(e) != loop_error:
                logger.error("loop error: %s", e)
                loop_error = str(e)
            time.sleep(config.POLL_INTERVAL_S)

    logger.info("shut down gracefully")


if __name__ == "__main__":
    main()
