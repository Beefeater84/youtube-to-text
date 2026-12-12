# YouTube to Text (MD)

> **Run it on your own computer.** Give this repository to Claude (Claude Code
> or the Claude desktop app) and ask: *"Install this app on my computer."*
> Claude follows [INSTALL.md](INSTALL.md): it installs Docker if needed,
> starts the app, and opens **http://localhost:3000**. The only thing you
> provide is your OpenAI API key, which you paste on the app's **Settings** page.
>
> Already have Docker? Run `docker compose up -d --build` in this folder and
> open http://localhost:3000/settings.

### Project Goal
Transform videos into Markdown files optimal for LLMs and Notebooks.

### Core Features
Gather information on specific topics from trusted sources:
- **Videos** (via this service)
- **Research Reports** (planned)
- **Websites** (integrating website-to-markdown conversion)

### Content Distillation
At each stage, content is refined by:
- **Removing Ads**: Stripping out sponsored segments.
- **Removing "Noisy" Content**: Eliminating filler and off-topic discussion.

### Data Management
- Group content by topics/themes.
- Centralize all data into a single repository.

### Desired Outcomes
1. **Clean Transcripts**: High-quality, ad-free text.
2. **Key Highlights**: Summaries or highlighted core insights.
3. **Knowledge Base Ready**: Seamless export to unified storage for vector search functionality.