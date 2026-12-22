# 🌱 AgriConnect

**Farmers Digital Marketplace & Agriculture Management Platform** — a production monorepo that connects farmers, Channel Partners, agronomists and administrators across the full crop-input lifecycle: ordering, COD delivery, stock reservation, commissions, field visits, crop calendars and advisory support.

Built with **Expo SDK 58 (React Native + Expo Router)**, **Next.js 16**, **Supabase (Postgres + RLS + RPCs + Storage)**, **Turborepo** and **pnpm workspaces**, all in strict TypeScript.

> **Production-only backend.** Every app runs directly against **Supabase Auth + Postgres + RLS + Storage + Edge Functions**; there is no in-browser mock engine or demo mode. Configure each app's Supabase URL and publishable/anon key before starting it. The hosted project already wired to this workspace is `gjvesjpqkvffxsuqovkd`.

---

## Table of contents

1. [What's inside](#whats-inside)
2. [Quick start](#quick-start)
3. [Environment & authentication](#environment--authentication)
4. [Feature tour](#feature-tour)
5. [Business rules](#business-rules)
6. [Architecture](#architecture)
7. [Running against a real Supabase project](#running-against-a-real-supabase-project)
8. [Hardening fixes & end-to-end QA](#hardening-fixes--end-to-end-qa)
9. [Sample data on the hosted project](#sample-data-on-the-hosted-project)
10. [Database reference](#database-reference)
11. [Scripts](#scripts)
12. [Known limitations & out of scope](#known-limitations--out-of-scope)

---

## What's inside

```
agriconnect/
├── apps/
│   ├── mobile/            Expo app — one role-based AgriConnect app for farmers, agronomists and Channel Partners
│   └── admin/             Next.js web console — 14 operational pages, charts, tables, CSV exports
├── packages/
│   ├── shared/            Domain types, constants, Zod v4 schemas, role route helpers, utilities
│   ├── supabase/          Typed `AgriApi` contract + Supabase adapter
│   └── mobile-ui/         Shared Expo UI kit, theme, stores, query hooks, role screens
├── supabase/
│   ├── migrations/        10 migrations: schema, RPCs/triggers, RLS, views, storage, auth-function support, RPC lockdown, delivery-commission fix, performance indexes/view updates, role-assignment hardening
│   └── functions/         Deno Edge Functions: mobile-auth (public mobile OTP/registration) and admin-users (admin-only provisioning)
├── .env.example           Env template
├── turbo.json
└── pnpm-workspace.yaml
```

### Mobile app (Expo + Expo Router)

One Expo app (`apps/mobile`, display name **AgriConnect**) serves all three field roles. Login and registration are shared; registration includes a role dropdown (Farmer, Agronomist, Channel Partner) and sign-in opens the matching role dashboard. Routes are grouped by role and guarded with `RoleGate`.

| Role | Highlights |
| --- | --- |
| **Farmer** | Mobile OTP or password login, self-registration with village auto-mapping and crop selection, home dashboard, marketplace with category/search filters, product detail with pack sizes, cart with 5% discount progress, checkout (COD), orders with live timeline & cancel, crop calendar (crop → stage → problem → solution → add to cart), ask questions, book consultations, notifications, profile editing |
| **Channel Partner** | Mobile OTP or password login, village dashboard (sales, pending deliveries, idle farmers, attendance, today's visits, charts), farmer list & detail (register new farmers), orders with allowed next-status actions, inventory view with stock adjustments, commission ledger & rules, attendance check-in/out, visit schedule & report submission, queries, consultations, notifications |
| **Agronomist** | Mobile OTP or password login, dashboard for up to 6 villages (1 village/day rotation), visit timetable auto-generation, visit completion with reports & photos, farmer directory & crop plans, query resolution, consultation management, attendance, commissions, crop calendar, notifications |

### Admin console (Next.js 16)

Sidebar pages: **Dashboard** (KPIs, revenue trend, orders by source/status, top products, idle farmers), **Orders** (filters, detail dialog, status transitions, COD tracking, deep links `/orders?order=…`), **Inventory** (stock health, adjustments, ledger), **Farmers** (profile, crops, order history), **Commissions** (rules CRUD, ledger, approve/receive settlements), **Team & Users** (create/edit/deactivate staff & farmers, village assignment), **Villages** (CRUD, agronomist & Channel Partner mapping), **Attendance**, **Field Visits** (schedule + timetable generation + reports), **Farmer Queries**, **Consultations**, **Products** (catalog, variants/packs, images, crop tagging), **Crop Content** (crops → stages → problems → solutions), **Reports** (8 reports — Farmer, Order, Sales by product, Channel Partner performance, Agronomist performance, Field activity, Inventory and Commission — with date ranges and CSV export).

---

## Quick start

### Prerequisites

- **Node.js ≥ 20**
- **pnpm** (repo pins `pnpm@12.30.1`). If `pnpm --version` fails, either enable Corepack (`corepack enable`) or add the bundled binary to your PATH:
  ```bash
  export PATH="$HOME/.local/bin:$PATH"
  ```

### 1. Install

```bash
cd agriconnect
pnpm install
```

### 2. Configure environment

Every app needs Supabase credentials before it will start. Copy the example files and fill in your project URL + publishable/anon key (see [Configure environment](#4-configure-environment)):

```bash
cp apps/admin/.env.example apps/admin/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

### 3. Run all apps

```bash
npm run dev        # pnpm dev also works
```

Turbo starts the Next.js admin console and the Expo mobile dev server in parallel:

| App | URL | Also |
| --- | --- | --- |
| Admin console | http://localhost:3000 | redirects to `/login` |
| AgriConnect mobile app | http://localhost:8081 | QR code for Expo Go · press `w` for web, `i` for iOS, `a` for Android |

The Expo port serves the **web build of the mobile app** as well as the native bundle, so you can open the URL directly in a browser or scan the QR code with **Expo Go**. Stop everything with `Ctrl+C`.

### 4. Run apps individually (optional)

```bash
pnpm dev:admin            # admin only → http://localhost:3000
pnpm dev:mobile           # AgriConnect mobile app only → http://localhost:8081
```

Expo prints a QR code for **Expo Go** on a physical device and keyboard shortcuts for simulators — press `w` for browser, `i` for iOS Simulator, `a` for Android Emulator. All three mobile roles share port 8081.

> Env files are gitignored; only `.env.example` templates are committed. Restart Next.js and Metro (`npx expo start --port 8081 -c`) after changing any env value.

### 5. Verify

```bash
pnpm typecheck            # typechecks all workspace packages and apps
pnpm build:admin          # production build of the admin console
```

---

## Environment & authentication

Every app talks directly to Supabase; there is no local mock backend or offline data engine.

| App | Env file | Variables |
| --- | --- | --- |
| Admin console | `apps/admin/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| AgriConnect mobile app | `apps/mobile/.env` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` |

If credentials are missing or still placeholders from `.env.example`, `getSupabase()` throws a clear configuration error. Restart Next.js and Metro (`npx expo start --port 8081 -c`) after changing env values.

### Login behaviour

- **Admin** signs in with email + password using a Supabase Auth admin account on the web console. Branch Admin accounts are rejected by the mobile app.
- **Mobile roles (Farmer, Agronomist, Channel Partner)** use one shared login screen with **Mobile OTP** or **email/mobile + password** tabs. The role comes from the account profile and the app opens that role's dashboard.
- **Self-registration** uses one screen with a role dropdown (**Farmer**, **Agronomist**, **Channel Partner**). The OTP flow calls `mobile-auth` (`lookupPhone` / `verifyPhoneOtp`); the code is the fixed **`123456`** — no SMS is sent. An unknown number goes to registration.
- Farmers self-register with village, address, pincode and optional crops; the Edge Function creates a confirmed Supabase Auth user plus the farmer/profile/crop rows via `register_farmer`.
- Self-registered Agronomists and Channel Partners get an active basic profile immediately; the branch admin assigns their villages later in **Team & users**.
- Staff provisioned by an admin use the email (or mobile number) and password set in **Team & users**; accounts are provisioned in Supabase Auth by the `admin-users` Edge Function.
- Farmers registered by staff get a synthetic login email `<phone>@otp.agriconnect.demo` so they can always sign in with mobile + OTP.
- Login screens start empty; no credentials, shortcuts or sample-data hints are stored in the apps.
- Hosted **Confirm email**: Edge Functions create users pre-confirmed (`email_confirm: true`), but turn off **Authentication → Providers → Email → Confirm email** in the Supabase Dashboard if you create accounts from the Dashboard or want email sign-up without confirmation links.

### Sample accounts

Sample records exist in the hosted Supabase project (see [Sample data on the hosted project](#sample-data-on-the-hosted-project)). Sample staff accounts use non-public passwords that are not stored in this repository. Channel partner mapping is derived from the farmer's village — registering a new farmer in a village automatically binds them to that village's Channel Partner (and agronomist, if any).

---

## Feature tour

### Mobile app — Farmer role
- **Auth**: unified mobile login with Mobile OTP (mock `123456`) and email/mobile + password tabs; registration includes a role dropdown plus farmer-only village, address, pincode and crop selection.
- **Home**: greeting, active/delivered order counts, lifetime spend, open queries, next agronomist visit, upcoming consultation, recent orders.
- **Market**: search, category chips, "in stock only" toggle, product cards with pack counts and imagery; **Product detail** with images, brand, description, tags for crops/pests/diseases, pack-size selector, stock status, add-to-cart with quantity.
- **Cart & Checkout**: quantity controls, live subtotal, 5% discount progress bar (subtotal ≥ ₹5,000), delivery village + address pre-filled from profile, COD explanation, places the order and opens the order detail screen.
- **Orders**: tabs by status, pull-to-refresh, order detail with itemised bill, discount, COD status, timeline (`order_status_history`), delivery details, cancel while allowed.
- **Crop calendar**: 3 seeded crops (Cotton, Tomato, Wheat) with growth stages; each stage lists problems, each problem lists recommended solutions with "Add to cart" links; farmers can add/remove their own crops.
- **Support**: raise a query (subject + description), view thread & resolution note; request consultancy (call / field visit / office visit), track status; notifications screen with unread badge.

### Mobile app — Channel Partner role
- **Dashboard**: sales, commissions, orders, mapped/active/idle farmers, inactive accounts, attendance panel, today's visits, idle-farmer follow-up list, village-wise performance, crop-wise farmer counts, monthly orders & sales chart.
- **Farmers**: search list with idle/inactive flags; farmer detail with crop plan, orders, queries; **Register farmer** form.
- **Orders**: all orders in the Channel Partner's villages grouped by status; detail screen offers only the next legal statuses (e.g. accept/reject, hold, process, ready, out for delivery, deliver, payment pending → confirmed), with note field. Channel Partners can also place orders on a farmer's behalf: open a farmer from **Farmers → New order**, then shop the catalogue, cart and COD checkout for that farmer.
- **Inventory**: stock levels for the catalogue with adjust dialog (`received`, `damaged`, `adjustment`).
- **Commissions**: summary (earned, approved, received, pending), ledger by period, rules that apply.
- **Attendance**: check-in / check-out with timestamps and monthly summary.
- **Visits**: read-only timetable for the Channel Partner's assigned villages (including today's visits on the dashboard), with reports filed by the assigned agronomist; the Channel Partner cannot complete or submit reports. *(Agronomists complete visits and file reports from the Visits tab in the same mobile app.)*
- **Queries / Consultations / Notifications**: answer and resolve queries for farmers in their villages; view consultation requests for their villages (read-only — admins/agronomists manage status); notifications.

### Mobile app — Agronomist role
- **Dashboard**: today's village (1 village/day rotation across up to 6 assigned villages), open queries, farmers covered, orders in villages, visits done/planned, attendance, commission summary, village & Channel Partner list, calendar quick links.
- **Visits**: full timetable with auto-generation of the next N days (1 village/day, never more than 6 villages per agronomist), complete visit + report.
- **Farmers**: directory of farmers in the agronomist's villages with crop plans, order history and registration of new farmers.
- **Queries**: open/in-progress/resolved tabs, start and resolve with a resolution note (≥ 5 characters).
- **Consultations**: assign/update status for farmers in their villages or assigned to them.
- **Orders / Market / Cart / Checkout / Commissions / Attendance / Profile / Notifications**: order visibility for their villages, advisory ordering, commission ledger, attendance and profile.

### Admin console
- **Auth**: email/password login against Supabase Auth; empty form with no pre-filled credentials.
- **Dashboard**: KPIs, revenue trend, orders by source and status, top products, idle farmers, recent orders, quick links (deep links to orders).
- **Orders**: TanStack Table with status/source/search filters, pagination, detail dialog with customer, items, bill, history and legal next actions; payment collection recorded on `payment_pending` → `payment_confirmed`; deep-link `?order=`.
- **Inventory**: stock status per variant, low/out-of-stock badges, adjust dialog, ledger history.
- **Farmers / Users / Villages**: create/edit/deactivate users, reset-friendly forms, village CRUD with Channel Partner & agronomist mappings (agronomist capped at 6 villages), farmer profiles with crops and orders.
- **Commissions**: rule builder with scope resolution (product > category > global), role, rate type (%), fixed per unit, effective dates, priority; ledger with approve/receive settlement actions.
- **Attendance / Visits / Queries / Consultations**: registers, timetable generation, visit reports with photos, query & consultation handling.
- **Products / Crop Content**: full catalog CRUD with variants/packs, image management, crop/problem tags; crop calendars with stages → problems → solutions.
- **Reports**: 8 reports (Farmer, Order, Sales by product, Channel Partner performance, Agronomist performance, Field activity, Inventory, Commission) with date range selection and CSV download.

---

## Business rules

- **Order numbers**: `AGRI-YYYYMMDD-XXXX`, sequential per day.
- **Order sources**: `farmer`, `channel_partner`, `agronomist` (staff can order for a farmer).
- **Order statuses**: `new`, `under_review`, `on_hold`, `accepted`, `processing`, `ready_for_delivery`, `out_for_delivery`, `delivered`, `payment_pending`, `payment_confirmed`, `rejected`, `cancelled`. Only transitions defined in `ORDER_TRANSITIONS` are allowed; staff transitions are additionally authorized by scope (Channel Partner owns order, agronomist covers village, admin any).
- **COD only**: no payment gateway. `payment_status` is `pending` → `collected` when the order reaches `delivered`, `payment_pending` (for the pending-cash step) and `payment_confirmed`.
- **Discount**: 5% off subtotal when subtotal ≥ ₹5,000 (`DISCOUNT_THRESHOLD`, `DISCOUNT_RATE`).
- **Stock lifecycle**: placing an order checks available quantity (blocks over-selling), reserves stock (`available −= qty`, `reserved += qty`, ledger `reserved`); finalisation (`delivered`/`payment_pending`/`payment_confirmed`) deducts reserved stock (ledger `deducted`); cancelling or rejecting releases it (`reserved −= qty`, `available += qty`, ledger `released`). Receipts, damage and adjustments affect available stock.
- **Commissions**: generated once per delivered order item per beneficiary role, using `calculate_commission` (idempotent on order item + profile + role). Rules resolve **product-specific → category → global** (priority/effective dates); percentage is `round2(line_total × rate / 100)`, fixed is `rate × qty`. Channel Partner beneficiary = order's Channel Partner, agronomist beneficiary = agronomist mapped to the order's village. Entries flow `pending → approved → received` via `set_commission_status`. The status change is saved first, so commission entries are created on the same delivery call; the `payment_pending → payment_confirmed` step re-runs the idempotent calculation without deducting stock twice.
- **Channel Partner auto-mapping**: a farmer's Channel Partner comes from the village's `assigned_channel_partner_id`; registration never asks for it.
- **Idle farmers**: active farmers in a Channel Partner's villages who have never purchased (or have no orders this season) are surfaced on the Channel Partner dashboard.
- **Attendance**: staff check in once per day and check out once; same-day only.
- **Visits**: an agronomist can cover at most 6 villages; the timetable generator cycles one village per day; visits have planned/completed/missed/cancelled states and completed visits can carry a report (completed only by the assigned agronomist or admin). Channel partners see the timetable for their villages as read-only.
- **Queries**: farmers create; Channel Partner/agronomist/admin staff covering the farmer's village can start (idempotent) and resolve with a note ≥ 5 characters. Farmers can read and create for themselves only.
- **Consultations**: created by farmers, visible to the farmer, assigned agronomist, and staff covering the village; status managed by admin/agronomist (auto-assigns an agronomist for the village if possible).
- **Notifications**: generated on order placement, status changes, query resolution, commission settlement and visit scheduling, with read/unread state.

---

## Architecture

### Typed API contract (single source of truth)

```
packages/supabase/src/
├── index.ts               Package public API (what apps import from @agriconnect/supabase)
├── SupabaseApi.ts         AgriApi interface + composition root wiring module services
├── SupabaseClient.ts      Env validation + typed lazy Supabase client
├── SupabaseHelpers.ts     Shared DB helpers (unwrap, maybe, edge invoke, reference reads)
├── DatabaseTypes.ts       Single Supabase schema type (tables, views, RPCs, enums)
└── modules/
    ├── index.ts           Barrel: contracts + service factories (+ repos injected across modules)
    └── <module>/          <module>.contract.ts + .repository.ts + .service.ts
```

- Apps call `getApi()` and type-check against `AgriApi`, which is implemented once over Supabase.
- `packages/shared` holds the shared types (`OrderStatus`, view models such as `AdminDashboard`, `ReportResult`, `CropCalendar*`), constants, Zod schemas and date/currency utilities — used identically on mobile and web.
- `packages/mobile-ui` centralises theme tokens (deep green `#1B7F4B`, cream background, white cards), UI primitives, React Query hooks, Zustand stores (auth, cart, toast) and the shared role screens, so the single mobile app stays thin and visually consistent.
- Admin uses Tailwind CSS v4, shadcn-style UI primitives, TanStack Table v8, Recharts, React Hook Form + Zod and Sonner toasts. All pages render client-side with loading skeletons, empty and error states.

### Theme

Deep green `#1B7F4B` primary, cream page background, white cards, subtle borders, pill badges, tabular numerics in tables, branded agriculture iconography (Ionicons on mobile, Lucide on admin). Product and brand imagery uses remote Unsplash URLs.

---

## Running against a real Supabase project

This workspace is connected to the hosted project **`gjvesjpqkvffxsuqovkd`** (`https://gjvesjpqkvffxsuqovkd.supabase.co`). The auth Edge Function was renamed from `farmer-auth` to `mobile-auth` in this branch, and the latest migrations (including `20261222000000_harden_profile_role_assignment.sql`) still need to be pushed to the hosted project; apply migrations and deploy `mobile-auth` as shown below before using the new mobile auth actions. The steps below document how it is set up and how to reproduce it on another project.

A fresh Supabase project starts with an **empty business database** — only the bootstrapped admin exists until you create villages, catalog and staff from the admin console (or load a sample dataset, as done for the hosted project below).

### 1. Apply migrations

Hosted Postgres direct hostnames may resolve IPv6-only on some networks; use the **Session pooler** connection string (URL-encode the DB password):

```bash
npx supabase login
npx supabase db push --yes \
  --remote "postgresql://postgres.<project-ref>:<url-encoded-db-password>@aws-1-<region>.pooler.supabase.com:5432/postgres"
```

All 10 migrations are in `supabase/migrations/` (`schema`, `functions`, `rls`, `views`, `storage`, `auth_functions_support`, `secure_register_farmer`, `fix_delivery_commission`, `perf_indexes_and_view`, `harden_profile_role_assignment`).

### 2. Deploy the Edge Functions

Auth operations that need the service role run in Edge Functions; the service-role key never reaches client apps:

| Function | JWT verification | Actions |
| --- | --- | --- |
| `mobile-auth` | **Disabled** (public) | `lookupPhone` phone, `verifyPhoneOtp` mock OTP and mint a session, `registerMobileAccount` self-registration for Farmer / Agronomist / Channel Partner (confirmed email+password Auth user + profile, plus farmer/crops for farmers), `registerFarmerByStaff` staff-assisted farmer registration (validates caller JWT + role/village scope) |
| `admin-users` | **Enabled** (caller must be an active admin) | `create` staff Auth user + profile + agronomist village links/timetable + welcome notification; `update` profile basics and keeps Auth email/phone in sync |

```bash
npx supabase functions deploy mobile-auth --no-verify-jwt --use-api --yes \
  --remote=gjvesjpqkvffxsuqovkd
npx supabase functions deploy admin-users --use-api --yes \
  --remote=gjvesjpqkvffxsuqovkd
```

- `--use-api` bundles/uploads through the API, so **no Docker or Deno install is required**.
- `--no-verify-jwt` must be used **only** for `mobile-auth`; keep JWT verification on for `admin-users`.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by the hosted runtime. No manual function secrets are needed.
- `register_farmer` RPC execute was revoked from `public`, `anon` and `authenticated`; only the `mobile-auth` function's service role can call it.

### 3. Bootstrap the first admin

1. In **Supabase Dashboard → Authentication → Users → Add user**, create a confirmed email + password account. The `on_auth_user_created` trigger creates a matching `public.profiles` row (default role `farmer`).
2. Promote it from the SQL editor (runs as `postgres`, so the profile guard does not block it):

   ```sql
   update public.profiles
   set role = 'admin',
       full_name = 'Your Name',
       phone = '98XXXXXXXX',   -- unique 10-digit Indian mobile number
       is_active = true
   where email = 'you@example.com';
   ```

3. Sign in at `/login` on the admin console. Create villages, products, crop content and staff accounts (Team & users → Add staff user). Staff accounts created here can sign in immediately with the email + password you set.

### 4. Configure environment

Add the project URL and **publishable (or legacy anon) key** — never the service-role key or DB password:

```bash
# apps/admin/.env.local
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>

# apps/mobile/.env
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
```

Env files are gitignored; only `.env.example` templates are committed. For hosted `gjvesjpqkvffxsuqovkd`, these local files are already filled in.

### 5. Auth behaviour

- **Mobile / admin**: `supabase.auth.signInWithPassword` with email (or mobile number, resolved via `mobile-auth` `lookupPhone`) + password, followed by an own-profile check and active-account check. Admin accounts are guided to the admin web console instead of the mobile app.
- **Staff provisioning**: `admin-users` creates a pre-confirmed Auth user with `admin.createUser({ email_confirm: true })`, inserts the profile and (for agronomists) village links + visit timetable, and sends a welcome notification.
- **Mobile self-registration**: the unified Register screen posts to `mobile-auth` `registerMobileAccount` with role, name, phone, email and password. Farmer registration also requires village/address/pincode and optionally crops; the function creates a confirmed Auth user, calls `register_farmer` with the service role, stores crops and signs the farmer in. Agronomist and Channel Partner registration creates an active basic profile and signs the user in; the branch admin assigns villages afterwards.
- **Mobile OTP**: `mobile-auth` `verifyPhoneOtp` accepts the mock code **`123456`** for mobile roles, then mints a real Supabase session via `generateLink` + `verifyOtp`. No SMS is sent. Admin accounts are refused and unknown numbers continue to Register.
- **Staff-assisted registration**: `mobile-auth` `registerFarmerByStaff` validates the caller's JWT, role and village scope (Channel Partner must own the village; agronomist must cover it), creates a synthetic login `<phone>@otp.agriconnect.demo` and the farmer/profile/crop rows. The farmer can then log in with mobile + OTP.
- **Direct Supabase Auth sign-ups**: the `handle_new_user` trigger always creates a `farmer` profile and ignores `raw_user_meta_data.role`; privileged/staff roles are assigned only by the service-role Edge Functions. Authenticated clients cannot directly insert profile rows (`profiles_insert_admin` is admin-only).
- **Email confirmation**: Edge Functions always create users pre-confirmed. Also consider turning off **Authentication → Providers → Email → Confirm email** in the Dashboard if accounts are ever created from the Dashboard, so no confirmation email is required.

### 6. Storage

Migration `0005_storage.sql` creates three buckets with RLS policies:

| Bucket | Public | Limit | Used for |
| --- | --- | --- | --- |
| `product-images` | yes | 5 MB | Product/variant images (admin uploads) |
| `avatars` | yes | 2 MB | Profile photos |
| `visit-photos` | no | 5 MB | Visit report photos (served via signed URLs) |

Allowed MIME types: `image/png`, `image/jpeg`, `image/webp`.

### Security notes

- **Mock OTP `123456` is not secure.** Anyone who knows a mobile-role account's mobile number can sign in as that account through the OTP tab. Replace `mobile-auth`'s OTP verify step with a real SMS provider (e.g. Twilio/MSG91 via a Supabase Edge Function) before production. The rest of the auth/session flow is already real Supabase Auth.
- **Never commit DB passwords, service-role keys or admin passwords.** Use the publishable/anon key in apps; service-role stays only in Edge Functions.
- If a DB password is ever pasted into chat/logs, rotate it in **Project Settings → Database**.
- **Rotate any credential that has ever been shared in chat, logs, screenshots or an issue.** This repository and README contain no passwords, DB URLs or service-role keys; only `.env.example` templates are committed. The hosted project is intended to be used with your own rotated DB password, admin password and Edge Function secrets.

---

## Hardening fixes & end-to-end QA

The full monorepo was exercised end-to-end against the hosted Supabase project on the farmer, Channel Partner, agronomist and admin apps. The following bugs were found during that pass and fixed:

| # | Bug found | Fix |
| --- | --- | --- |
| 1 | **No commissions on delivery**: `update_order_status` ran `calculate_commission` before updating the order row, and `calculate_commission` only accepts orders already in `delivered` / `payment_pending` / `payment_confirmed`, so delivering an order deducted stock but created **zero** ledger entries. A follow-up `payment_pending → payment_confirmed` call could also deduct reserved stock a second time. | New migration `supabase/migrations/20261220000000_fix_delivery_commission.sql` replaces `update_order_status`: the status/payment row is persisted **before** stock deduction and commission calculation, and stock is only deducted once on the first finalisation transition. `calculate_commission` stays idempotent (unique order item + profile + role). Verified: a delivered ₹700 order created ₹35 Channel Partner + ₹35 Agronomist entries, a ₹1,350 order created ₹67.50 + ₹67.50, and `payment_pending → payment_confirmed` produced no duplicate ledger or stock movement. |
| 2 | **Mobile root-stack crash on direct navigation**: screens outside the tab group (Queries, Consultations, Notifications, Cart, Checkout, EditProfile, Orders, etc.) threw `useProfile must be used inside RoleGate` because only tab layouts were wrapped in `RoleGate`. | The unified `apps/mobile/src/app/_layout.tsx` wraps every non-auth stack screen and role group in `RoleGate` with the allowed role list. Direct URLs and deep links now render for the signed-in role. |
| 3 | **Channel Partner visits were wrong**: `/visits` showed an empty timetable (it filtered schedules by the Channel Partner's own profile id instead of their villages) while the Channel Partner dashboard offered a "Complete visit & add report" button for the agronomist's visit, which then failed with "This visit is not assigned to you". | `StaffVisitsScreen` now loads schedules and reports for the Channel Partner's mapped village IDs as a read-only list; the Channel Partner dashboard shows today's visits without a completion action; `/visit/[id]` shows a clear "Not available — visits are completed by the assigned agronomist" state for Channel Partners. Agronomists keep their full timetable, generation and report flows. |
| 4 | **Admin Team & users**: duplicate React key `'none'` in the role/village selects and stale form state when re-opening the create-staff dialog. | Keys normalised to non-colliding values; create dialog state resets on open/close. |
| 5 | **Admin Products / Inventory dialogs**: "Packs" and variant edit dialogs could show the previously opened product's snapshot because the active object was captured at click time; the inventory adjustment dialog had a similar stale key. | Dialogs now derive packs/variants live from `packsForId` / the current row, and the inventory dialog keys off `adjusting?.variant_id`. |
| 6 | **Auth leakage**: login/register screens pre-filled sample emails/passwords and showed sample hints while connected to the hosted project; privileged `register_farmer` RPC was callable by `anon`/`authenticated`. | Login screens start empty while keeping the OTP tab. Staff auth provisioning moved to JWT-verified `admin-users` and public mobile auth to `mobile-auth`; `register_farmer` execute revoked from `public`/`anon`/`authenticated`. |

**Verified flows (hosted project, clean database):**

- **Admin console** — password login; dashboard KPIs/charts from live data; villages create/edit/disable validation; team & users (create staff via `admin-users`, edit, deactivate, village coverage, agronomist 6-village cap); products/categories/brands CRUD, multiple pack sizes, opening stock ledger and stock adjustments; crop content (crop → stage → problem → solution → linked product & dose); commission rules (global/category/product scope); orders table, filters, search, pagination and detail dialog with timeline; farmers directory and detail; attendance register; visits timetable, auto-generation and report viewer; farmer queries viewer; consultations status management; commission ledger approve → receive settlement; all 8 reports with date ranges and CSV export.
- **Admin production build** — `pnpm build:admin` followed by `next start`: login, dashboard, all pages, packs/edit dialogs and users page load with an empty browser console (no hydration errors, no duplicate-key warnings).
- **Mobile app — Farmer role** — OTP self-registration with village/pincode auto-fill and crop selection (created confirmed Supabase Auth user + profile/farmer/crop rows and signed in), sign-out, email + password login, live dashboard, market search/categories/stock filter, product detail, cart, checkout, COD order placement, order list/detail, **cancel order with reason** (reserved stock released, `released` ledger entry, no commission), crop calendar add-to-cart, submit query, book consultation, edit profile, notifications mark-all-read.
- **Mobile app — Channel Partner role** — password login, live dashboard (sales, farmers, idle list, attendance, today's visits, charts), farmers directory/detail, **register farmer** (created synthetic `<phone>@otp.agriconnect.demo` login + farmer, and the farmer then signed in with mobile + OTP `123456`), place an order **on behalf of a farmer** through market → cart → checkout (source `channel_partner`), full order lifecycle accept → processing → ready for delivery → out for delivery → delivered/payment pending → payment confirmed, verifying reserved/deducted stock ledger, farmer notifications and commission entries; queries inbox (start + resolve as Channel Partner, farmer notified), read-only consultations, read-only village visits, commissions ledger, attendance check-in/check-out, notifications, profile.
- **Mobile app — Agronomist role** — password login, live dashboard (villages, farmers covered, open queries, visit plan), auto-generate next 14 days (one village per day, no duplicates), complete visit with report (farmers contacted, registrations, orders, products discussed, feedback, issues), queries inbox start → resolve, consultations accept/schedule → complete, farmers directory, commissions ledger, attendance check-in/check-out, notifications, profile and orders-for-village view.
- **Data hygiene** — after QA, all test records and non-admin Auth users were removed, leaving the hosted database in admin-only empty state. Later, at the owner's request, a **production-adapted sample dataset** was loaded into the hosted project while preserving the original admin (see next section).

> **Hosted Dashboard checklist (manual steps that cannot be done from code):**
> 1. **Authentication → Providers → Email → Confirm email** — turn OFF if you create users from the Dashboard or want immediate email sign-in without confirmation links (Edge Functions already create users pre-confirmed).
> 2. **Project Settings → Database** and **Authentication → Users** — rotate the DB password and the bootstrapped admin password if they were ever shared in chat.
> 3. Never apply any sample/seed dataset to the production database without reviewing it first.

---

## Sample data on the hosted project

The hosted project **`gjvesjpqkvffxsuqovkd`** is currently populated with a sample dataset so the mobile app and admin console have live records to work with. The original bootstrapped admin account was preserved, and the sample accounts use separate non-public passwords that are not stored in this repository.

| Area | Seeded records |
| --- | --- |
| Locations | 12 villages across Nashik (Niphad, Dindori) and Pune (Shirur, Junnar) districts, with 6 villages assigned to the agronomist |
| Staff | 2 Channel Partners (Rajesh Patil, Sunita Deshmukh) and 1 agronomist (Dr. Anil Kulkarni); the existing admin (Kishor Patel) is unchanged |
| Farmers | 8 farmer profiles with village/Channel Partner mapping and 15 crop-season rows; one (Ganesh Bhosale) is intentionally inactive for testing deactivation |
| Catalog | 10 categories, 8 brands, 20 products, 34 pack sizes, 34 inventory rows with opening/adjustment stock ledger (138 entries), product-crop/pest/disease tags |
| Crop calendars | 3 crops (Cotton, Tomato, Wheat) with 12 stages, 23 problems and 36 linked solutions |
| Operations | 28 orders across every source (`farmer`, `channel_partner`, `agronomist`) and all statuses, 60 order items, 155 status-history rows, 6 commission rules and 79 commission ledger entries |
| Field & support | 23 attendance rows, 26 visit schedules (with 11 reports), 6 farmer queries, 5 consultations and 29 notifications |

**Signing in to the hosted sample data:**

- **Admin console** — sign in with the bootstrapped admin email and password (kept out of the repo).
- **Mobile app — Channel Partner & Agronomist roles** — sign in with the staff email **or** the registered 10-digit mobile and the sample staff password shared with the project owner. Both resolve to the same Supabase Auth account.
- **Mobile app — Farmer role** — sign in on the **Mobile OTP** tab with any seeded farmer mobile (e.g. `9830000001` Ramesh Shinde) and the fixed mock OTP `123456`, or use email/mobile + the sample password. Ganesh Bhosale (`9830000004`) is intentionally inactive and should show the deactivated-account message.
- **Cleanup before go-live** — remove the sample non-admin Auth users and their business rows (or truncate the business tables while keeping the admin profile/Auth user), then replace the sample passwords and the mock OTP flow.

---

## Database reference

`supabase/migrations/`:

| File | Contents |
| --- | --- |
| `0001_schema.sql` | 29 tables: `profiles`, `villages`, `agronomist_villages`, `farmers`, `farmer_crops`, `categories`, `brands`, `products`, `product_variants`, `product_crops`, `product_pests`, `product_diseases`, `inventory`, `stock_ledger`, `orders`, `order_items`, `order_status_history`, `commission_rules`, `commission_ledger`, `attendance`, `visit_schedules`, `visit_reports`, `crops`, `crop_stages`, `crop_problems`, `crop_solutions`, `queries`, `consultations`, `notifications` — keys, constraints, indexes, check constraints |
| `0002_functions.sql` | Helpers + RPCs: `place_order`, `update_order_status`, `mark_attendance_in`, `mark_attendance_out`, `resolve_query`, `calculate_commission`, `generate_visit_timetable`, `register_farmer`, `set_commission_status`, plus triggers (`handle_new_user`, `touch_updated_at`, `guard_profile_update`, `order_transition_allowed`, `notify`) |
| `0003_rls.sql` | Row Level Security enabled on every table, 63 policies (verified on hosted DB) |
| `0004_views.sql` | `farmer_summary`, `order_summary`, `sales_by_product`, `cp_performance`, `agronomist_performance`, `inventory_status`, `commission_summary`, `attendance_summary`, `visit_summary` |
| `0005_storage.sql` | Storage buckets `avatars`, `product-images`, `visit-photos` and policies |
| `auth_functions_support.sql` | `handle_new_user()` skips profile creation when Edge Functions pass `skip_profile: true`; direct sign-ups create the profile through the trigger |
| `secure_register_farmer.sql` | Revokes direct `register_farmer` execute from `public`/`anon`/`authenticated`; only `service_role` (used by `mobile-auth`) can call it |
| `20261220000000_fix_delivery_commission.sql` | Replaces `update_order_status` so the new order status is persisted **before** `calculate_commission` runs on delivery finalisation, and so `payment_pending → payment_confirmed` does not deduct stock twice |
| `20261221000000_perf_indexes_and_view.sql` | Extends `inventory_status` with `inventory_id` and `image_url`, keeps `visit_summary` role/village enrichment semantics, and adds targeted indexes for newest-first queries, consultations, visit schedules and village order rollups |
| `20261222000000_harden_profile_role_assignment.sql` | Direct Supabase Auth sign-ups always create a `farmer` profile (ignoring client-supplied role metadata); direct profile inserts are restricted to active branch admins |

---

## Scripts

Run from the repository root (prefix `PATH` if pnpm is not on PATH):

| Command | Description |
| --- | --- |
| `pnpm install` | Install all workspace dependencies |
| `pnpm dev` (or `npm run dev`) | Start **all** apps in parallel: admin on :3000 and the AgriConnect mobile app on :8081 |
| `pnpm dev:admin` | Next.js admin dev server on :3000 |
| `pnpm dev:mobile` | Start the Expo mobile dev server on :8081 |
| `pnpm typecheck` | Typecheck all packages and apps (strict) |
| `pnpm test` | Run lightweight Supabase helper/query/report tests |
| `pnpm db:types` | Generate Supabase types into `packages/supabase/src/database.generated.ts` (uses `SUPABASE_DB_URL`, `SUPABASE_PROJECT_ID` or local stack) |
| `pnpm build:admin` | Production build of the admin console |
| `pnpm build` | Turbo build across workspaces |
| `pnpm --filter @agriconnect/admin start` | Serve the production admin build on :3000 |
| `cd apps/mobile && npx expo export --platform web` | Static web export of the mobile app |

---

## Known limitations & out of scope

- **OTP is fixed (`123456`)**: mobile OTP login works against Supabase Auth sessions, but no SMS is sent and knowledge of a phone number is enough to sign in. Integrate an SMS provider before production.
- **No local Supabase stack is required**: migrations are pushed to the hosted project with `supabase db push --remote <session-pooler-url>` and Edge Functions deploy with `--use-api` (no Docker/Deno needed).
- **Out of scope by design**: real payment gateway (COD only), AI disease detection, IoT sensors, weather/mandi/government APIs, ERP integrations, offline sync, Redis, real push notifications (in-app notifications are stored and displayed), and real SMS OTP delivery.
- Third-party imagery (Unsplash) and generated avatars require network access; placeholders appear if requests fail.
- Notifications badge counts refresh on screen focus/pull-to-refresh rather than through realtime websockets.
- The hosted project's **Confirm email** toggle and credential rotation are manual Supabase Dashboard steps — see the checklist in "Hardening fixes & end-to-end QA" above.
