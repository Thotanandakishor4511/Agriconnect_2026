# Light / Dark Mode (Agri Connect)

Default is **System** (follows the device automatically). Farmers, Channel Partners and
Agronomists can override it in **Profile → Appearance → System / Light / Dark**. The choice is
saved on the device in AsyncStorage (`agriconnect.theme.v1`).

## Official references used
- Expo Color themes guide: https://docs.expo.dev/develop/user-interface/color-themes.md
- `app.json` config reference: `userInterfaceStyle: "automatic"` requires `expo-system-ui`
  on Android (installed), and `uiMode` in `AndroidManifest.xml` `configChanges` (present).
- Official example: https://github.com/expo/examples/tree/master/with-router-uniwind (`app.json`)
- React Navigation Themes: https://reactnavigation.org/docs/themes/ (`theme` prop, dynamic updates, and
  `Appearance.setColorScheme()` to keep native UI in sync)
- React Native Appearance API: https://reactnative.dev/docs/appearance (`setColorScheme('auto')` clears
  an app-level override and restores the system preference)
- React Navigation Bottom Tabs: https://reactnavigation.org/docs/bottom-tab-navigator/ (`tabBarStyle`
  background/border updated dynamically via `screenOptions`)
- Detect scheme with `Appearance.getColorScheme()` / `useColorScheme()` from `react-native`,
  as documented in the Expo guide.

## Single source of truth
Colors stay in **`packages/shared/src/brand.json`**:
- `colors` = light palette (tree + sun brand colors)
- `dark` = dark palette (same keys, dark surfaces / light text)

`packages/shared/src/theme.ts` exposes `resolveColors(mode, system)`.

## How the app applies it
- `apps/mobile/src/ui/theme.ts`:
  - `useThemeStore` (Zustand + AsyncStorage) holds `mode: 'system' | 'light' | 'dark'`.
  - `useAppTheme()` resolves `mode` + `useColorScheme()` and sets the active palette.
  - `useThemeStyles(makeStyles)` builds **plain** `StyleSheet.create` stylesheets from the active
    palette (Hermes JSI cannot bridge a `Proxy` style object — that caused a blank screen).
- `apps/mobile/src/app/_layout.tsx`: `StatusBar` and `NavigationBar.setStyle` follow the resolved
  theme; `Appearance.setColorScheme(mode === 'system' ? 'auto' : mode)` syncs the native appearance;
  `<Stack>` is keyed by `${mode}:${system}` so the UI re-renders when the theme changes.
  Note: MIUI can keep its own 3-button color when switching the system theme live while the app is
  open; restarting the app or switching Profile → Appearance re-applies the correct button color.
- `apps/mobile/src/ui/appearance.tsx`: the Profile selector, used in Farmer Profile and Staff Profile.
- `apps/mobile/app.json`: `userInterfaceStyle: "automatic"`, plus light/dark splash config.
- `scripts/generate-brand-assets.ps1` (`pnpm brand:generate`) regenerates light/dark splash
  icons plus Android `values/colors.xml`, `values-night/colors.xml`, `values-night/styles.xml`
  and `drawable-*/splashscreen_logo*.png` from `brand.json`.

## Testing on a device
```powershell
adb shell "cmd uimode night yes"   # simulate device dark mode
adb shell "cmd uimode night no"    # back to light
```
Or change **Profile → Appearance** in the app (works even when the device stays in light mode).
