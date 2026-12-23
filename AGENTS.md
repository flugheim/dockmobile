This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## This repo: committed `android/` project

`android/` is committed on purpose so F-Droid can build from source with
`subdir: android`. That means `expo prebuild` is *not* run in CI:

- `android/app/build.gradle` reads `expo.version` and
  `expo.android.versionCode` from `app.json`. Never hardcode the version there
  (that bug shipped every release between 1.5.5 and 1.5.15 as version 1.5.5).
- `versionCode` follows `major * 10000 + minor * 100 + patch`
  (`1.6.0` → `10600`) so it always increases.
- Edits to `android/` survive because the folder is committed, but
  `npx expo prebuild --clean` would wipe them. Prefer config plugins for new
  native changes and re-apply the version snippet if the folder is regenerated.
- CI verifies the built APK's badging against `app.json` before releasing.

## Background notifications and the app entry

`package.json` points `main` at `index.js`, which imports
`src/state/notifications` before `expo-router/entry`. `TaskManager.defineTask`
for the background notification check has to run while the JS bundle is
evaluated – in a headless WorkManager launch `app/_layout.tsx` is not loaded, so
defining the task only from the layout silently makes the task undefined (and
TaskManager unregisters it). Keep that import in `index.js`.

## Release checklist

1. Bump `version` in `package.json` and `app.json`, plus
   `expo.android.versionCode` (scheme above).
2. Write `release-notes/v<version>.md` (English, becomes the GitHub Release
   body) and add the entry to `src/changelog.ts`.
3. Add `fastlane/metadata/android/{en-US,nb-NO}/changelogs/<versionCode>.txt`
   (short summary, ≤500 chars) for F-Droid.
4. `npx tsc --noEmit && npx expo lint && npm test` must pass.
5. Tag: `git tag -a v<version> -m "DockMobile <version>"` and push `master` +
   the tag. The tag build creates the GitHub Release with the APK (no AAB – not used by F-Droid, Obtainium or sideloading; add a manual job if Play Store publishing is ever needed).
6. To test without releasing, run the **Build Android APK** workflow manually
   on a branch – branch runs only upload artifacts.
