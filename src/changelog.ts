export const CHANGELOG = `1.6.6
- Custom CA support: the app now trusts user-installed CA certificates (Settings → Trusted credentials → User), so HTTPS to a Dockhand server with your own or a self-signed certificate works.
- Safer connections: plain HTTP now requires enabling "Allow insecure HTTP", so the API token is never sent unencrypted by mistake.

1.6.5
- Themed popups: confirmations and messages (Update all, stop, restart, prune, delete, remove connection, errors and the changelog) now use the app theme and font instead of the system dialog.
- Fix: the changelog dialog scrolls again.
- Added alternate DockMobile icon artwork as a separate adaptive icon; the default launcher icon and Material You themed icon are unchanged.

1.6.4
- New Resources tab: images, volumes and networks per environment, with sizes, single-item delete (name confirmation) and pruning of unused items.
- Live resource usage: CPU and memory on container and stack cards; a Usage card on container details (CPU, memory, network and disk I/O), updated every 5 seconds.
- Activity log: per-environment Docker events (start, stop, exit, restart, update, OOM, health …) with search and paging. Open it from the Environments header or a container page.
- Search on the Containers, Stacks and Resources screens.
- README updated.

1.6.3
- New navigation: bottom tabs for Environments, Containers, Stacks and Settings. The environment switcher now sits in the header, and the duplicate navigation buttons are gone.
- Fix: no more duplicate Containers screen when going from Stacks to Containers and pressing back.
- Denser Environments screen: compact metrics strip and tighter environment cards.
- Denser Containers screen: single-row update panel, one-line update banner.
- Fix: the dashboard now uses the app font like the rest of the app.
- Fix: removed the outdated 'tap to switch' hint from the updated timestamp.

1.6.2
- Added Spanish and French translations, including system-language detection and manual selection.
- Updated the Android monochrome launcher icon for themed icon tinting.

1.6.1
- New DockMobile brand theme (navy, blue, cyan, green) in Settings - Appearance.
- New app icon: navy adaptive icon with cyan/blue logo, themed (monochrome) icon, splash and favicon.
- Fix: request timeouts now show the localized "Timed out" message instead of a raw error.
- Fix: no more flash of the default theme on startup - the splash stays until the saved theme is loaded.

1.6.0
- Themes: nine built-in palettes (Tokyo Night, Dracula, Nord, Catppuccin Mocha, Gruvbox Dark, One Dark, Rose Pine, Kanagawa, DockMobile) in Settings - Appearance. The choice is stored on the phone and applies immediately.
- Fix: the version shown in Settings now matches the installed app (every Android build since 1.5.5 reported 1.5.5).
- Fix: screen titles now follow the selected language.
- Cleanup: environment picker shows a spinner while refreshing, and dead code/lint warnings are gone.

1.5.15
- Fix: icons no longer get clipped on the right edge (info, cube, settings, refresh and other Nerd Font glyphs were cut off on high-density screens).

1.5.14
- UI: about 20% more compact layout - smaller buttons, icons, headers, cards, filters and lists, so more content fits on screen.
- UI: the update panel on container cards is now stacked, with the badge on top and the Update / Release notes buttons below, so it no longer grows into a full-width block.

1.5.13
- Release notes: containers with pending updates now show a 'Release notes' button that opens the official GitHub releases page (GHCR and LinuxServer images supported).

1.5.12
- Fix: stack-listen starter nå øverst på skjermen i stedet for nederst.
- UI: mer kompakte stack-kort og kontroller gir plass til flere stacker.

1.5.11
- Fix: stacks screen now loads on open (missing useFocusEffect was preventing initial load).

1.5.10
- Fix: containers screen now loads on open (missing useFocusEffect was preventing initial load).

1.5.9
- Ikoner: alle knapper, kort og modaler bruker nå Nerd Font-glyfer (JetBrainsMono Nerd Font) i stedet for emoji/tekst.
- Tema: endret til Tokyo Night-fargepalett (bakgrunn #1a1b26, accent #7aa2f7, osv.) og JetBrainsMono Nerd Font som UI-font.
- Nye komponenter: 'Icon' og 'Text' for gjenbrukbare ikoner og typografi.

1.5.8
- Stack environment variables: expanded stack view now shows parsed env vars (secrets masked) and raw .env file.

1.5.7
- Server info modal is now scrollable on small screens.

1.5.6
- Server info: new info button (ℹ) on each environment card and on container/stack screens showing host IP, platform, CPU, memory, uptime, Docker version and system stats.

1.5.5
- Deploy options dialog: choose whether to pull latest images, build images, and force-recreate containers when deploying a stack.
- Delete containers and stacks with name-confirmation (type the name to confirm).
- Create new Compose stacks from the app, with environment variables (including secrets).

1.5.2
- Fixed connection failures in release builds (HTTP cleartext).
- All API error messages are now localized (English/Norwegian).

1.5.1
- Smaller Android APK (arm64 only, compressed bundle).
- (Status alert on open was added then removed.)

1.5.0
- Container details: ports, mounts, networks, health, restarts, limits, times.

1.4.0
- Deploy and Restart actions for Compose stacks.

1.3.0
- Pending-update detection fixed.
- Compose stacks view per environment.
- Dashboard loads all environments on open.
- Release APKs signed with dedicated key.

Full history: https://github.com/flugheim/dockmobile/releases
`;
