from __future__ import annotations

import json
import logging

from openai import OpenAI

from src import config
from src.db import get_openai_key
from src.models import ProcessedSection, RawSegment

logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = """\
You are a professional transcript editor. Your job is to turn raw auto-generated \
subtitles into clean, readable written text in {language_name}.

CRITICAL RULES:
1. PRESERVE the speaker's original message, arguments, and phrasing as closely as \
possible. Do NOT summarize, shorten, or paraphrase. Keep every meaningful sentence.
2. REMOVE filler words and verbal tics (um, uh, like, you know, well, so, I mean, \
right, basically, actually, kind of, sort of — and their equivalents in {language_name}).
3. REMOVE stutters, false starts, and repeated words/phrases.
4. REMOVE ad reads, sponsor segments, self-promotion (like/subscribe reminders, \
channel plugs, merch mentions, Patreon plugs). If the speaker transitions back to \
the topic after an ad, keep only the topical content.
5. FIX grammar and punctuation so the text reads naturally as written prose. \
Break into proper paragraphs.
6. KEEP the language as {language_name} — do NOT translate.
7. DIVIDE the transcript into logical sections based on topic shifts. Each section \
needs a short descriptive title (max 80 chars) and the timestamp (in seconds) of \
its first segment.

OUTPUT FORMAT — respond with a single JSON object:
{{
  "sections": [
    {{
      "title": "Section title describing the topic",
      "timestamp": 0,
      "content": "Full cleaned text of this section as one or more paragraphs..."
    }}
  ]
}}

{length_hint}
"""

_WHOLE_VIDEO_HINT = """\
Aim for 3–10 sections depending on the length. Short videos (under 5 min) may have \
2–3 sections. Long videos (over 30 min) may have up to 15."""

_PART_HINT = """\
This is part {part} of {total} of a longer video; the other parts are edited \
separately. Edit ALL of this part, to its last segment. Make 1–2 sections. \
{previous}"""

_PREVIOUS_HINT = """\
The previous part ended in a section titled "{title}". Do not reuse that \
title: if this part continues the topic, name what this part adds to it."""

# Models drop whole stretches of text when given a long transcript at once
# (gpt-4o-mini returned under half of a 29-minute talk, and still summarized
# about one 5-minute part in two), so send ~3 minutes at a time.
_CHUNK_SECONDS = 180
# Cleaned text keeps nearly every sentence; well under half the raw length
# means the model summarized or skipped part of the chunk.
_MIN_OUTPUT_RATIO = 0.5
_MIN_CHECKED_CHARS = 500
_MAX_ATTEMPTS = 3


def process_with_llm(
    segments: list[RawSegment],
    source_language: str = "en",
) -> list[ProcessedSection]:
    """
    Clean up and structure raw transcript segments into logical sections via OpenAI.
    Output is always in the source language (no translation happens here).
    Called after fetch_transcript to clean up raw caption text.
    """
    if not segments:
        raise RuntimeError("No segments to process")

    chunks = _chunk_by_time(segments, _CHUNK_SECONDS)
    if len(chunks) == 1:
        return _call_llm_checked(chunks[0], source_language, _WHOLE_VIDEO_HINT)

    all_sections: list[ProcessedSection] = []
    for n, chunk in enumerate(chunks, start=1):
        logger.info(
            "processing part %d/%d (%ds–%ds, %d segments)",
            n, len(chunks), round(chunk[0].offset), round(chunk[-1].offset), len(chunk),
        )
        previous = (
            _PREVIOUS_HINT.format(title=all_sections[-1].title) if all_sections else ""
        )
        hint = _PART_HINT.format(part=n, total=len(chunks), previous=previous)
        all_sections.extend(_call_llm_checked(chunk, source_language, hint))

    logger.info("LLM produced %d sections total from %d segments", len(all_sections), len(segments))
    return all_sections


def _chunk_by_time(segments: list[RawSegment], seconds: int) -> list[list[RawSegment]]:
    """Split segments into consecutive runs of about `seconds` each."""
    chunks: list[list[RawSegment]] = [[]]
    start = segments[0].offset
    for seg in segments:
        if chunks[-1] and seg.offset - start >= seconds:
            chunks.append([])
            start = seg.offset
        chunks[-1].append(seg)
    # Fold a short tail (under a third of a chunk) into the previous chunk.
    if len(chunks) > 1 and chunks[-1][-1].offset - chunks[-1][0].offset < seconds / 3:
        chunks[-2].extend(chunks.pop())
    return chunks


def _call_llm_checked(
    segments: list[RawSegment],
    source_language: str,
    length_hint: str,
) -> list[ProcessedSection]:
    """Call the LLM, retrying when it returns much less text than it was given."""
    raw_chars = sum(len(s.text) for s in segments)
    best: list[ProcessedSection] = []
    best_chars = -1
    for attempt in range(1, _MAX_ATTEMPTS + 1):
        sections = _call_llm(segments, source_language, length_hint)
        out_chars = sum(len(s.content) for s in sections)
        if out_chars > best_chars:
            best, best_chars = sections, out_chars
        # Tiny chunks (music, a closing line) shrink a lot legitimately.
        if raw_chars < _MIN_CHECKED_CHARS or out_chars >= raw_chars * _MIN_OUTPUT_RATIO:
            return sections
        logger.warning(
            "LLM returned %d chars for %d chars of captions (attempt %d/%d)",
            out_chars, raw_chars, attempt, _MAX_ATTEMPTS,
        )
    raise RuntimeError(
        f"LLM kept dropping text: best {best_chars} chars for {raw_chars} chars "
        f"of captions ({round(segments[0].offset)}s–{round(segments[-1].offset)}s)"
    )


def _call_llm(
    segments: list[RawSegment],
    source_language: str,
    length_hint: str = _WHOLE_VIDEO_HINT,
) -> list[ProcessedSection]:
    """Send a batch of segments to OpenAI and parse the structured response."""
    client = OpenAI(api_key=get_openai_key())
    language_name = _lang_code_to_name(source_language)
    system_prompt = _SYSTEM_PROMPT.format(language_name=language_name, length_hint=length_hint)
    segment_text = "\n".join(f"[{round(s.offset)}s] {s.text}" for s in segments)

    response = client.chat.completions.create(
        model=config.OPENAI_MODEL,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": segment_text},
        ],
        temperature=0.3,
        max_tokens=16000,
    )

    content = response.choices[0].message.content
    if not content:
        raise RuntimeError("Empty response from OpenAI")

    parsed = json.loads(content)
    sections = parsed.get("sections", [])
    if not isinstance(sections, list) or len(sections) == 0:
        raise RuntimeError("LLM returned no sections")

    return [
        ProcessedSection(
            title=s["title"],
            timestamp=int(s["timestamp"]),
            content=s["content"],
        )
        for s in sections
    ]


_LANG_NAMES: dict[str, str] = {
    "en": "English",
    "ru": "Russian",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "pt": "Portuguese",
    "ja": "Japanese",
    "ko": "Korean",
    "zh": "Chinese",
    "ar": "Arabic",
    "hi": "Hindi",
    "it": "Italian",
    "nl": "Dutch",
    "pl": "Polish",
    "tr": "Turkish",
    "uk": "Ukrainian",
    "vi": "Vietnamese",
    "th": "Thai",
    "id": "Indonesian",
    "sv": "Swedish",
}


def _lang_code_to_name(code: str) -> str:
    """Map ISO 639-1 code to English language name for LLM prompts."""
    return _LANG_NAMES.get(code, code)
