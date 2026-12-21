# 🌱 AgriConnect

**Farmers Digital Marketplace & Agriculture Management Platform** — a production-quality demo monorepo that connects farmers, channel partners, agronomists and administrators across the full crop-input lifecycle: ordering, COD delivery, stock reservation, commissions, field visits, crop calendars and advisory support.

Built with **Expo SDK 58 (React Native + Expo Router)**, **Next.js 16**, **Supabase (Postgres + RLS + RPCs + Storage)**, **Turborepo** and **pnpm workspaces**, all in strict TypeScript.

> **Runs two ways from the same codebase.** With no Supabase config, every app boots into a built-in **demo mode** with a seeded, in-memory data engine that mirrors the SQL business logic. Add your Supabase URL + publishable/anon key and set `*_DEMO_MODE=false` to run on real **Supabase Auth + Postgres + RLS + Storage + Edge Functions** with no demo data or demo credentials in the UI. The hosted project already wired to this workspace is `gjvesjpqkvffxsuqovkd`.

---

## Table of contents

1. [What's inside](#whats-inside)
2. [Quick start](#quick-start)
3. [Demo mode vs. Supabase mode](#demo-mode-vs-supabase-mode)
4. [Demo accounts](#demo-accounts)
5. [Feature tour](#feature-tour)
6. [Business rules](#business-rules)
7. [Architecture](#architecture)
8. [Running against a real Supabase project](#running-against-a-real-supabase-project)
9. [Hardening fixes & end-to-end QA (real Supabase mode)](#hardening-fixes--end-to-end-qa-real-supabase-mode)
10. [Sample data on the hosted project](#sample-data-on-the-hosted-project)
11. [Database reference](#database-reference)
12. [Scripts](#scripts)
13. [Known limitations & out of scope](#known-limitations--out-of-scope)

---

## What's inside

```
agriconnect/
├── apps/
│   ├── farmer/            Expo app  — marketplace, cart/checkout, orders, crop calendar, queries, consultations
│   ├── channel-partner/   Expo app  — village dashboard, farmer mapping, orders, stock, attendance, visits, commissions
│   ├── agronomist/        Expo app  — 6-village dashboard, visits & reports, queries, farmers, calendar, commissions
│   └── admin/             Next.js web console — 14 operational pages, charts, tables, CSV exports
├── packages/
│   ├── shared/            Domain types, constants, Zod v4 schemas, utilities, seed dataset
│   ├── supabase/          Typed `AgriApi` contract + demo engine + Supabase adapter
│   └── mobile-ui/         Shared Expo UI kit, theme, stores, query hooks, staff screens
├── supabase/
│   ├── migrations/        8 migrations: schema, RPCs/triggers, RLS, views, storage, auth-function support, RPC lockdown, delivery-commission fix
│   ├── functions/         Deno Edge Functions: farmer-auth (public OTP/registration) and admin-users (admin-only provisioning)
│   └── seed.sql           Demo dataset for demo mode/local only — never apply to a real project
├── .env.example           Env template
├── turbo.json
└── pnpm-workspace.yaml
```

### Mobile apps (Expo + Expo Router)

| App | Highlights |
| --- | --- |
| **Farmer** | OTP or password login, self-registration with auto-mapped channel partner, home dashboard, marketplace with category/search filters, product detail with pack sizes, cart with 5% discount progress, checkout (COD), orders with live timeline & cancel, crop calendar (crop → stage → problem → solution → add to cart), ask questions, book consultations, notifications, profile editing |
| **Channel Partner** | Password login, village dashboard (sales, pending deliveries, idle farmers, attendance, today's visits, charts), farmer list & detail (register new farmers), orders with allowed next-status actions, inventory view with stock adjustments, commission ledger & rules, attendance check-in/out, visit schedule & report submission, queries, consultations, notifications |
| **Agronomist** | Password login, dashboard for up to 6 villages (1 village/day rotation), visit timetable auto-generation, visit completion with reports & photos, farmer directory & crop plans, query resolution, consultation management, attendance, commissions, crop calendar, notifications |

### Admin console (Next.js 16)

Sidebar pages: **Dashboard** (KPIs, revenue trend, orders by source/status, top products, idle farmers), **Orders** (filters, detail dialog, status transitions, COD tracking, deep links `/orders?order=…`), **Inventory** (stock health, adjustments, ledger), **Farmers** (profile, crops, order history), **Commissions** (rules CRUD, ledger, approve/receive settlements), **Team & Users** (create/edit/deactivate staff & farmers, village assignment), **Villages** (CRUD, agronomist & CP mapping), **Attendance**, **Field Visits** (schedule + timetable generation + reports), **Farmer Queries**, **Consultations**, **Products** (catalog, variants/packs, images, crop tagging), **Crop Content** (crops → stages → problems → solutions), **Reports** (8 reports — Farmer, Order, Sales by product, Channel Partner performance, Agronomist performance, Field activity, Inventory and Commission — with date ranges and CSV export).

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

### 2. Run all apps

```bash
npm run dev        # pnpm dev also works
```

Turbo starts the Next.js admin console and all three Expo dev servers in parallel:

| App | URL | Also |
| --- | --- | --- |
| Admin console | http://localhost:3000 | redirects to `/login` |
| Farmer | http://localhost:8081 | QR code for Expo Go · press `w` for web, `i` for iOS, `a` for Android |
| Channel partner | http://localhost:8082 | same Expo shortcuts |
| Agronomist | http://localhost:8083 | same Expo shortcuts |

Every Expo port serves the **web build of that app** as well as the native bundle, so you can open the URLs directly in a browser or scan the QR code with **Expo Go**. Stop everything with `Ctrl+C`.

### 3. Run apps individually (optional)

```bash
pnpm dev:admin            # admin only → http://localhost:3000
pnpm dev:farmer           # farmer only → http://localhost:8081
pnpm dev:cp               # channel partner only → http://localhost:8082
pnpm dev:agronomist       # agronomist only → http://localhost:8083
```

Expo prints a QR code for **Expo Go** on a physical device and keyboard shortcuts for simulators — press `w` for browser, `i` for iOS Simulator, `a` for Android Emulator. Each app runs on its own port (8081/8082/8083) so all three can run side by side.

> No `.env` is required for demo mode. If you want an explicit config, copy `apps/<app>/.env.example` to `.env` (Expo) or `.env.local` (Next.js).

### 4. Verify

```bash
pnpm typecheck            # typechecks all 8 workspace projects
pnpm build:admin          # production build of the admin console
```

---

## Demo mode vs. Supabase mode

The backend adapter in `packages/supabase` decides the mode once at startup:

| Condition | Mode |
| --- | --- |
| No `SUPABASE_URL`/`ANON_KEY`, or placeholders (`YOUR-…`) | **Demo mode** |
| `*_DEMO_MODE=true` | **Demo mode** (even if URL/key are present) |
| URL + anon key present and `*_DEMO_MODE` not `true`/`false` | **Supabase mode** |
| `*_DEMO_MODE=false` | **Supabase mode** (throws a clear error if URL/key are missing) |

Env vars: `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` / `EXPO_PUBLIC_DEMO_MODE` for the Expo apps, `NEXT_PUBLIC_*` for admin.

### What demo mode does

- Implements the identical typed `AgriApi` contract as the Supabase adapter: auth, catalog, cart/order placement, order transitions, inventory, commissions, attendance, visits, queries, consultations, notifications, admin CRUD and reports.
- Ships with the seed dataset from `packages/shared/src/demo-data.ts` (also mirrored into `supabase/seed.sql`): 1 state, 2 districts, 4 talukas, 12 villages, 12 users (1 admin, 2 channel partners, 1 agronomist, 8 farmers), 10 categories, 8 brands, 20 products / 34 packs, 3 crop calendars, 28 orders across every source and status, commission rules & ledger entries, attendance, visits & reports, queries, consultations and notifications.
- Enforces the same permission and business rules as the SQL functions: CP/agronomist scoping to their villages, farmer-only self-service, stock reservation/release/deduction, commission generation counts, allowed order status transitions.

### State persistence in demo mode

| Surface | Behaviour |
| --- | --- |
| **Admin web** | State (including the signed-in session) is persisted to browser `localStorage` under `agriconnect:admin:demo:v1`. Edits and login survive reloads in the same browser. **Reset demo** in the sidebar restores the seed and signs you out. |
| **Mobile apps** | State lives in the app process only. Edits made in one mobile app are **not** visible in another app or in the admin console (each has its own seed instance). Reloading resets mobile state to the seed. |

This is intentional: real multi-user consistency requires Supabase mode. Use the apps to exercise flows end-to-end within their own workspace, or connect a Supabase project (below) for shared state.

### Login behaviour

**Demo mode** (`*_DEMO_MODE=true` or no Supabase config) — seeded data + mock auth:

- **Farmers** log in with a 10-digit mobile number and OTP **`123456`** (any number, mock OTP) or with email/phone + password `Demo@123`. An unrecognised mobile number in OTP mode routes to **Register** with the phone pre-filled.
- **Channel partners / agronomists** sign in with email/phone + password.
- **Admin** signs in with email + password.
- Seeded passwords: `Admin@123` for the admin, `Demo@123` for everyone else.
- Demo credential hints, pre-filled values and "demo" badges are shown.

**Real Supabase mode** (`*_DEMO_MODE=false` + URL/key) — live project, no demo records:

- All demo credential hints, pre-fills, demo badges and press cards are hidden; login screens start empty.
- **Admin** signs in with email + password using the bootstrapped Supabase Auth admin account.
- **Staff** sign in with the email (or mobile number) and password set when an admin created them in **Team & users**. Accounts are provisioned in Supabase Auth by the `admin-users` Edge Function.
- **Farmers** can use **email + password** (self-registration requires both in real mode) or the **Mobile OTP** tab. The OTP flow calls `farmer-auth` (`lookup` → `verify`); the code remains the mock **`123456`** — no SMS is sent. An unknown number goes to registration, which creates a confirmed Supabase Auth user plus the farmer/profile rows.
- Farmers registered by staff get a synthetic login email `<phone>@otp.agriconnect.demo` so they can always sign in with mobile + OTP.
- Hosted **Confirm email**: Edge Functions create users pre-confirmed (`email_confirm: true`), but turn off **Authentication → Providers → Email → Confirm email** in the Supabase Dashboard if you create accounts from the Dashboard or want email sign-up without confirmation links.

---

## Demo accounts

> These accounts belong to **demo mode** (and the local `supabase/seed.sql`), which uses public demo passwords. The hosted real project currently carries a **sample dataset** with separate non-public credentials ([Sample data on the hosted project](#sample-data-on-the-hosted-project)); real-mode login screens still hide all demo pre-fills, hints and badges.

### Staff

| Role | Name | Email | Phone | Password |
| --- | --- | --- | --- | --- |
| Admin | AgriConnect Admin | `admin@agriconnect.demo` | `9800000000` | `Admin@123` |
| Channel Partner (Nashik — villages v01–v06) | Rajesh Patil | `rajesh.cp@agriconnect.demo` | `9810000001` | `Demo@123` |
| Channel Partner (Pune — villages v07–v12) | Sunita Deshmukh | `sunita.cp@agriconnect.demo` | `9810000002` | `Demo@123` |
| Agronomist (6 villages: Pimpalgaon, Ugaon, Vinchur, Shirur, Ranjangaon, Koregaon Bhima) | Dr. Anil Kulkarni | `anil.agro@agriconnect.demo` | `9820000001` | `Demo@123` |

Each login screen pre-fills these credentials with a **Use** button **only in demo mode**; real mode renders empty forms.

### Farmers

| ID | Name | Phone (OTP `123456`) | Email | Village (Taluka, District) | Mapped CP | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `fm01` | Ramesh Shinde | `9830000001` | `ramesh.farmer@agriconnect.demo` | Pimpalgaon (Niphad, Nashik) | Rajesh Patil | Demo farmer used by the login screen shortcut |
| `fm02` | Kavita Jadhav | `9830000002` | `kavita.farmer@agriconnect.demo` | Ugaon (Niphad, Nashik) | Rajesh Patil | |
| `fm03` | Balu Pawar | `9830000003` | `balu.farmer@agriconnect.demo` | Vinchur (Niphad, Nashik) | Rajesh Patil | **Idle** — never purchased |
| `fm04` | Ganesh Bhosale | `9830000004` | `ganesh.farmer@agriconnect.demo` | Dindori (Dindori, Nashik) | Rajesh Patil | **Inactive** account + idle |
| `fm05` | Santosh More | `9830000005` | `santosh.farmer@agriconnect.demo` | Shirur (Shirur, Pune) | Sunita Deshmukh | |
| `fm06` | Asha Kale | `9830000006` | `asha.farmer@agriconnect.demo` | Ranjangaon (Shirur, Pune) | Sunita Deshmukh | |
| `fm07` | Vikram Pawar | `9830000007` | `vikram.farmer@agriconnect.demo` | Koregaon Bhima (Shirur, Pune) | Sunita Deshmukh | **Idle** — no orders this season |
| `fm08` | Meera Joshi | `9830000008` | `meera.farmer@agriconnect.demo` | Junnar (Junnar, Pune) | Sunita Deshmukh | Junnar has no agronomist mapped |

> Channel partner mapping is derived from the farmer's village — registering a new farmer in a village automatically binds them to that village's CP (and agronomist, if any).

---

## Feature tour

### Farmer app
- **Auth**: mobile OTP (mock `123456`) and email/phone + password tabs; self-registration with village picker and crop selection.
- **Home**: greeting, active/delivered order counts, lifetime spend, open queries, next agronomist visit, upcoming consultation, recent orders.
- **Market**: search, category chips, "in stock only" toggle, product cards with pack counts and imagery; **Product detail** with images, brand, description, tags for crops/pests/diseases, pack-size selector, stock status, add-to-cart with quantity.
- **Cart & Checkout**: quantity controls, live subtotal, 5% discount progress bar (subtotal ≥ ₹5,000), delivery village + address pre-filled from profile, COD explanation, places the order and opens the order detail screen.
- **Orders**: tabs by status, pull-to-refresh, order detail with itemised bill, discount, COD status, timeline (`order_status_history`), delivery details, cancel while allowed.
- **Crop calendar**: 3 seeded crops (Cotton, Tomato, Wheat) with growth stages; each stage lists problems, each problem lists recommended solutions with "Add to cart" links; farmers can add/remove their own crops.
- **Support**: raise a query (subject + description), view thread & resolution note; request consultancy (call / field visit / office visit), track status; notifications screen with unread badge.

### Channel partner app
- **Dashboard**: sales, commissions, orders, mapped/active/idle farmers, inactive accounts, attendance panel, today's visits, idle-farmer follow-up list, village-wise performance, crop-wise farmer counts, monthly orders & sales chart.
- **Farmers**: search list with idle/inactive flags; farmer detail with crop plan, orders, queries; **Register farmer** form.
- **Orders**: all orders in the CP's villages grouped by status; detail screen offers only the next legal statuses (e.g. accept/reject, hold, process, ready, out for delivery, deliver, payment pending → confirmed), with note field. CPs can also place orders on a farmer's behalf: open a farmer from **Farmers → New order**, then shop the catalogue, cart and COD checkout for that farmer.
- **Inventory**: stock levels for the catalogue with adjust dialog (`received`, `damaged`, `adjustment`).
- **Commissions**: summary (earned, approved, received, pending), ledger by period, rules that apply.
- **Attendance**: check-in / check-out with timestamps and monthly summary.
- **Visits**: read-only timetable for the CP's assigned villages (including today's visits on the dashboard), with reports filed by the assigned agronomist; the CP cannot complete or submit reports. *(Agronomists complete visits and file reports from their app.)*
- **Queries / Consultations / Notifications**: answer and resolve queries for farmers in their villages; view consultation requests for their villages (read-only — admins/agronomists manage status); notifications.

### Agronomist app
- **Dashboard**: today's village (1 village/day rotation across up to 6 assigned villages), open queries, farmers covered, orders in villages, visits done/planned, attendance, commission summary, village & CP list, calendar quick links.
- **Visits**: full timetable with auto-generation of the next N days (1 village/day, never more than 6 villages per agronomist), complete visit + report.
- **Farmers**: directory of farmers in the agronomist's villages with crop plans, order history and registration of new farmers.
- **Queries**: open/in-progress/resolved tabs, start and resolve with a resolution note (≥ 5 characters).
- **Consultations**: assign/update status for farmers in their villages or assigned to them.
- **Orders / Market / Cart / Checkout / Commissions / Attendance / Profile / Notifications**: order visibility for their villages, advisory ordering, commission ledger, attendance and profile.

### Admin console
- **Auth**: email/password login; demo pre-fill and press card only in demo mode, empty form in real mode.
- **Dashboard**: KPIs, revenue trend, orders by source and status, top products, idle farmers, recent orders, quick links (deep links to orders).
- **Orders**: TanStack Table with status/source/search filters, pagination, detail dialog with customer, items, bill, history and legal next actions; payment collection recorded on `payment_pending` → `payment_confirmed`; deep-link `?order=`.
- **Inventory**: stock status per variant, low/out-of-stock badges, adjust dialog, ledger history.
- **Farmers / Users / Villages**: create/edit/deactivate users, reset-friendly forms, village CRUD with CP & agronomist mappings (agronomist capped at 6 villages), farmer profiles with crops and orders.
- **Commissions**: rule builder with scope resolution (product > category > global), role, rate type (%), fixed per unit, effective dates, priority; ledger with approve/receive settlement actions.
- **Attendance / Visits / Queries / Consultations**: registers, timetable generation, visit reports with photos, query & consultation handling.
- **Products / Crop Content**: full catalog CRUD with variants/packs, image management, crop/problem tags; crop calendars with stages → problems → solutions.
- **Reports**: 8 reports (Farmer, Order, Sales by product, Channel Partner performance, Agronomist performance, Field activity, Inventory, Commission) with date range selection and CSV download.

---

## Business rules

- **Order numbers**: `AGRI-YYYYMMDD-XXXX`, sequential per day.
- **Order sources**: `farmer`, `channel_partner`, `agronomist` (staff can order for a farmer).
- **Order statuses**: `new`, `under_review`, `on_hold`, `accepted`, `processing`, `ready_for_delivery`, `out_for_delivery`, `delivered`, `payment_pending`, `payment_confirmed`, `rejected`, `cancelled`. Only transitions defined in `ORDER_TRANSITIONS` are allowed; staff transitions are additionally authorized by scope (CP owns order, agronomist covers village, admin any).
- **COD only**: no payment gateway. `payment_status` is `pending` → `collected` when the order reaches `delivered`, `payment_pending` (for the pending-cash step) and `payment_confirmed`.
- **Discount**: 5% off subtotal when subtotal ≥ ₹5,000 (`DISCOUNT_THRESHOLD`, `DISCOUNT_RATE`).
- **Stock lifecycle**: placing an order checks available quantity (blocks over-selling), reserves stock (`available −= qty`, `reserved += qty`, ledger `reserved`); finalisation (`delivered`/`payment_pending`/`payment_confirmed`) deducts reserved stock (ledger `deducted`); cancelling or rejecting releases it (`reserved −= qty`, `available += qty`, ledger `released`). Receipts, damage and adjustments affect available stock.
- **Commissions**: generated once per delivered order item per beneficiary role, using `calculate_commission` (idempotent on order item + profile + role). Rules resolve **product-specific → category → global** (priority/effective dates); percentage is `round2(line_total × rate / 100)`, fixed is `rate × qty`. CP beneficiary = order's CP, agronomist beneficiary = agronomist mapped to the order's village. Entries flow `pending → approved → received` via `set_commission_status`. The status change is saved first, so commission entries are created on the same delivery call; the `payment_pending → payment_confirmed` step re-runs the idempotent calculation without deducting stock twice.
- **CP auto-mapping**: a farmer's channel partner comes from the village's `assigned_channel_partner_id`; registration never asks for it.
- **Idle farmers**: active farmers in a CP's villages who have never purchased (or have no orders this season) are surfaced on the CP dashboard.
- **Attendance**: staff check in once per day and check out once; same-day only.
- **Visits**: an agronomist can cover at most 6 villages; the timetable generator cycles one village per day; visits have planned/completed/missed/cancelled states and completed visits can carry a report (completed only by the assigned agronomist or admin). Channel partners see the timetable for their villages as read-only.
- **Queries**: farmers create; CP/agronomist/admin staff covering the farmer's village can start (idempotent) and resolve with a note ≥ 5 characters. Farmers can read and create for themselves only.
- **Consultations**: created by farmers, visible to the farmer, assigned agronomist, and staff covering the village; status managed by admin/agronomist (auto-assigns an agronomist for the village if possible).
- **Notifications**: generated on order placement, status changes, query resolution, commission settlement and visit scheduling, with read/unread state.

---

## Architecture

### Typed API contract (single source of truth)

```
packages/supabase/src/
├── api-contract.ts        AgriApi interface — the only API surface apps consume
├── demo-api.ts            Implements AgriApi over the in-memory DemoStore
├── demo-store.ts          Seeded state, export/import for persistence
├── demo-core.ts / demo-ops.ts / demo-orders.ts / demo-admin.ts   Domain logic
├── supabase-api.ts        Implements AgriApi over supabase-js
├── supabase-api-core.ts / ops / admin / reports                  Domain queries & RPC calls
└── supabase-client.ts     Mode detection + lazy Supabase client
```

- Apps call `getApi()` and type-check against `AgriApi`. Both implementations must satisfy the same TypeScript interface, so demo mode and Supabase mode cannot drift apart silently.
- `packages/shared` holds the shared types (`OrderStatus`, view models such as `AdminDashboard`, `ReportResult`, `CropCalendar*`), constants, Zod schemas and date/currency utilities — used identically on mobile and web.
- `packages/mobile-ui` centralises theme tokens (deep green `#1B7F4B`, cream background, white cards), UI primitives, React Query hooks, Zustand stores (auth, cart, toast) and the shared staff screens, so the three Expo apps stay thin and visually consistent.
- Admin uses Tailwind CSS v4, shadcn-style UI primitives, TanStack Table v8, Recharts, React Hook Form + Zod and Sonner toasts. All pages render client-side with loading skeletons, empty and error states.

### Theme

Deep green `#1B7F4B` primary, cream page background, white cards, subtle borders, pill badges, tabular numerics in tables, branded agriculture iconography (Ionicons on mobile, Lucide on admin). Product and brand imagery uses remote Unsplash URLs.

---

## Running against a real Supabase project

This workspace is already connected to the hosted project **`gjvesjpqkvffxsuqovkd`** (`https://gjvesjpqkvffxsuqovkd.supabase.co`), with all migrations applied and both Edge Functions deployed. The steps below document how it is set up and how to reproduce it on another project.

> **Never run `supabase/seed.sql` against a real project.** It inserts demo accounts with public passwords and truncates `profiles`. A fresh real project starts with an **empty business database** — only the bootstrapped admin exists until you create villages, catalog and staff from the admin console (or load a production-adapted sample dataset, as done for the hosted project below).

### 1. Apply migrations (skip `seed.sql`)

Hosted Postgres direct hostnames may resolve IPv6-only on some networks; use the **Session pooler** connection string (URL-encode the DB password):

```bash
npx supabase login
npx supabase db push --yes \
  --remote "postgresql://postgres.<project-ref>:<url-encoded-db-password>@aws-1-<region>.pooler.supabase.com:5432/postgres"
```

All 8 migrations are in `supabase/migrations/` (`schema`, `functions`, `rls`, `views`, `storage`, `auth_functions_support`, `secure_register_farmer`, `fix_delivery_commission`). Do **not** paste the demo `seed.sql` afterwards (see [Sample data on the hosted project](#sample-data-on-the-hosted-project)).

### 2. Deploy the Edge Functions

Auth operations that need the service role run in Edge Functions; the service-role key never reaches client apps:

| Function | JWT verification | Actions |
| --- | --- | --- |
| `farmer-auth` | **Disabled** (public) | `lookup` phone, `verify` mock OTP and mint a session, `register` self-registration (confirmed email+password Auth user + farmer/profile/crops), `staff_register` staff-assisted farmer registration (validates caller JWT + role/village scope) |
| `admin-users` | **Enabled** (caller must be an active admin) | `create` staff Auth user + profile + agronomist village links/timetable + welcome notification; `update` profile basics and keeps Auth email/phone in sync |

```bash
npx supabase functions deploy farmer-auth --no-verify-jwt --use-api --yes \
  --remote=gjvesjpqkvffxsuqovkd
npx supabase functions deploy admin-users --use-api --yes \
  --remote=gjvesjpqkvffxsuqovkd
```

- `--use-api` bundles/uploads through the API, so **no Docker or Deno install is required**.
- `--no-verify-jwt` must be used **only** for `farmer-auth`; keep JWT verification on for `admin-users`.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by the hosted runtime. No manual function secrets are needed.
- `register_farmer` RPC execute was revoked from `public`, `anon` and `authenticated`; only the `farmer-auth` function's service role can call it.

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

Add the project URL and **publishable (or legacy anon) key** — never the service-role key or DB password — and set demo mode to `false`:

```bash
# apps/admin/.env.local
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
NEXT_PUBLIC_DEMO_MODE=false

# apps/farmer/.env, apps/channel-partner/.env, apps/agronomist/.env
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
EXPO_PUBLIC_DEMO_MODE=false
```

Env files are gitignored; only `.env.example` templates are committed. For hosted `gjvesjpqkvffxsuqovkd`, these local files are already filled in and set to real mode. To switch back to demo mode, set `*_DEMO_MODE=true` (or remove the URL/key).

### 5. Auth behaviour in real mode

- **Admin / staff**: `supabase.auth.signInWithPassword` with email (or mobile number, resolved via `farmer-auth` lookup) + password, followed by an own-profile check and active-account check.
- **Staff provisioning**: `admin-users` creates a pre-confirmed Auth user with `admin.createUser({ email_confirm: true })`, inserts the profile and (for agronomists) village links + visit timetable, and sends a welcome notification.
- **Farmer self-registration**: the OTP tab verifies the phone via `farmer-auth`, routes unknown numbers to Register, requires **email + password** (≥ 6 chars), then `farmer-auth` creates a confirmed Auth user, calls `register_farmer` with the service role, stores crops and signs the farmer in.
- **Farmer OTP**: `farmer-auth` `lookup` checks the phone and `verify` accepts the mock code **`123456`**, then mints a real Supabase session via `generateLink` + `verifyOtp`. No SMS is sent.
- **Staff-assisted registration**: `farmer-auth` `staff_register` validates the caller's JWT, role and village scope (CP must own the village; agronomist must cover it), creates a synthetic login `<phone>@otp.agriconnect.demo` and the farmer/profile/crop rows. The farmer can then log in with mobile + OTP.
- **Email confirmation**: Edge Functions always create users pre-confirmed. Also consider turning off **Authentication → Providers → Email → Confirm email** in the Dashboard if accounts are ever created from the Dashboard, so no confirmation email is required.
- **Hidden demo UI**: when `isDemoMode` is false, demo credential pre-fills, "Use" shortcuts, press cards, `Demo@123` hints/defaults and demo badges are not rendered. The OTP tab remains available.

### 6. Storage

Migration `0005_storage.sql` creates three buckets with RLS policies:

| Bucket | Public | Limit | Used for |
| --- | --- | --- | --- |
| `product-images` | yes | 5 MB | Product/variant images (admin uploads) |
| `avatars` | yes | 2 MB | Profile photos |
| `visit-photos` | no | 5 MB | Visit report photos (served via signed URLs) |

Allowed MIME types: `image/png`, `image/jpeg`, `image/webp`.

### Security notes for real mode

- **Mock OTP `123456` is not secure.** Anyone who knows a farmer's mobile number can sign in as that farmer through the OTP tab. Replace `farmer-auth`'s OTP verify step with a real SMS provider (e.g. Twilio/MSG91 via a Supabase Edge Function) before production. The rest of the auth/session flow is already real Supabase Auth.
- **Never commit DB passwords, service-role keys or admin passwords.** Use the publishable/anon key in apps; service-role stays only in Edge Functions.
- If a DB password is ever pasted into chat/logs, rotate it in **Project Settings → Database**.
- `supabase/seed.sql` is for demo/local use only — never apply it directly to the hosted project (the hosted sample data was loaded from a production-adapted copy that keeps the existing admin and uses non-public passwords).
- **Rotate any credential that has ever been shared in chat, logs, screenshots or an issue.** This repository and README contain no passwords, DB URLs or service-role keys; only `.env.example` templates are committed. The hosted project is intended to be used with your own rotated DB password, admin password and Edge Function secrets.

---

## Hardening fixes & end-to-end QA (real Supabase mode)

The full monorepo was exercised end-to-end against the hosted Supabase project in **real mode** (no `seed.sql`, empty initial database) on the farmer, channel partner, agronomist and admin apps. The following bugs were found during that pass and fixed:

| # | Bug found | Fix |
| --- | --- | --- |
| 1 | **No commissions on delivery**: `update_order_status` ran `calculate_commission` before updating the order row, and `calculate_commission` only accepts orders already in `delivered` / `payment_pending` / `payment_confirmed`, so delivering an order deducted stock but created **zero** ledger entries. A follow-up `payment_pending → payment_confirmed` call could also deduct reserved stock a second time. | New migration `supabase/migrations/20261220000000_fix_delivery_commission.sql` replaces `update_order_status`: the status/payment row is persisted **before** stock deduction and commission calculation, and stock is only deducted once on the first finalisation transition. `calculate_commission` stays idempotent (unique order item + profile + role). Verified: a delivered ₹700 order created ₹35 CP + ₹35 Agronomist entries, a ₹1,350 order created ₹67.50 + ₹67.50, and `payment_pending → payment_confirmed` produced no duplicate ledger or stock movement. |
| 2 | **Mobile root-stack crash on direct navigation**: screens outside the tab group (`/notifications`, `/queries`, `/consultations`, `/edit-profile`, `/orders`, `/cart`, etc.) threw `useProfile must be used inside RoleGate` because only `(tabs)/_layout.tsx` was wrapped in `RoleGate`. | Added a `screenLayout` wrapper (`RoleGate` + `Stack.Screen`) for every non-auth root Stack screen in `apps/farmer/src/app/_layout.tsx`, `apps/channel-partner/src/app/_layout.tsx` and `apps/agronomist/src/app/_layout.tsx`. Direct URLs and deep links now render for the signed-in role. |
| 3 | **Channel partner visits were wrong**: `/visits` showed an empty timetable (it filtered schedules by the CP's own profile id instead of their villages) while the CP dashboard offered a "Complete visit & add report" button for the agronomist's visit, which then failed with "This visit is not assigned to you". | `StaffVisitsScreen` now loads schedules and reports for the CP's mapped village IDs as a read-only list; the CP dashboard shows today's visits without a completion action; `/visit/[id]` shows a clear "Not available — visits are completed by the assigned agronomist" state for CPs. Agronomists keep their full timetable, generation and report flows. |
| 4 | **Admin Team & users**: duplicate React key `'none'` in the role/village selects and stale form state when re-opening the create-staff dialog. | Keys normalised to non-colliding values; create dialog state resets on open/close. |
| 5 | **Admin Products / Inventory dialogs**: "Packs" and variant edit dialogs could show the previously opened product's snapshot because the active object was captured at click time; the inventory adjustment dialog had a similar stale key. | Dialogs now derive packs/variants live from `packsForId` / the current row, and the inventory dialog keys off `adjusting?.variant_id`. |
| 6 | **Real-mode auth/demo leakage**: login/register screens pre-filled demo emails/passwords and showed demo hints while connected to the hosted project; privileged `register_farmer` RPC was callable by `anon`/`authenticated`. | Demo pre-fills, shortcuts, press cards and demo badges render only when `isDemoMode` is true; real mode starts empty while keeping the OTP tab. Staff auth provisioning moved to JWT-verified `admin-users` and public farmer auth to `farmer-auth`; `register_farmer` execute revoked from `public`/`anon`/`authenticated`. |

**Verified real-mode flows (hosted project, clean database):**

- **Admin console** — password login; dashboard KPIs/charts from live data; villages create/edit/disable validation; team & users (create staff via `admin-users`, edit, deactivate, village coverage, agronomist 6-village cap); products/categories/brands CRUD, multiple pack sizes, opening stock ledger and stock adjustments; crop content (crop → stage → problem → solution → linked product & dose); commission rules (global/category/product scope); orders table, filters, search, pagination and detail dialog with timeline; farmers directory and detail; attendance register; visits timetable, auto-generation and report viewer; farmer queries viewer; consultations status management; commission ledger approve → receive settlement; all 8 reports with date ranges and CSV export.
- **Admin production build** — `pnpm build:admin` followed by `next start`: login, dashboard, all pages, packs/edit dialogs and users page load with an empty browser console (no hydration errors, no duplicate-key warnings).
- **Farmer app** — OTP self-registration with village/pincode auto-fill and crop selection (created confirmed Supabase Auth user + profile/farmer/crop rows and signed in), sign-out, email + password login, live dashboard, market search/categories/stock filter, product detail, cart, checkout, COD order placement, order list/detail, **cancel order with reason** (reserved stock released, `released` ledger entry, no commission), crop calendar add-to-cart, submit query, book consultation, edit profile, notifications mark-all-read.
- **Channel partner app** — password login, live dashboard (sales, farmers, idle list, attendance, today's visits, charts), farmers directory/detail, **register farmer** (created synthetic `<phone>@otp.agriconnect.demo` login + farmer, and the farmer then signed in with mobile + OTP `123456`), place an order **on behalf of a farmer** through market → cart → checkout (source `channel_partner`), full order lifecycle accept → processing → ready for delivery → out for delivery → delivered/payment pending → payment confirmed, verifying reserved/deducted stock ledger, farmer notifications and commission entries; queries inbox (start + resolve as CP, farmer notified), read-only consultations, read-only village visits, commissions ledger, attendance check-in/check-out, notifications, profile.
- **Agronomist app** — password login, live dashboard (villages, farmers covered, open queries, visit plan), auto-generate next 14 days (one village per day, no duplicates), complete visit with report (farmers contacted, registrations, orders, products discussed, feedback, issues), queries inbox start → resolve, consultations accept/schedule → complete, farmers directory, commissions ledger, attendance check-in/check-out, notifications, profile and orders-for-village view.
- **Data hygiene** — after QA, all test records and non-admin Auth users were removed, leaving the hosted database in admin-only empty state; `supabase/seed.sql` was never applied. Later, at the owner's request, a **production-adapted sample dataset** was loaded into the hosted project while preserving the original admin and without running `supabase/seed.sql` (see next section). Demo mode code paths remain intact.

> **Hosted Dashboard checklist (manual steps that cannot be done from code):**
> 1. **Authentication → Providers → Email → Confirm email** — turn OFF if you create users from the Dashboard or want immediate email sign-in without confirmation links (Edge Functions already create users pre-confirmed).
> 2. **Project Settings → Database** and **Authentication → Users** — rotate the DB password and the bootstrapped admin password if they were ever shared in chat.
> 3. Never apply `supabase/seed.sql` to the hosted project.

---

## Sample data on the hosted project

The hosted project **`gjvesjpqkvffxsuqovkd`** is currently populated with a sample dataset so every app has live records to work with. It was produced from a **production-adapted copy** of the demo dataset — `supabase/seed.sql` itself was **not** executed (it truncates `profiles` and uses public demo passwords). The original bootstrapped admin account was preserved, and the seeded accounts were given a separate non-public password that is not stored in this repository.

| Area | Seeded records |
| --- | --- |
| Locations | 12 villages across Nashik (Niphad, Dindori) and Pune (Shirur, Junnar) districts, with 6 villages assigned to the agronomist |
| Staff | 2 channel partners (Rajesh Patil, Sunita Deshmukh) and 1 agronomist (Dr. Anil Kulkarni); the existing admin (Kishor Patel) is unchanged |
| Farmers | 8 farmer profiles with village/CP mapping and 15 crop-season rows; one (Ganesh Bhosale) is intentionally inactive for testing deactivation |
| Catalog | 10 categories, 8 brands, 20 products, 34 pack sizes, 34 inventory rows with opening/adjustment stock ledger (138 entries), product-crop/pest/disease tags |
| Crop calendars | 3 crops (Cotton, Tomato, Wheat) with 12 stages, 23 problems and 36 linked solutions |
| Operations | 28 orders across every source (`farmer`, `channel_partner`, `agronomist`) and all statuses, 60 order items, 155 status-history rows, 6 commission rules and 79 commission ledger entries |
| Field & support | 23 attendance rows, 26 visit schedules (with 11 reports), 6 farmer queries, 5 consultations and 29 notifications |

**Signing in to the hosted sample data:**

- **Admin console** — sign in with the bootstrapped admin email and password (kept out of the repo).
- **Staff apps (channel partner / agronomist)** — use the seeded `@agriconnect.demo` email **or** the registered 10-digit mobile with the sample staff password shared with the project owner. Both resolve to the same Supabase Auth account.
- **Farmer app** — sign in on the **OTP** tab with any seeded farmer mobile (e.g. `9830000001` Ramesh Shinde) and the fixed mock OTP `123456`, or use email/mobile + the sample password. Ganesh Bhosale (`9830000004`) is intentionally inactive and should show the deactivated-account message.
- **Cleanup before go-live** — remove the sample non-admin Auth users and their business rows (or truncate the business tables while keeping the admin profile/Auth user), then replace the sample passwords and the mock OTP flow.

> `supabase/seed.sql` was also corrected to insert `profiles` before Auth users without disabling the Auth trigger, and to create FK-dependent rows in valid order (`crop_solutions` after `products`, `stock_ledger` after `orders`), so local/demo seeding now runs cleanly on a fresh database.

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
| `auth_functions_support.sql` | `handle_new_user()` skips profile creation when Edge Functions pass `skip_profile: true`; Dashboard/direct sign-ups keep the original trigger behaviour |
| `secure_register_farmer.sql` | Revokes direct `register_farmer` execute from `public`/`anon`/`authenticated`; only `service_role` (used by `farmer-auth`) can call it |
| `20261220000000_fix_delivery_commission.sql` | Replaces `update_order_status` so the new order status is persisted **before** `calculate_commission` runs on delivery finalisation, and so `payment_pending → payment_confirmed` does not deduct stock twice |

`supabase/seed.sql` (demo/local only — **never apply directly to the hosted real project**): 1 state (Maharashtra), 2 districts (Nashik, Pune), 4 talukas (Niphad, Dindori, Shirur, Junnar), 12 villages, 12 profiles, 8 farmers, 10 categories, 8 brands, 20 products / 34 variants, 3 crop calendars, 28 orders across every source and status, commission rules & ledger, attendance, 26 scheduled visits with 11 reports, 6 queries, 5 consultations and notifications. Its inserts are ordered for FK safety (`crop_solutions` after products, `stock_ledger` after orders) and it relies on `ON CONFLICT (id) DO NOTHING` in the Auth trigger instead of disabling the trigger.

---

## Scripts

Run from the repository root (prefix `PATH` if pnpm is not on PATH):

| Command | Description |
| --- | --- |
| `pnpm install` | Install all workspace dependencies |
| `pnpm dev` (or `npm run dev`) | Start **all** apps in parallel: admin on :3000 and farmer/CP/agronomist on :8081/:8082/:8083 |
| `pnpm dev:admin` | Next.js admin dev server on :3000 |
| `pnpm dev:farmer` / `pnpm dev:cp` / `pnpm dev:agronomist` | Start each Expo dev server |
| `pnpm typecheck` | Typecheck all packages and apps (strict) |
| `pnpm build:admin` | Production build of the admin console |
| `pnpm build` | Turbo build across workspaces |
| `pnpm --filter @agriconnect/admin start` | Serve the production admin build on :3000 |
| `cd apps/farmer && npx expo export --platform web` | Static web export (same for the other Expo apps) |

---

## Known limitations & out of scope

- **Demo mode is not shared across devices/apps**: mobile apps keep state in-process; only admin persists to `localStorage`. Cross-app consistency requires Supabase mode.
- **Real-mode OTP is mock (`123456`)**: mobile OTP login works against real Supabase Auth sessions, but no SMS is sent and knowledge of a phone number is enough to sign in. Integrate an SMS provider before production.
- **No local Supabase stack is required**: migrations are pushed to the hosted project with `supabase db push --remote <session-pooler-url>` and Edge Functions deploy with `--use-api` (no Docker/Deno needed).
- **Out of scope by design**: real payment gateway (COD only), AI disease detection, IoT sensors, weather/mandi/government APIs, ERP integrations, offline sync, Redis, real push notifications (in-app notifications are stored and displayed), and real SMS OTP delivery.
- Third-party imagery (Unsplash) and generated avatars require network access; placeholders appear if requests fail.
- Notifications badge counts refresh on screen focus/pull-to-refresh rather than through realtime websockets.
- The hosted project's **Confirm email** toggle and credential rotation are manual Supabase Dashboard steps — see the checklist in "Hardening fixes & end-to-end QA" above.
