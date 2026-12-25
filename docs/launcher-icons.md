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
  for the alternate icon below.

## Alternate dark icon (adaptive layers, not wired to the launcher)

The revised contributor artwork (`DockMobile_Adaptive_Icon_Refresh.zip`) is stored as a
second, separate adaptive icon – the default icon stays as it is.

- **Layer sources:** `assets/android-icon-alt-foreground.png` (1024×1024 RGBA, transparent
  foreground) and `assets/android-icon-alt-background.png` (1024×1024, solid `#0B1D3A`).
  Composite preview: `assets/icon-dark.png`.
- **Android resources:** `mipmap-anydpi-v26/ic_launcher_alt.xml` and
  `ic_launcher_alt_round.xml` reference
  - `@mipmap/ic_launcher_alt_background`
  - `@mipmap/ic_launcher_alt_foreground`
  - `@mipmap/ic_launcher_monochrome` (the **existing** monochrome layer, unchanged)
- Layer bitmaps exist for `mdpi`/`hdpi`/`xhdpi`/`xxhdpi`/`xxxhdpi` at 108/162/216/324/432 px
  (`ic_launcher_alt_foreground.png`, `ic_launcher_alt_background.png` in each `mipmap-*`).
- The default `ic_launcher`/`ic_launcher_round` resources, `AndroidManifest.xml` and
  `app.json` are untouched. The alternate icon is not referenced by the manifest yet.

### Safe-zone adjustment

The delivered foreground had its content box at 250–831 × 220–803 px on the 1024 px
(108 dp) canvas: 61.4 × 61.6 dp, shifted ~3 dp right of centre. Its furthest pixel sat
37.0 dp from the centre – outside the 66 dp safe-zone circle (radius 33 dp), 0.6 dp past
the right edge of the 66 dp square, and 0.4 % of its pixels fell outside a 72 dp
(circular launcher mask) radius. To meet the safe-zone requirement without redrawing
anything, the foreground was scaled by **0.88 about the canvas centre** when generating
the assets and density resources. Result: content box 281–793 × 254–768 px
(54.1 × 54.3 dp, above Android's 48 dp minimum), furthest pixel 32.7 dp from the centre –
inside the 66 dp safe zone and all launcher masks. Colours, shapes and the two-colour
brand gradient are unchanged.

### Checks performed

- `./gradlew :app:processDebugResources` compiles the new XML and all resource references.
- Fresh CI-built APK contains `ic_launcher_alt` and its layers; `aapt2 dump resources`
  shows the XML referencing `ic_launcher_alt_background`, `ic_launcher_alt_foreground`
  and the unchanged `ic_launcher_monochrome`; `aapt2 dump badging` still reports the
  default launcher icon.
- Rendered the composite from the generated resources at 48, 72 and 96 dp with circular
  and squircle masks (same crop as Android's 72 dp viewport): no clipped edges, logo
  legible, three tiles read cleanly; also checked at 288 px.
- Palette: `#0B1D3A` (solid background), `#0A84FF` and `#00D4C7` (smooth linear gradient
  on the D mark, no noise), `#00D4C7`/`#0A84FF` tiles, `#22D36B` status dot, `#F4FAFF`
  neutral phone frame. No glow, border, texture, baked launcher mask or gradient noise.
- Monochrome file is byte-identical to the previous one
  (`eb4be328…07cd01`); the existing `<monochrome>` reference is kept.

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

1. **Keep as is (current state):** default adaptive icon + Material You monochrome layer
   remain what the launcher shows; the alternate design is prepared as
   `@mipmap/ic_launcher_alt` and a source asset, not referenced anywhere. Zero user-facing
   change.
2. **Manual switch in the app (“App icon: Default / Dark”):** add a second launcher
   `<activity-alias>` in the manifest pointing `android:icon` at `@mipmap/ic_launcher_alt`
   (and `roundIcon` at `ic_launcher_alt_round`), keep the existing activity for the default
   icon, and toggle the aliases from a small native module when the user changes the
   setting. For API 24–25 (minSdk 24) a legacy `mipmap-*/ic_launcher_alt.png` bitmap is
   needed as fallback. Could optionally preselect based on `Appearance.getColorScheme()`
   when the app opens, but the launcher only updates after the app has been opened, some
   launchers refresh lazily or briefly show a missing icon, and home-screen shortcuts may
   be affected. Medium effort + device testing on the launchers in use.
3. **Make it the default:** replace the default adaptive icon layers with the alternate
   ones (changes the icon everyone sees – not requested).
