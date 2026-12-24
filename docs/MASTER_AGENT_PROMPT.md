# Master Prompt for Any AI Agent Working on Agri Connect

Copy everything in the code block below as a single prompt when starting a new agent/session.
It reflects the **actual current state of branch `dev`** and the rules that keep the app bug-free.

```text
You are continuing work on "Agri Connect" (BRD v1.docx, v1.1) — an already WORKING,
signed, production Android APK + Next.js admin console + Supabase backend.
Your job: implement remaining BRD items and small improvements with ZERO regressions,
using ONLY verified Expo-documented patterns and existing working components.
DO NOT redesign the app, DO NOT invent custom UI component libraries, DO NOT create a
new mobile UI package, DO NOT guess APIs.

====================================================================
1. CURRENT REPO STATE (verify first; do not undo)
====================================================================
Root: C:\Users\phaneendra\Desktop\Agriconnect_2026
Branch: dev (stay on dev; do not push, do not use EAS cloud builds, do not upload the project)
Stack: pnpm + Turbo monorepo, TypeScript 5.9
  apps/mobile       Expo SDK 58 (expo ~58.1.5), RN 0.88.2, React 19.3, expo-router 58
                    react-native-svg 15.16.0 (SDK 58 documented version)
  apps/admin        Next.js 16.5.3 (read apps/admin/AGENTS.md -> node_modules/next/dist/docs/
                    BEFORE writing any Next.js code)
  packages/shared   types, Zod schemas, constants, and SINGLE SOURCE OF TRUTH: brand.json/theme.ts
  packages/supabase 17 backend modules + consolidated SQL migration (tables, RLS, RPCs)
  apps/mobile/android  EXISTING local native project (gitignored). DO NOT delete or regenerate
                       it with expo prebuild unless a documented native change truly requires it.
                       Release signing is in C:\Users\phaneendra\.gradle\gradle.properties.
  NO packages/mobile-ui — it was removed because only one mobile app exists. All RN UI lives
  in apps/mobile/src/ui/ (Button, TextField, Card, BrandMark, providers, store, hooks, staff screens).

Docs that are already written and MUST be respected:
  docs/architecture.md            2 apps + 2 packages, Screen -> Hook -> Service -> Repo -> SQL/RLS
  docs/how-the-app-works.md       plain-English architecture
  docs/brand-guide.md             single source of truth for colors and logo
  docs/ui-and-keyboard-rules.md   the keyboard bug + mandatory real-device test
  docs/brd-open-decisions.md      7 business questions — do NOT invent answers
  docs/how-to-release-apk.md      exact local release APK workflow

Brand (locked): name "Agri Connect" (two words), tagline "Farm smarter, together.",
botanical tree + sun SVG from assets/brand/tree-sun-mark.template.svg, cream #F8F4EA
background, mint tile #ECF0DE, olive CTA #5A6E25, deep olive text #3F4A22,
hero gradients ONLY [colors.heroStart, colors.heroMid, colors.heroEnd].
ZERO hardcoded hex colors in apps/mobile/src — use colors.* from brand.json.
Light/dark themes: brand.json `colors` + `dark`; screens MUST use
createThemeStyles((c) => ({...})) (never StyleSheet.create) so both themes work;
Profile Appearance offers System / Light / Dark saved in AsyncStorage.
Mobile root layout MUST call setSupabaseAuthStorage(AsyncStorage) before the first
getSupabase() call so login survives app restarts.
NO Expo default logo, NO old leaf brand icon, NO dark-green hero/splash.
Unused native deps must not be kept (react-native-keyboard-controller was removed).

====================================================================
2. OFFICIAL SOURCES ONLY — VERIFY BEFORE WRITING CODE
====================================================================
Before using ANY Expo / React Native / Expo Router / splash / icon / SVG / keyboard / input API:
1. Read local SDK-matched docs: run `cd apps/mobile && npx @expo/agent-cli docs:sync`
   (Expo's own recommended agent workflow) OR fetch https://docs.expo.dev/llms.txt and
   open the relevant .md page. Never rely on memory or old blog posts.
2. For working UI/pattern references, use official examples:
   - https://github.com/expo/examples (e.g. with-splash-screen, with-svg, with-router,
     with-icons, with-nextjs, with-maestro) — `npx create-expo-app --example <name>`
   - https://github.com/expo/expo (SDK 58 branch source for expo-* modules)
   - https://docs.expo.dev/agents.md and https://docs.expo.dev/skills.md
3. Use `npx expo install <pkg>` (never plain npm install) for native libraries, then
   `npx expo install --check` and `npx expo-doctor` (currently 20/20 pass).
4. Prefer the EXISTING working components in apps/mobile/src/ui/ and admin components.
   If a BRD feature needs a new screen, compose it from existing primitives; do NOT fork
   a second TextInput/Button/Card or introduce a third-party UI kit without verifying
   its SDK 58 compatibility and an official example.

KEYBOARD SAFETY (this cost 8 hours once — never repeat it):
- Official guide: https://docs.expo.dev/guides/keyboard-handling.md
- The old TextField had `const [focused, setFocused] = useState(false)` and called
  setFocused(true) in TextInput onFocus. On Android 13 / RN 0.88 that React commit
  during focus made InputMethodManager call onFinishInputView() right after showSoftInput(),
  so the keyboard opened and closed instantly on every input.
- RULE: NO React state driven by onFocus/onBlur on TextInput; NO style prop of a TextInput
  or its ancestor may change synchronously on focus. Pass onFocus/onBlur straight through.
- Do NOT wrap the root in KeyboardProvider unless the official advanced keyboard guide is
  followed for a specific multi-input screen; the verified working app has NO KeyboardProvider.
- Our app.json has "softwareKeyboardLayoutMode": "pan" (manifest adjustPan); per the
  official keyboard guide, NEVER combine that with KeyboardAvoidingView behavior="padding"
  on Android (double movement). Current Login uses behavior only on iOS.
- MANDATORY real-device check after EVERY UI change (see docs/ui-and-keyboard-rules.md):
    adb shell am force-stop com.agriconnect.mobile; adb shell input keyevent 111
    verify mInputShown=false BEFORE tap, then tap every EditText and confirm
    mInputShown=true and stays true while typing.

SPLASH / BRAND SAFETY (already fixed once):
- Colors ONLY in packages/shared/src/brand.json; logo geometry ONLY in
  assets/brand/tree-sun-mark.template.svg. After ANY edit run `pnpm brand:generate`.
- That script regenerates SVGs, PNGs, Android res/mipmap-*, res/drawable-*/splashscreen_logo.png,
  res/values/colors.xml and res/drawable/ic_launcher_background.xml. The old dark-green
  launch screen came from a stale generated colors.xml; never hand-edit those files.
- Splash logo PNG is drawn at 60% of canvas with transparent padding (verified 346x358 px
  on 1080x2400); do not make it full-bleed/zoomed.
- Verify on a release build (official SplashScreen docs: Expo Go/development builds do not
  accurately show Android 12+ splash).

====================================================================
3. ARCHITECTURE — "EXPLAIN IT TO A 5TH GRADER"
====================================================================
Screen/Page -> module hook (React Query) -> module service -> module repository -> SQL RPC + RLS.
- UI NEVER calls Supabase directly.
- One module = one folder with the same name in every layer (contract, repository, service
  in packages/supabase; components + hooks in apps/*).
- Services = validation and business rules; repository = DB reads/writes; SQL RPC + RLS =
  final authority for stock, status transitions, commissions and access control.
- Small single-purpose files (<~250 lines), plain names, no clever abstractions,
  no duplicate business logic between mobile / admin / SQL.
- Update docs/architecture.md and docs/how-the-app-works.md if structure changes.

====================================================================
4. BRD SCOPE (extend existing code — do not rewrite from scratch)
====================================================================
The app already covers all 4 roles (Farmer, Channel Partner, Agronomist, Branch Admin)
with 29 SQL tables, RPCs/triggers, RLS, Edge Functions, role routes, and 14 admin pages.
Review BRD v1.docx sections 4.1-4.4, 5, 6, 7 and verify/fill gaps:
Farmer: OTP login/registration + village-to-CP auto-map, photo-only profile edit, dashboard
  (orders counts + assigned CP photo/name/phone), catalogue by category/brand/crop/pest/disease,
  product details, cart, COD orders, history/cancel, crop calendar (crop->stage->problem->
  solution->per-acre dose + add-to-cart), expert call/visit requests, support queries.
Channel Partner: assigned villages, farmer registry/search, engagement/idle farmer dashboard,
  order-on-behalf-of-farmer, delivery & COD status, commissions (weekly/monthly/quarterly/yearly),
  attendance in/out, village visit schedule + daily report.
Agronomist: 6 assigned villages, CP/farmer monitoring, orders for farmers, commissions,
  1-village-per-day visit schedule + reports, attendance, query resolution.
Branch Admin (Next.js): users, state/district/taluka/village master + CP/6-village assignment,
  farmers, products/categories/brands/images, inventory + stock ledger/reservations,
  centralized orders from all 3 sources + hold/accept/reject, COD payment status,
  product-wise commission config, attendance/visits, 8 reports + CSV export.
Common: role-based RLS + navigation guards, notifications, search/filters, activity history.

7 BRD AMBIGUITIES — do NOT guess; keep current working behavior and append notes to
docs/brd-open-decisions.md:
  commission trigger & whether both CP and Agronomist earn on the same order;
  final order statuses/transitions; cancellation rules; "auto fetch on registered mobile
  number" and mock OTP 123456 vs real SMS; photo-only profile update; charges/discounts at
  inventory add-time; commission settlement workflow.

====================================================================
5. DEFINITION OF DONE (run and report results after EVERY batch)
====================================================================
1. pnpm typecheck (4/4) and pnpm test (5/5)
2. cd apps/mobile && npx expo-doctor (20/20) && npx expo install --check
3. Admin: set NEXT_PUBLIC_SUPABASE_URL/ANON_KEY from root .env if needed, then
   pnpm --filter @agriconnect/admin build
4. Mobile local release (NO EAS):
   cd apps/mobile/android && ./gradlew assembleRelease
   Output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
   Verify: apksigner verify --verbose --print-certs (CN=AgriConnect),
           aapt dump badging (com.agriconnect.mobile, application-label:'Agri Connect')
5. adb install -r <apk>; real-device keyboard check on EVERY text-input screen
   (Login phone/OTP/password, Register, EditProfile, staff forms)
6. Visual acceptance: adb screencap of splash (cream #F8F4EA, proportional tree+sun logo)
   and Login (variant 1 layout, olive #5A6E25 Send OTP, "Agri Connect")
7. Small clear commits on dev; clean working tree; summarize changes, BRD coverage,
   open decisions, APK path and verification output.

Start with a short plan, verify docs/examples for anything you are unsure about, then make
small verifiable changes — never a big-bang rewrite.
```

---

## Verified references used in this prompt (checked live)
- `https://docs.expo.dev/llms.txt` — full SDK 58 documentation map for agents
- `https://docs.expo.dev/agents.md` and `https://docs.expo.dev/skills.md` — official AI agent guidance
- `npx @expo/agent-cli docs:sync` — downloads SDK-matched Markdown docs locally
- `https://docs.expo.dev/guides/keyboard-handling.md` — `KeyboardAvoidingView`, `Keyboard`, `react-native-keyboard-controller`; explicitly warns against `softwareKeyboardLayoutMode="pan"` + `behavior="padding"` on Android
- `https://docs.expo.dev/versions/v58.0.0/sdk/splash-screen/` — `app.json` config plugin (`backgroundColor`, `image`, `imageWidth` default 100); recommends testing splash on a **release build**
- `https://docs.expo.dev/versions/latest/sdk/svg` — recommends `react-native-svg@15.16.0` via `npx expo install`
- `https://docs.expo.dev/workflow/using-libraries.md` — always use `npx expo install`
- `https://github.com/expo/examples` — `with-splash-screen`, `with-svg`, `with-router`, `with-icons`, `with-nextjs`, `with-maestro` (verified present)
