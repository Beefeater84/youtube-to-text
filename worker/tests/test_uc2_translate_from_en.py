"""UC2: Non-EN job + EN transcript already done in DB -> translate from EN."""

from contextlib import ExitStack
from unittest.mock import patch

import pytest

from src.models import PipelineResult, TranscriptJob
from src.pipeline.run import run_pipeline


def _en_record(**overrides: object) -> dict:
    record = {
        "id": "en-job-001",
        "markdown_url": "/files/ab/abc123XYZ/en.md",
        "duration_seconds": 300,
        "title": "Test Video Title",
        "thumbnail_url": "https://i.ytimg.com/vi/abc123XYZ/hqdefault.jpg",
        "channel_id": "channel-001",
    }
    record.update(overrides)
    return record


def _patch_translation(stack: ExitStack, en_record: dict, sample_markdown: str) -> dict:
    """Patch DB, storage and OpenAI calls; return the mocks by name."""
    mocks = {
        "find": stack.enter_context(
            patch("src.pipeline.run.find_done_transcript", return_value=en_record)),
        "download": stack.enter_context(
            patch("src.pipeline.run.download_markdown_from_storage", return_value=sample_markdown)),
        "translate_sections": stack.enter_context(
            patch("src.pipeline.run.translate_sections", side_effect=lambda s, src, tgt: s)),
        "translate_title": stack.enter_context(
            patch("src.pipeline.run.translate_title", return_value="Заголовок видео")),
        "channel": stack.enter_context(
            patch("src.pipeline.run.get_channel_title", return_value="Test Channel")),
        "enrich": stack.enter_context(patch("src.pipeline.run.enrich_transcript")),
        "upload": stack.enter_context(
            patch("src.pipeline.run.upload_to_storage", return_value="/files/ab/abc123XYZ/ru.md")),
        "generate": stack.enter_context(
            patch("src.pipeline.run.generate_markdown", return_value="# md")),
    }
    return mocks


def test_translates_from_existing_en(make_job, sample_markdown) -> None:
    job: TranscriptJob = make_job(language="ru")

    with ExitStack() as stack:
        m = _patch_translation(stack, _en_record(), sample_markdown)
        result = run_pipeline(job)

    assert isinstance(result, PipelineResult)
    assert result.markdown_url == "/files/ab/abc123XYZ/ru.md"
    assert result.duration_seconds == 300

    m["upload"].assert_called_once()
    assert m["upload"].call_args[0][:2] == ("abc123XYZ", "ru")


def test_translated_version_gets_own_title_slug_and_channel(make_job, sample_markdown) -> None:
    job: TranscriptJob = make_job(language="ru")

    with ExitStack() as stack:
        m = _patch_translation(stack, _en_record(), sample_markdown)
        run_pipeline(job)

    m["translate_title"].assert_called_once_with("Test Video Title", "en", "ru")

    enrich_kwargs = m["enrich"].call_args.kwargs
    assert enrich_kwargs["title"] == "Заголовок видео"
    assert enrich_kwargs["slug"] == "test-video-title-ru"

    md_kwargs = m["generate"].call_args.kwargs
    assert md_kwargs["title"] == "Заголовок видео"
    assert md_kwargs["channel_name"] == "Test Channel"
    assert md_kwargs["language"] == "ru"


def test_translate_pipeline_calls_translate_sections(make_job, sample_markdown) -> None:
    job: TranscriptJob = make_job(language="es")

    with ExitStack() as stack:
        m = _patch_translation(stack, _en_record(channel_id=""), sample_markdown)
        run_pipeline(job)

    m["translate_sections"].assert_called_once()
    args = m["translate_sections"].call_args[0]
    assert args[1:] == ("en", "es")
    m["channel"].assert_not_called()
    assert m["generate"].call_args.kwargs["channel_name"] == ""


def test_translate_pipeline_fails_on_empty_markdown(make_job) -> None:
    job: TranscriptJob = make_job(language="ru")

    with (
        patch("src.pipeline.run.find_done_transcript", return_value=_en_record()),
        patch("src.pipeline.run.download_markdown_from_storage", return_value=""),
    ):
        with pytest.raises(RuntimeError, match="Failed to parse EN markdown"):
            run_pipeline(job)
