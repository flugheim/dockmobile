# DockMobile

<p align="center">
  <img src="assets/icon.png" alt="DockMobile icon" width="128" height="128" />
</p>

An independent Android client for [Dockhand](https://dockhand.pro) – built to be
fast and simple for daily use, with one focus: **keeping your containers updated**.

DockMobile is a personal project, shaped around my own needs for managing Dockhand
on Android. Feedback and suggestions are always welcome – if you have an idea or
spot something that could be better, please open an issue. The app has **no ads
and no telemetry**; your usage is never tracked.

> **Note:** This is a third-party project, not made by Finsys/Dockhand. The app
> talks to Dockhand's public REST API (documented at
> [dockhand.pro/manual](https://dockhand.pro/manual), section *API reference*) using
> a personal API token. It only uses the open, documented API – no Dockhand
> source code is used.

## Features

- **Environments Dashboard (Home)**:
  - Global metrics summary showing total running containers, stopped containers, and pending updates across all environments.
  - Dedicated environment cards displaying health status (online/offline), active environment badge, container counts, stopped count, and pending updates.
  - One-tap selection to switch active host and view its containers.
- **Navigation**: Bottom tabs for Environments, Containers, Stacks, Resources and Settings, with the current environment shown as a switcher in the header.
- **Container list**: Live status (running / stopped / paused), image name, and status text.
- **Live resource usage**: CPU and memory on container cards, stack totals on stack cards and a usage card on container details (CPU, memory usage/limit, network and disk I/O), polled every 5 s while the screen is focused.
- **Resources**: Images, volumes and networks per environment with sizes and counts; delete single items (name-confirm) and prune unused images, volumes or networks.
- **Search**: Filter containers (name or image), stacks and resources as you type.
- **Activity log**: Per-environment log of Docker events (start, stop, exit, restart, update, OOM, health …) with colour-coded actions, search by container and paging. Open it from the dashboard header or a container's page.
- **Compose stacks**: Browse compose stacks per environment with container states and pending updates. Deploy (optionally pulling images, building and force-recreating), restart and delete stacks, and create new Compose stacks from the app – including environment variables, with secrets masked.
- **Start / Stop / Restart**: Immediate container lifecycle controls with safety confirmation on stop.
- **Delete with confirmation**: Containers and stacks are deleted only after typing their name to confirm.
- **One-tap updates**: Tap "Update" on any container to pull the newest image and recreate it.
- **"Update all"**: One-button bulk update for every container with a pending image update.
- **Check for updates**: Query Dockhand on-demand to check Docker registries for new images.
- **Release notes**: Containers with a pending update link directly to the upstream GitHub releases (GHCR and LinuxServer images).
- **Server info**: Host IP, platform, CPU, memory, uptime, Docker version and system stats for each environment.
- **Log viewer**: Auto-refreshing container logs with pause and reload controls.
- **Themes**: Nine built-in color palettes – Tokyo Night, Dracula, Nord, Catppuccin Mocha, Gruvbox Dark, One Dark, Rosé Pine, Kanagawa and DockMobile.
- **Encrypted credentials**: API tokens are securely stored on your device (Android Keystore via `expo-secure-store`).
- **Localization**: English, Norwegian (Bokmål), Spanish and French, with automatic system language detection or manual override in settings.

## Requirements

### Runtime (app)
- **Android 7.0+ (API 24)** or newer.
- A running [Dockhand](https://dockhand.pro) server reachable from the phone (same LAN or VPN).
- A Dockhand API token (`dh_...`).

### Development / building
- **Node.js 20+** (CI uses Node 20; `npm ci`).
- **JDK 17 or newer** (CI uses 17; JDK 21 works too).
- **Android SDK** with platform tools and build tools 31+ (`ANDROID_HOME` set).
- **Expo SDK 57** (see `package.json`).

## Getting started

### 1. Create an API token in Dockhand

1. Open Dockhand in your browser → click your avatar (**Profile**).
2. Scroll to **API tokens** → **Generate token**.
3. Provide a name and optional expiry date → copy the token (starts with `dh_`).

### 2. Connect in the app

1. Launch DockMobile.
2. Enter your Dockhand server address, e.g. `http://192.168.1.10:3000`.
3. Paste the token (`dh_...`).
4. Tap **Connect** – the app verifies authentication and fetches all your environments.

## Screenshots

_Click any image to view it full size._

| | | |
|---|---|---|
| <b>Connect</b><br><img src="screenshots/01-connect.png" width="230"> | <b>Dashboard</b><br><img src="screenshots/02-dashboard.png" width="230"> | <b>Containers</b><br><img src="screenshots/03-containers-production.png" width="230"> |
| <b>Container details</b><br><img src="screenshots/04-container-detail.png" width="230"> | <b>Logs</b><br><img src="screenshots/05-logs.png" width="230"> | <b>Stacks</b><br><img src="screenshots/06-stacks.png" width="230"> |
| <b>Resources (images)</b><br><img src="screenshots/07-resources-images.png" width="230"> | <b>Activity log</b><br><img src="screenshots/09-activity.png" width="230"> | <b>Settings</b><br><img src="screenshots/08-settings.png" width="230"> |
| <b>Server info</b><br><img src="screenshots/10-server-info.png" width="230"> | <b>Containers (Home Lab env)</b><br><img src="screenshots/03b-containers-homelab.png" width="230"> | <b>Resources (volumes)</b><br><img src="screenshots/07b-resources-volumes.png" width="230"> |
| <b>Container details (scrolled)</b><br><img src="screenshots/04b-container-detail-scrolled.png" width="230"> | <b>Settings (themes)</b><br><img src="screenshots/08b-settings-themes.png" width="230"> | <b>Activity log (API)</b><br><img src="screenshots/09b-activity-api.png" width="230"> |

## Download & Releases

- **GitHub Releases**: Download prebuilt `.apk` files directly from the [Releases](https://github.com/flugheim/dockmobile/releases) tab.
- **Obtainium**: Install and auto-update via [Obtainium](https://github.com/ImranR98/Obtainium) – tap
  [this link](https://apps.obtainium.imranr.dev/redirect.html?r=obtainium://add/https://github.com/flugheim/dockmobile)
  to add DockMobile to Obtainium, or add `https://github.com/flugheim/dockmobile` manually.
- **Automated CI/CD**: Every push to `master` and every version tag runs a full test suite and builds a release APK automatically via GitHub Actions.
- **Testing unreleased work**: open **Actions → Build Android APK → Run workflow**, pick a branch and download the `dockmobile-apk` artifact. Branch runs never create a release.

## Building the APK

### Automated GitHub Actions (Recommended)
Pushing a release tag builds the APK and publishes a GitHub Release whose body comes from `release-notes/v<version>.md`:
```bash
git tag -a v1.6.0 -m "DockMobile 1.6.0"
git push origin v1.6.0
```

### Versioning
- `app.json` is the single source of truth: Gradle reads `expo.version` and `expo.android.versionCode` at build time. Do not set them in `android/app/build.gradle` (they are intentionally absent).
- `versionCode` follows `major * 10000 + minor * 100 + patch` (`1.6.0` → `10600`), so it always increases.
- CI reads the built APK's badging and fails if `versionName`/`versionCode` differ from `app.json`.

### Building Locally with Gradle
Prerequisites: JDK 17+ and Android SDK configured (`ANDROID_HOME`).

```bash
npm ci
cd android
./gradlew assembleRelease
```
The output APK is generated at:
`android/app/build/outputs/apk/release/app-release.apk`

### Building with Expo Application Services (EAS)
```bash
npx eas-cli login
npx eas-cli build --profile preview --platform android
```

## Project Structure

```
src/
  app/                    # Expo Router screens
    _layout.tsx           # Root stack (detail screens, themed header)
    connect.tsx           # Server & token connection screen
    container/[id].tsx    # Container details and actions
    logs/[id].tsx         # Container log viewer
    activity.tsx          # Activity log (Docker events) for the current environment
    create-stack.tsx      # Create a new Compose stack
    (tabs)/               # Bottom tabs
      _layout.tsx         # Tab bar, icons and header options
      index.tsx           # Environments Dashboard (home screen)
      containers.tsx      # Container list for selected environment
      stacks.tsx          # Compose stacks for selected environment
      resources.tsx       # Images, volumes and networks with prune/delete
      settings.tsx        # Connection settings, language and theme switcher
  api/
    client.ts             # REST client with resilient API normalization
  changelog.ts            # In-app changelog text
  components/             # UI components (EnvironmentCard, ContainerCard, Button, Icon, …)
  i18n/
    translations.ts       # Typed en/nb/es/fr translations
  state/
    SettingsContext.tsx   # SecureStore credentials, language and theme state
  theme/
    palettes.ts           # The nine color palettes
    styles.ts             # useTheme() and cached per-palette stylesheets
  utils/
    releaseNotes.ts       # Maps container images to upstream release pages
  __tests__/              # API client, i18n parity and palette tests
```

## The API Endpoints Used

| Action | Endpoint |
|---|---|
| Environments | `GET /api/environments` |
| Container list | `GET /api/containers?env=<id>` |
| Container details | `GET /api/containers/<id>/inspect` |
| Host / system info | `GET /api/host`, `GET /api/system` |
| Pending updates | `GET /api/containers/pending-updates?env=<id>` |
| Check now | `POST /api/containers/check-updates?env=<id>` |
| Update containers | `POST /api/containers/batch-update?env=<id>` (`{containerIds: [...]}`) |
| Start / stop / restart | `POST /api/containers/<id>/{start,stop,restart}` |
| Logs | `GET /api/containers/<id>/logs?tail=400` |
| Compose stacks | `GET /api/stacks?env=<id>`, `GET /api/stacks/<name>/env[/raw]` |
| Create / deploy / restart / delete stack | `POST /api/stacks`, `POST /api/stacks/<name>/{deploy,restart}`, `DELETE /api/stacks/<name>` |

All requests include `Authorization: Bearer dh_...`.

## Development & Verification

```bash
npx tsc --noEmit    # TypeScript typechecking
npx expo lint       # ESLint verification
npm test            # Client normalization, i18n parity and palette tests
```

## Development & AI assistance

DockMobile is developed with substantial assistance from large language models (LLMs)
for code generation, refactoring and debugging. All changes are reviewed, type-checked
and tested by the maintainer before release. I believe in transparency: the full
source code, commit history and build process are open for inspection, and the
project is MIT-licensed. If you spot anything questionable or have concerns about
any part of the code, please open an issue.

## Security

- All communication is direct between your phone and your Dockhand server – no third parties or telemetry.
- API tokens are stored in the Android Keystore using `expo-secure-store`.
- Recommendation: Host Dockhand on a private LAN or connect via a VPN (e.g. Tailscale or WireGuard).
