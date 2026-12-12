# Installing YouTube to Text on a personal computer

**This file is written for an AI assistant (Claude) installing the app for a
person who does not write code.** Follow it step by step, run the commands
yourself, and explain each step to the person in plain words, in their
language. Do not assume anything is installed: not Docker, not Git.

## What gets installed

- **Docker Desktop** (Windows/macOS) or **Docker Engine** (Linux): runs the app.
- The app itself, in three containers: a website, a background worker, and a
  database. All data stays on this computer in Docker volumes.
- When it's done, the app opens at **http://localhost:3000**.

The only external service is **OpenAI**, which cleans up and translates
transcripts. The person pastes their own OpenAI API key on the app's
**Settings** page. **Never ask the person to paste the key into the chat.**
Send them to the Settings page instead.

## Ground rules for the assistant

- Tell the person before each step that needs their action: an administrator
  prompt (UAC/password), a reboot, or a license screen. The person must
  accept Docker's license themselves. Do not click "Accept" for them.
- Installing Docker Desktop and WSL needs administrator rights. If the person
  does not have them, stop and explain.
- After each step, check that it worked before moving on.
- First `docker compose up --build` downloads about 1–2 GB and takes
  5–15 minutes. Run it in the background or with a long timeout, and say that
  this is normal.

---

## Step 1. Is Docker already working?

```sh
docker version
docker compose version
```

If both print a "Server" section or version without errors, skip to **Step 3**.
If `docker` exists but says it cannot connect to the daemon, Docker is
installed but not running: start it (see "Start Docker" in Step 2) and check again.

## Step 2. Install Docker

### Windows 10/11

1. **WSL 2** (Docker needs it). Check:
   ```powershell
   wsl --status
   ```
   If it errors or says WSL is not installed, run (this opens an administrator
   prompt that the person must approve):
   ```powershell
   Start-Process wsl -ArgumentList '--install','--no-distribution' -Verb RunAs -Wait
   ```
   Then **the computer must be restarted**. Tell the person, wait until they
   return, and continue from this step.

2. **Docker Desktop** with winget (built into Windows 10/11):
   ```powershell
   winget install -e --id Docker.DockerDesktop --accept-source-agreements --accept-package-agreements
   ```
   If `winget` is missing, download the installer from
   https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe
   and run it with `Start-Process <file> -ArgumentList 'install','--quiet','--accept-license' -Verb RunAs -Wait`
   only after the person has read and agreed to the Docker Subscription Service
   Agreement (https://www.docker.com/legal/docker-subscription-service-agreement/).
   Docker Desktop is free for personal use and small businesses.

3. **Start Docker.** Docker Desktop can be installed for all users or per user:
   ```powershell
   $paths = @("$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
              "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe")
   $exe = $paths | Where-Object { Test-Path $_ } | Select-Object -First 1
   Start-Process $exe
   ```
   On first launch Docker shows a license screen and may ask to sign in. The
   person accepts the license. Signing in is **not** required ("Skip" / "Continue
   without signing in").

   A new terminal may be needed before `docker` is on PATH. Then wait until the
   engine is up (up to ~2 minutes):
   ```powershell
   for ($i=0; $i -lt 60; $i++) { docker info *> $null; if ($LASTEXITCODE -eq 0) { "ready"; break }; Start-Sleep 3 }
   ```

   If Docker says **virtualization is disabled**, it has to be turned on in the
   BIOS/UEFI ("Intel VT-x", "AMD-V" or "SVM"). Explain this to the person; the
   exact menu depends on the computer's manufacturer.

### macOS

1. Pick the right build: `uname -m` shows `arm64` (Apple Silicon) or `x86_64` (Intel).
2. If Homebrew is installed (`brew --version` works):
   ```sh
   brew install --cask docker
   ```
   Otherwise download and install the app directly:
   ```sh
   ARCH=$( [ "$(uname -m)" = "arm64" ] && echo arm64 || echo amd64 )
   curl -fL -o /tmp/Docker.dmg "https://desktop.docker.com/mac/main/$ARCH/Docker.dmg"
   hdiutil attach /tmp/Docker.dmg -nobrowse -quiet
   cp -R "/Volumes/Docker/Docker.app" /Applications/
   hdiutil detach "/Volumes/Docker" -quiet
   ```
3. Start it: `open -a Docker`. The person accepts the license and gives the
   permissions macOS asks for (password prompt). Sign-in is not required.
4. Wait until `docker info` succeeds (up to ~2 minutes).

### Linux (Ubuntu, Debian, Fedora, …)

```sh
curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
sudo sh /tmp/get-docker.sh
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
```
Group membership applies after the person logs out and back in. Until then,
prefix docker commands with `sudo`.

## Step 3. Get the app's files

If this repository is already on the computer, `cd` into it and skip this step.

With Git (`git --version` works):
```sh
git clone https://github.com/Beefeater84/youtube-to-text.git
cd youtube-to-text
```

Without Git, download the ZIP instead:
- Windows (PowerShell):
  ```powershell
  $dest = "$HOME\youtube-to-text"
  Invoke-WebRequest https://github.com/Beefeater84/youtube-to-text/archive/refs/heads/main.zip -OutFile "$env:TEMP\ytt.zip"
  Expand-Archive "$env:TEMP\ytt.zip" -DestinationPath "$env:TEMP\ytt" -Force
  Move-Item "$env:TEMP\ytt\youtube-to-text-main" $dest
  Set-Location $dest
  ```
- macOS/Linux:
  ```sh
  curl -fL -o /tmp/ytt.zip https://github.com/Beefeater84/youtube-to-text/archive/refs/heads/main.zip
  unzip -q /tmp/ytt.zip -d "$HOME" && mv "$HOME/youtube-to-text-main" "$HOME/youtube-to-text"
  cd "$HOME/youtube-to-text"
  ```

Tell the person where the folder is. They will need it to update or remove the app.

## Step 4. Start the app

From the repository folder:
```sh
docker compose up -d --build
```
Then wait until the website is healthy:
```sh
docker compose ps
```
All three services (`db`, `web`, `worker`) should be `Up`, and `web` should show
`(healthy)`. If port 3000 is already taken, create a `.env` file containing
`APP_PORT=3010` (any free port), run `docker compose up -d` again, and use that
port in the URLs below.

## Step 5. Hand over to the person

1. Open **http://localhost:3000/settings** in their browser
   (Windows: `Start-Process http://localhost:3000/settings`,
   macOS: `open http://localhost:3000/settings`,
   Linux: `xdg-open http://localhost:3000/settings`).
2. They create an API key at https://platform.openai.com/api-keys (the OpenAI
   account needs a payment method or credit) and paste it into **Settings → Save key**.
   The app checks the key with OpenAI before saving it.
3. They open **Dashboard**, paste a YouTube link and press **Transcribe**. The
   job goes Pending → Processing → Done in about 1–3 minutes for a typical
   video. Then the transcript opens as a page and can be downloaded as Markdown.

## Everyday use (explain this to the person)

- The app starts by itself whenever Docker Desktop is running. Docker Desktop
  starts at login by default (Settings → General → "Start Docker Desktop when
  you sign in").
- Address: **http://localhost:3000**. It works only on this computer. The app
  has no login, so it is not exposed to the network.
- Stop: `docker compose stop`. Start: `docker compose start` (inside the folder).

## Optional: keep transcripts in Supabase (read them from other computers)

By default the database and the transcript files live on this computer. To
read transcripts from other computers, the person can connect a free Supabase
project on **Settings → Where transcripts are stored**. They fill in three
fields: the link to the project page (copied from the browser bar), the secret
key (`sb_secret_…`, the page links straight to it) and the database password.
The app finds the right database server by itself. Never ask for these in
chat: the person types them on the Settings page.

- After saving, every new transcript is written to the Supabase database and
  to a public Storage bucket named `transcripts`, so each `.md` file has a
  public link.
- On another computer, install the app the same way and paste the same
  Supabase details: it shows the same transcripts.
- Switching does not copy transcripts. Local ones come back after switching
  back to "this computer".
- "The database password is wrong": the person can set a new one from the
  link under the password field, then press Connect again.

## Maintenance commands (for the assistant)

| Task | Command (run inside the repository folder) |
|---|---|
| See what's going on | `docker compose ps` and `docker compose logs --tail 100 worker` |
| Restart | `docker compose restart` |
| Update to the latest version | `git pull` (or download the ZIP again), then `docker compose up -d --build` |
| Stop, keep data | `docker compose down` |
| **Remove everything including transcripts** | `docker compose down -v` (ask the person first: this deletes all data) |

## Troubleshooting

- **Job failed with "Sign in to confirm you're not a bot"**: YouTube is
  blocking requests from this network. Export YouTube cookies from the person's
  browser in Netscape `cookies.txt` format (for example with the "Get
  cookies.txt LOCALLY" browser extension, while logged in to YouTube), save the
  file as `data/cookies.txt` in the repository folder, put
  `YOUTUBE_COOKIES_FILE=/app/data/cookies.txt` in `.env`, and run
  `docker compose up -d`.
- **Job failed with another YouTube error**: yt-dlp may be outdated. The worker
  updates it on every start, so run `docker compose restart worker` and submit
  the video again (submitting a failed video again retries it).
- **Job failed with an OpenAI error (401/429)**: the key is wrong or the OpenAI
  account has no credit. Fix it on the Settings page, then submit the video again.
- **Jobs stay "Pending"**: no OpenAI key yet. Check the Settings page.
  `docker compose logs worker` says so too.
- **"No subtitles available"**: the video has no captions at all, not even
  auto-generated ones. This app works from captions, so such videos can't be
  transcribed.
- **Build fails while downloading**: check the internet connection and run
  `docker compose up -d --build` again. It continues where it stopped.
