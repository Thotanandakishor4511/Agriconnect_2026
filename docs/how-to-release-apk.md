# How to Build a Release APK (step by step, from VS Code)

This is the exact repeatable process for **Agri Connect** on this Windows machine.
No EAS cloud build, no uploading the project — everything is built locally with Gradle.

## Before you start (already set up on this PC)
- VS Code opened in: `C:\Users\phaneendra\Desktop\Agriconnect_2026`
- Working branch: `dev` (`git branch --show-current`)
- Phone connected by USB with **USB debugging on** (`adb devices -l` shows `QWQSNFGU4TNVXKVG`)
- Release signing is configured in `C:\Users\phaneendra\.gradle\gradle.properties`, pointing to
  `C:\Users\phaneendra\.agriconnect\agriconnect-release.keystore`. Release APKs are signed
  automatically. **Never commit or share** `C:\Users\phaneendra\.gradle\gradle.properties`.

---

## Step 1 — Make your code change
| What you change | Where |
|---|---|
| A screen | `apps/mobile/src/app/...` |
| Button / input / card / logo | `apps/mobile/src/ui/...` |
| Validation, roles, constants, brand colors | `packages/shared/src/...` |
| Backend service or DB call | `packages/supabase/src/modules/<name>/...` |
| Admin web page | `apps/admin/src/...` |

Golden rules (see `docs/ui-and-keyboard-rules.md` and `docs/architecture.md`):
1. Reuse `TextField` from `@/ui`. Never hold React state in `onFocus`/`onBlur` of a `TextInput` — that caused the Android keyboard-closing bug.
2. UI never calls Supabase directly: `Screen → Hook → Service → Repository → SQL/RLS`.

## Step 2 — Only if you changed colors, logo or app name
Edit **`packages/shared/src/brand.json`** (colors/name) or
**`assets/brand/tree-sun-mark.template.svg`** (logo shape), then run at the repo root:

```powershell
pnpm brand:generate
```

This regenerates all SVG/PNG logos, app icon, splash, Android `res/values/colors.xml` and
the native splash drawables from the single source of truth. See `docs/brand-guide.md`.

## Step 3 — Run the checks (repo root terminal)
```powershell
pnpm typecheck
pnpm test
cd apps\mobile
npx expo-doctor
npx expo install --check
```
Expected now: typecheck 4/4, tests 5/5, `expo-doctor` 20/20.

**Only if you added or changed a native library** (camera, SVG, notifications, etc.):
```powershell
cd apps\mobile
npx expo install <package-name>
```
Do not use plain `npm install` for React Native native modules — `npx expo install` picks the SDK-matched version.

## Step 4 — Build the release APK
In the VS Code terminal:

```powershell
cd apps\mobile\android
./gradlew assembleRelease
```

(`.\gradlew.bat assembleRelease` is the Windows-explicit equivalent; `--console=plain` is an optional flag that just reduces terminal noise. The task name is `assembleRelease` — capital R.)

Wait for `BUILD SUCCESSFUL`. APK location:

```
C:\Users\phaneendra\Desktop\Agriconnect_2026\apps\mobile\android\app\build\outputs\apk\release\app-release.apk
```

## Step 5 — Verify the APK (optional but recommended)
```powershell
$apk = "C:\Users\phaneendra\Desktop\Agriconnect_2026\apps\mobile\android\app\build\outputs\apk\release\app-release.apk"
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\37.0.0\apksigner.bat" verify --verbose --print-certs $apk
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\37.0.0\aapt.exe" dump badging $apk | Select-String "package:|application-label:"
```
You should see `Verifies`, `CN=AgriConnect`, `com.agriconnect.mobile`, and `application-label:'Agri Connect'`.

## Step 6 — Install on your phone and smoke test
```powershell
adb install -r "C:\Users\phaneendra\Desktop\Agriconnect_2026\apps\mobile\android\app\build\outputs\apk\release\app-release.apk"
adb shell am force-stop com.agriconnect.mobile
adb shell input keyevent 111
adb shell am start -a android.intent.action.VIEW -d "agriconnect://Login" com.agriconnect.mobile
```
Tap the mobile number field and check the keyboard stays open:
```powershell
adb shell dumpsys input_method | Select-String mInputShown
```
`mInputShown=true` means healthy. Also check the splash (cream `#F8F4EA` + tree+sun mark) and the `Agri Connect` title.

## Step 7 — Commit on `dev`
```powershell
cd C:\Users\phaneendra\Desktop\Agriconnect_2026
git add -A
git commit -m "short description of what you changed"
```

---

## Everyday short version (JS/TS-only change)
When you only edited screens/services and did **not** touch native libraries or brand assets:

```powershell
pnpm typecheck
cd apps\mobile\android
./gradlew assembleRelease
adb install -r "C:\Users\phaneendra\Desktop\Agriconnect_2026\apps\mobile\android\app\build\outputs\apk\release\app-release.apk"
```

Incremental builds take about **1–2 minutes**.

---

## How does `android/` pick up changes made only in `apps/mobile/src`?
The `android` folder is only the native shell. During `./gradlew assembleRelease`, Gradle runs
`:app:createBundleReleaseJsAndAssets`, which starts **Metro** (Expo's bundler) from
`"main": "expo-router/entry"` in `apps/mobile/package.json`. Metro compiles all your TS/TSX
and workspace packages into one file:

```
apps/mobile/src/**/*.tsx + packages/shared + packages/supabase
   -> Metro -> index.android.bundle
   -> android/app/build/generated/assets/react/release/index.android.bundle
   -> Gradle packs native code + icons + manifest + this bundle -> app-release.apk
```

So editing only screens replaces the JS bundle (fast). Editing brand colors/icons or adding a
native library changes the native shell too, which is why Steps 2 and 3 exist.

> Note: `apps/mobile/android` is gitignored in this repo. On a fresh clone, generate the shell
> with `cd apps/mobile; npx expo prebuild --platform android`, then run `pnpm brand:generate`
> at the repo root (so PNG icons replace prebuild's `.webp` icons), then run
> `cd apps/mobile\android; ./gradlew assembleRelease`. The tracked `apps/mobile/plugins/withReleaseSigning.js` config
> plugin injects signing from `~/.gradle/gradle.properties` or `AGRI_RELEASE_*` env vars during
> prebuild; without them, release uses debug signing (`CN=Android Debug`) and cannot update an
> existing `CN=AgriConnect` install. For Windows CMake 3.22.1 + pnpm long paths, install
> CMake 3.31.6 (`sdkmanager "cmake;3.31.6"`) and add `android.cmakeVersion=3.31.6` to
> `%USERPROFILE%\.gradle\gradle.properties`.
>
> APK size: `apps/mobile/app.json` uses the official `expo-build-properties` plugin with
> `android.buildArchs: ["arm64-v8a", "armeabi-v7a"]` (all real Android phones; drops 48 MB of
> x86/x86_64 emulator libraries), `enableMinifyInReleaseBuilds: true`,
> `enableShrinkResourcesInReleaseBuilds: true` and `cmakeVersion: "3.31.6"`. Result: ~50 MB
> instead of ~100 MB. To run on an x86/x86_64 emulator, override at build time:
> `./gradlew assembleDebug -PreactNativeArchitectures=x86_64`.

---

## Troubleshooting
| Symptom | Fix |
|---|---|
| `ninja: error: Stat(...): Filename longer than 260 characters` or `lld: error: unknown argument: -z` during CMake ABI detection | Official Expo guide: `docs.expo.dev/troubleshooting/windows-long-paths.md`. Enable long paths (`LongPathsEnabled=1`, already on this PC). On this machine we installed CMake 3.31.6 (Ninja 1.12.1) via `sdkmanager "cmake;3.31.6"` and added `android.cmakeVersion=3.31.6` to `%USERPROFILE%\.gradle\gradle.properties` (outside git); Expo SDK 58's default `CMAKE_OBJECT_PATH_MAX=1024` (PR #47791) then works with pnpm's long paths. Alternatively set `nodeLinker: hoisted` in `pnpm-workspace.yaml`. Clear `C:\cxx` + `android/app/.cxx` after changing CMake settings. |
| `Duplicate resources` for `mipmap-*/ic_launcher*.png` vs `.webp` | Prebuild generates `.webp` adaptive icons; `pnpm brand:generate` overwrites them with `.png`. Always run `pnpm brand:generate` **after** the last `npx expo prebuild`, before `./gradlew assembleRelease`. |
| `npx expo-doctor` fails on `app.json` | Follow its advice (e.g. we removed obsolete `newArchEnabled` for SDK 58). |
| Keyboard opens then closes immediately | A component added React state in `onFocus`. Remove it; see `docs/ui-and-keyboard-rules.md`. |
| Dark green splash / wrong logo | Run `pnpm brand:generate`, then rebuild at Step 4. |
| `adb.exe: no devices/emulators found` | Replug USB, enable USB debugging, then `adb kill-server; adb start-server; adb devices -l`. |
| Metro bundled stale code | Delete `apps\mobile\android\app\build\generated\assets\react\release\index.android.bundle` or run `cd apps\mobile; npx expo start -c`, then rebuild. |
| `Task 'assembleyrelease' not found` | Correct spelling is `assembleRelease` (capital R, no "y"). |
| `ninja: error: unknown target 'react_codegen_...'` after removing a native library | Stale CMake cache. Remove `apps\mobile\android\app\build\intermediates\cxx`, `apps\mobile\android\app\.cxx` and the matching `C:\cxx\<hash>` folder, then rebuild. |
