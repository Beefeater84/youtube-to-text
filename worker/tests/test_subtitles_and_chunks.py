"""Subtitle track choice on auto-dubbed videos, and chunked LLM clean-up."""

from unittest.mock import patch

import pytest

from src.models import ProcessedSection, RawSegment
from src.pipeline import process_with_llm as pwl
from src.pipeline.fetch_transcript import _choose_subtitle_language


def _audio(lang: str, original: bool) -> dict:
    return {
        "language": lang,
        "acodec": "opus",
        "vcodec": "none",
        "language_preference": 10 if original else -1,
        "format_note": f"{lang} original (default), low" if original else f"{lang}, low",
    }


def test_dubbed_video_uses_original_audio_captions() -> None:
    # yt-dlp reported "ar" for an English talk with many auto-dubs.
    info = {
        "language": "ar",
        "subtitles": {},
        "automatic_captions": {"ar-orig": [], "ar": [], "en-orig": [], "en": [], "ru-orig": []},
        "formats": [_audio("ar", False), _audio("en-US", True), _audio("ru", False)],
    }
    assert _choose_subtitle_language(info, "en") == ("en-orig", "en")


def test_non_english_original_uses_its_orig_track() -> None:
    info = {
        "language": "es",
        "subtitles": {},
        "automatic_captions": {"es-orig": [], "es": [], "en": []},
        "formats": [_audio("es-US", True)],
    }
    assert _choose_subtitle_language(info, "en") == ("es-orig", "es")


def test_manual_target_subs_still_win() -> None:
    info = {
        "language": "es",
        "subtitles": {"en": []},
        "automatic_captions": {"es-orig": []},
        "formats": [_audio("es", True)],
    }
    assert _choose_subtitle_language(info, "en") == ("en", "en")


def test_no_formats_falls_back_to_reported_language() -> None:
    info = {"language": "de", "subtitles": {}, "automatic_captions": {"de": [], "en": []}}
    assert _choose_subtitle_language(info, "en") == ("de", "de")


def _segments(minutes: int) -> list[RawSegment]:
    return [
        RawSegment(text=f"sentence number {i} " * 3, offset=float(i * 5), duration=5.0)
        for i in range(minutes * 12)
    ]


def test_long_transcript_is_sent_in_three_minute_parts() -> None:
    seen: list[tuple[float, float]] = []

    def fake(segs, lang, hint):
        seen.append((segs[0].offset, segs[-1].offset))
        return [ProcessedSection(title=f"T{segs[0].offset}", timestamp=int(segs[0].offset),
                                 content=" ".join(s.text for s in segs))]

    with patch.object(pwl, "_call_llm", side_effect=fake):
        sections = pwl.process_with_llm(_segments(29), "en")

    # 29 min = 9 full parts + a 2-minute tail, kept as its own part.
    assert len(seen) == 10
    assert seen[0][0] == 0 and seen[-1][1] == 29 * 60 - 5
    # Consecutive parts cover the whole video without gaps.
    for (_, end), (start, _) in zip(seen, seen[1:]):
        assert start == end + 5
    assert len(sections) == 10


def test_short_tail_joins_previous_part() -> None:
    parts = pwl._chunk_by_time(_segments(7), 180)  # 3 + 3 + 1 minutes
    assert [len(p) for p in parts] == [36, 48]


def test_short_output_is_retried() -> None:
    segs = _segments(4)
    full = " ".join(s.text for s in segs)
    replies = [
        [ProcessedSection(title="A", timestamp=0, content=full[:100])],
        [ProcessedSection(title="A", timestamp=0, content=full)],
    ]
    with patch.object(pwl, "_call_llm", side_effect=replies) as call:
        sections = pwl.process_with_llm(segs, "en")
    assert call.call_count == 2
    assert sections[0].content == full


def test_persistently_short_output_fails_the_job() -> None:
    segs = _segments(4)
    short = [ProcessedSection(title="A", timestamp=0, content="too short")]
    with patch.object(pwl, "_call_llm", return_value=short):
        with pytest.raises(RuntimeError, match="dropping text"):
            pwl.process_with_llm(segs, "en")


def test_shortened_translation_section_is_retranslated() -> None:
    from src.pipeline import translate_with_llm as twl

    src = [ProcessedSection(title=f"S{i}", timestamp=i * 100, content="x" * 1000) for i in range(5)]
    first = [ProcessedSection(title=f"T{i}", timestamp=i * 100, content="y" * (300 if i == 1 else 800))
             for i in range(5)]
    redo = [ProcessedSection(title="T1", timestamp=100, content="y" * 790)]

    with patch.object(twl, "_call_llm", side_effect=[first, redo]) as call:
        out = twl.translate_sections(src, "en", "ar")

    assert call.call_count == 2
    assert call.call_args_list[1].args[0] == [src[1]]
    assert len(out[1].content) == 790 and out[1].timestamp == 100
    assert [len(s.content) for s in out] == [800, 790, 800, 800, 800]


def test_uniformly_short_language_is_not_retranslated() -> None:
    from src.pipeline import translate_with_llm as twl

    src = [ProcessedSection(title=f"S{i}", timestamp=i, content="x" * 1000) for i in range(5)]
    zh = [ProcessedSection(title=f"T{i}", timestamp=i, content="y" * 300) for i in range(5)]

    with patch.object(twl, "_call_llm", return_value=zh) as call:
        twl.translate_sections(src, "en", "zh")

    assert call.call_count == 1
