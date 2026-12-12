from __future__ import annotations

import os

from src import config


def upload_to_storage(video_id: str, language: str, markdown_content: str) -> str:
    """
    Write a Markdown transcript to the shared transcripts volume and return
    the URL the web app serves it under.
    Path convention: {shard}/{videoId}/{lang}.md where shard = first 2 chars of videoId.
    """
    shard = video_id[:2]
    rel = f"{shard}/{video_id}/{language}.md"
    path = os.path.join(config.TRANSCRIPTS_DIR, shard, video_id, f"{language}.md")
    os.makedirs(os.path.dirname(path), exist_ok=True)

    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(markdown_content)
    os.replace(tmp, path)

    return f"{config.TRANSCRIPTS_URL_PREFIX}/{rel}"
