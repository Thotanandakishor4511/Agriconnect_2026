# How the App Works (plain English)

Think of the app like a small shop with four helpers.

## The four helpers

1. **Screen** — what you see and tap (for example, the Login page).
2. **Hook** — the messenger who asks for data and remembers the answer while you are on the screen.
3. **Service** — the rule-checker. It decides if a request is allowed (for example, "can this user cancel this order?").
4. **Repository + Database** — the filing cabinet. It saves and reads rows in Supabase/Postgres.

A tap travels in a straight line:

```
Screen  ->  Hook  ->  Service  ->  Repository  ->  Database (SQL + RLS rules)
```

The Screen never opens the filing cabinet itself. That is why bugs are easy to find:
one path, one owner per step.

## Where things live

- `apps/mobile` — the **one** Expo app used by Farmers, Channel Partners and Agronomists.
  - `src/app/` — screens (one file per screen)
  - `src/ui/` — buttons, inputs, cards, brand logo, providers and auth store
- `apps/admin` — the Next.js web console for Branch Admins.
- `packages/shared` — plain rules and words both apps use (validation schemas, roles, and **brand.json** colors).
- `packages/supabase` — the services and repositories that talk to the database. On mobile,
  the root layout calls `setSupabaseAuthStorage(AsyncStorage)` before the first API call so the
  login session is saved on the device and survives closing/reopening the app.
  Colors and light/dark themes also come from `brand.json`; see `docs/dark-mode.md`.

## One rule to remember

If you need to change a color, change **only** `packages/shared/src/brand.json` and run
`pnpm brand:generate`. The app screens, the website, the app icon, the splash and all logos
update together.

More details for developers: `docs/architecture.md`, `docs/brand-guide.md`,
`docs/ui-and-keyboard-rules.md`, `docs/brd-open-decisions.md`, and
**[`docs/how-to-release-apk.md`](./how-to-release-apk.md)** (step-by-step release APK guide).
