# Launcher icon variants (dark mode / themed icons)

## Current configuration

- **Default app icon:** `assets/icon.png` (1024×1024, flat logo on navy).
- **Android adaptive icon** (`app.json` → `expo.android.adaptiveIcon`, committed in
  `android/app/src/main/res/mipmap-*/` and `mipmap-anydpi-v26/ic_launcher.xml`):
  - background: `#0B1D3A` / `assets/android-icon-background.png`
  - foreground (transparent): `assets/android-icon-foreground.png`
  - **monochrome** layer: `assets/android-icon-monochrome.png` (Android 13+ themed icons)
- `AndroidManifest.xml` uses `android:icon="@mipmap/ic_launcher"` and
  `android:roundIcon="@mipmap/ic_launcher_round"`. Nothing in this setup has been changed
  for the dark-mode artwork below.

## Alternate dark-mode artwork (stored, not wired)

`assets/icon-dark.png` is a contributor-supplied alternate dark treatment
(1024×1024 PNG, opaque RGB, no alpha; deeper charcoal/navy background with a rounded
square frame and glow, brighter cyan/blue “D” mark with bar-chart container tiles, pale
phone frame, green status dot).

Review notes for anyone who wants to use it later:

- It is **not** an Android adaptive-icon layer set. It is one flat, fully opaque image with
  a rounded-square frame and glow baked in. Android masks adaptive icons (circle, squircle,
  …) and parallax-crops them, so the frame/glow would be cut unevenly. To use it as an
  adaptive icon it first has to be split into a transparent **foreground** (logo inside the
  66 % safe zone) and a separate **background** layer/colour, exported at 1024×1024.
- Its visual style (glossy gradients, inner glow, fine bar details) differs from the flat
  default artwork and may lose the fine lines at 48 dp launcher size.
- It is therefore kept only as a source asset for now.

## Can Android switch the launcher icon automatically with system dark mode?

**No – Android has no OS mechanism to switch a launcher icon variant based on system dark
mode.** Findings for this project (Expo SDK 57, Android-only, committed `android/`):

- **Android platform:** there is no equivalent of iOS 18's dark/tinted app-icon variants.
  The only system-level personalization is **Material You themed icons** (Android 13+,
  enabled by the user in launcher settings, supported launchers only). Those are generated
  from the `<monochrome>` layer and tinted with the wallpaper colour scheme – not from a
  separate dark image. This project already provides that layer and it is unaffected.
- **Expo config:** `expo.android.adaptiveIcon` only accepts `foregroundImage`,
  `backgroundImage`, `backgroundColor`, `monochromeImage`. There is no dark-mode or
  alternate-icon option for Android (iOS-only icon variants exist in Expo, but this project
  has no `ios/` project).
- **Third-party “dynamic icon” libraries** (e.g. `expo-dynamic-app-icon`,
  `react-native-change-icon`) work on Android through `<activity-alias>` entries that the
  app enables/disables at runtime with `PackageManager.setComponentEnabledSetting`. They
  are manual/imperative switches; they cannot react to the system dark-mode toggle while
  the app is closed (Android delivers no broadcast for that to a background app), and they
  require manifest changes + app-side native code. This project's `android/` folder is
  committed and CI does not run `expo prebuild`, so such changes would have to be made in
  `android/app/src/main/AndroidManifest.xml` by hand and kept in sync with a config plugin.

## Options

1. **Recommended (no changes):** keep the current adaptive icon + Material You monochrome
   layer, and keep `assets/icon-dark.png` as an unused brand asset. Zero risk, zero
   configuration changes.
2. **Manual switch in the app (“App icon: Default / Dark”):** add a second launcher
   `<activity-alias>` pointing at a separate adaptive icon
   (`@mipmap/ic_launcher_dark`, dark background + foreground layers) and toggle aliases
   from a small native module when the user changes the setting. Could optionally preselect
   based on `Appearance.getColorScheme()` when the app opens, but the launcher only
   updates after the app has been opened, some launchers refresh lazily or briefly show a
   missing icon, and home-screen shortcuts may be affected. Requires splitting the artwork
   into adaptive layers first. Medium effort + device testing on the launchers in use.
3. **Single artwork that works in both modes:** redesign the existing adaptive icon
   layers themselves (not this dark variant), which would change the default icon and is
   out of scope unless wanted.
