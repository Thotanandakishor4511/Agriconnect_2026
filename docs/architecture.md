# Agri Connect Architecture (simple guide)

This project is a TypeScript monorepo with **2 apps + 2 packages** (plain-English version:
[`docs/how-the-app-works.md`](./how-the-app-works.md)).

- `apps/mobile` — the **single** Expo app for Farmer, Channel Partner and Agronomist roles.
  All React Native UI, providers, store and brand mark live in `apps/mobile/src/ui/`.
- `apps/admin` — the Next.js Branch Admin console.
- `packages/shared` — pure cross-app code: types, Zod schemas, constants, and the
  **single source of truth for colors** (`brand.json` + `theme.ts`).
- `packages/supabase` — the backend API layer (services + repositories).

Why there is no `packages/mobile-ui`: it existed when there were three separate mobile
apps. Now one mobile app consumes it, and the Next.js admin cannot use React Native
components. Moving it into `apps/mobile/src/ui` keeps one straight path and no extra
workspace hop. See [`docs/brand-guide.md`](./brand-guide.md) and
[`docs/ui-and-keyboard-rules.md`](./ui-and-keyboard-rules.md).

For a .NET team, read it like this:

| .NET concept | Where it lives here |
|---|---|
| Presentation (Controllers / Views) | `apps/*` — Expo screens and Next.js pages |
| Mobile UI kit & providers | `apps/mobile/src/ui` |
| Application services (use cases) | `packages/supabase/src/modules/<name>/*.service.ts` |
| Service contracts (interfaces + DTOs) | `packages/supabase/src/modules/<name>/*.contract.ts`; composed into `AgriApi` in `SupabaseApi.ts` |
| Repositories / DbContext | `packages/supabase/src/modules/<name>/*.repository.ts` + `SupabaseClient.ts` (also builds read models joining names/items for display) |
| Domain / DTOs / validation / brand tokens | `packages/shared/src` |
| DI container (`Program.cs`) | `packages/supabase/src/SupabaseApi.ts` (`createSupabaseApi`) |
| Stored procedures + authorization | `supabase/migrations/*.sql` (RPC functions + RLS) |
| Server Functions (Azure Functions) | `supabase/functions/*` (Edge Functions) |

## The flow (one request)

```
Screen / Page
   -> module hook (React Query)             apps/admin/src/modules/orders/hooks/useAdminOrders.ts
      -> module service                     packages/supabase/src/modules/orders/orders.service.ts
         -> module repository               packages/supabase/src/modules/orders/orders.repository.ts
            -> Supabase client / SQL RPC     packages/supabase/src/SupabaseClient.ts + supabase/migrations
```

Rules:

1. **UI never calls the database directly.** Pages/screens call hooks; hooks call services.
2. **Services** contain validation/orchestration (e.g. `orders.cancelOrderById` checks who may cancel).
   Reads and writes to Postgres go through the **repository**.
3. **SQL RPC functions** are the real business authority for writes (stock, commissions,
   status transitions) and **RLS policies** enforce who can read/write which row.
4. **One module = one folder** everywhere: same name (`orders`) in `packages/supabase`,
   `apps/admin/src/modules`, etc. Search the module name and you find every layer.
5. **Each module owns its contract.** `<name>.contract.ts` sits next to the service
   and repository; `packages/supabase/src/SupabaseApi.ts` composes those
   contracts into `AgriApi` (the single surface apps import). There is no separate
   `api-contract.ts` file. Every module has only three files: contract, repository
   and service (no per-module `*.helpers.ts`).

## Converted samples

### 1. `orders`

Backend (`packages/supabase/src/modules/orders/`):

```
orders.contract.ts     OrderListParams, UpdateOrderStatusInput, OrdersContract
orders.repository.ts   SQL tables + RPC calls + order read-model enrichment
orders.service.ts      listOrders / getOrderById / placeOrder / updateOrderStatusById / cancelOrderById
```

Factories are exported from the single barrel `packages/supabase/src/modules/index.ts`.

Admin web (`apps/admin/src/modules/orders/`):

```
OrdersPage.tsx                   screen layout: header + filters + table + dialog
components/OrdersFilters.tsx     filter bar only
components/OrdersTable.tsx       DataTable columns only
components/OrderDetailDialog.tsx dialog: loads order, shows details
components/OrderStatusActions.tsx status buttons + cancel/reject form
components/OrderBill.tsx         items table + totals
components/OrderTimeline.tsx     status history
hooks/useAdminOrders.ts          useAdminOrders, useAdminOrder, useUpdateOrderStatus
```

### 2. `farmers`

Backend (`packages/supabase/src/modules/farmers/`):

```
farmers.contract.ts    FarmerListParams, FarmersContract, FarmerCropsAdminContract
farmers.repository.ts  farmers table, farmer_crops, villages, profiles, notifications + mobile-auth Edge Function
farmers.service.ts     listFarmers / getFarmerById / getFarmerByProfileId / registerFarmerByStaff / updateFarmerActiveStatusById / updateFarmerDetailsById
```

`farmers.service.ts` receives the orders service (`createFarmersService(sb, orders)`) only so
`getFarmerById` can attach `recent_orders`. `farmer-crops.service.ts` in the same folder owns the
admin `addCropToFarmerById` / `removeCropFromFarmerById` methods and shares `farmers.repository.ts`.

Admin web (`apps/admin/src/modules/farmers/`):

```
FarmersPage.tsx                      screen layout: header + stats + filters + table + dialogs
components/FarmerStats.tsx           summary cards
components/FarmersFilters.tsx        village + activity filter bar
components/FarmersTable.tsx          DataTable columns + active toggle
components/RegisterFarmerDialog.tsx  register farmer form (Edge Function signup)
components/FarmerDetailDialog.tsx    farmer detail modal
components/FarmerCropsPanel.tsx      crops grown: add/remove crop
components/FarmerRecentOrders.tsx    last 6 orders of the farmer
hooks/useAdminFarmers.ts             queries, mutations, cache invalidation, toasts
```

Routes stay tiny:

```tsx
// apps/admin/src/app/(app)/farmers/page.tsx
import { FarmersPage } from '@/modules/farmers';

export default function Page() {
  return <FarmersPage />;
}
```

The same thin-route shape is used by `app/(app)/orders/page.tsx`.

### 3. `products`

Backend (`packages/supabase/src/modules/products/`):

```
products.contract.ts    ProductsCatalogContract, ProductsAdminContract
products.repository.ts  products, product_variants, product_crops/pests/diseases,
                        inventory, stock_ledger, categories, brands
products.service.ts     listProductCategories / listProductBrands / listProductCatalog / getProductById
                        + saveProductCategory / saveProductBrand / deleteProductBrandById /
                          saveProductRecord / updateProductActiveStatusById / saveProductVariant /
                          updateProductVariantActiveStatusById
```

`createProductsService(sb)` returns `{ catalog, admin }`. The composition root merges the
`catalog` part into the catalog API group and the `admin` part into the admin API group, so
`AgriApi` itself stays unchanged and configured exactly the same way.

Admin web (`apps/admin/src/modules/products/`):

```
ProductsPage.tsx                      screen layout: header + stats + tabs + table + dialogs
components/ProductsStats.tsx          summary cards
components/ProductsFilters.tsx        category + brand filter bar
components/ProductsTable.tsx          DataTable columns + row actions
components/ProductFormDialog.tsx      create/edit product form
components/VariantsDialog.tsx         pack sizes table + add/edit pack form
components/TaxonomySection.tsx        categories & brands tab + delete brand confirm
components/CategoryDialog.tsx         add/edit category form
components/BrandDialog.tsx            add/edit brand form
hooks/useAdminProducts.ts             queries, mutations, cache invalidation
```

### 4. `crops`

Backend (`packages/supabase/src/modules/crops/`):

```
crops.contract.ts       AdminCropInput / AdminStageInput / AdminProblemInput / AdminSolutionInput,
                        CropsCatalogContract, CropsAdminContract
crops.repository.ts   crops, crop_stages, crop_problems, crop_solutions,
                      plus product/variant/inventory reads for calendar enrichment
crops.service.ts      listCropCatalog / listCropCalendars
                      + saveCropRecord / saveCropStageRecord / deleteCropStageById /
                        saveCropProblemRecord / deleteCropProblemById /
                        saveCropSolutionRecord / deleteCropSolutionById
```

`createCropsService(sb)` returns `{ catalog, admin }`. The composition root merges the
`catalog` part into `catalog` and the `admin` part into `admin`.

Admin web (`apps/admin/src/modules/crops/`):

```
CropsPage.tsx                         screen state: crop selection, dialogs, delete confirm
components/CropsStats.tsx             summary cards
components/CropList.tsx               crop sidebar with counts + add button
components/CropBanner.tsx             selected crop cover + actions
components/StageCard.tsx              growth stage card on the timeline
components/ProblemCard.tsx            problem card with recommended solutions
components/SolutionCard.tsx           one linked/general solution card
components/CropDialog.tsx             add/edit crop form
components/StageDialog.tsx            add/edit stage form
components/ProblemDialog.tsx          add/edit problem form
components/SolutionDialog.tsx         add/edit solution + product picker
components/types.ts                   shared local prop/state aliases
hooks/useAdminCrops.ts                queries, mutations, cache refresh
```

## Copying this pattern to another module

1. In `packages/supabase/src/modules/<module>/` create:
   - `<module>.contract.ts` — interface for this module's methods + its input types
   - `<module>.repository.ts` — Supabase table/RPC code and display read models
   - `<module>.service.ts` — `create<Module>Service(sb, deps?)` implementing the contract
   - export the contract types and factory from `packages/supabase/src/modules/index.ts`
2. Add the contract to `AgriApi` and register the factory in
   `packages/supabase/src/SupabaseApi.ts` (the composition root), and remove the old
   code from the previous location. When a service needs another module's data, inject
   that module's repository into the service from the composition root.
3. In `apps/admin/src/modules/<module>/` create:
   - `<Module>Page.tsx`
   - `components/` (one component per file, aim for <= 250 lines)
   - `hooks/` (React Query reads/mutations, cache invalidation, toasts)
4. Reduce `apps/admin/src/app/(app)/<module>/page.tsx` to a thin route returning `<ModulePage />`.

## Where a rule lives (quick lookup)

| Rule | Owner |
|---|---|
| Order status transitions, stock reservation, commission creation | SQL RPC in `supabase/migrations/*functions.sql` |
| Who can see/update what | RLS policies in `supabase/migrations/*rls.sql` |
| Labels, enums, discount constants, shared types, Zod validation | `packages/shared/src` |
| Read models (joining names/items for display) | `<module>.repository.ts` (module repository methods) |
| Shared query utilities (`unwrap`, `maybe`, `invokeEdge`, reference reads) | `SupabaseHelpers.ts` |
| Screen state, filters, dialogs, toast messages | `apps/*/modules/<name>` |

## Current status

- **Backend is fully split into module folders:** `auth`, `locations`, `storage`, `orders`,
  `farmers`, `products`, `crops`, `inventory`, `commissions`, `attendance`, `visits`,
  `queries`, `consultations`, `notifications`, `dashboard`, `users`, `reports` under
  `packages/supabase/src/modules/`. Each folder has its own `*.contract.ts`,
  `*.repository.ts` and `*.service.ts`.
- `packages/supabase/src/SupabaseApi.ts` is the only composition root and also defines the
  `AgriApi` interface composed from the per-module contracts; the old core/operations/admin/reports API files are gone. `AgriApi`'s shape and all package exports are
  preserved (module methods were renamed to explicit entity/parameter names across contracts,
  services, repositories and call sites).
- `SupabaseHelpers.ts` now holds only shared query/RPC utilities and reference reads.
  Per-module `*.helpers.ts` files were removed: display enrichment/read-model methods live
  in each module's repository, services contain business logic, and cross-module reads
  (dashboard, reports) receive other module repositories through dependency injection at
  the composition root.
- `DatabaseTypes.ts` stays a single shared schema file because Supabase needs one
  `Database` type for `SupabaseClient<Database>`; it is not module logic.
- **Admin web converted modules:** `orders`, `farmers`, `products`, `crops` (module folder +
  thin route).
- **Admin web screens still directly under `apps/admin/src/app/(app)/*/page.tsx`:**
  `attendance`, `commissions`, `consultations`, `dashboard`, `inventory`, `queries`, `reports`,
  `users`, `villages`, `visits`. Convert them one module at a time using the steps above.

## Performance & scalability

- List contracts accept additive `limit` / `offset` params; repositories apply SQL `.range()` and pushed-down filters (orders date/status, farmers scope, attendance profile/date, commissions status/role/range, visits profile/village/date, inventory status via view) and services only paginate in memory when joined-field search or role filtering requires enrichment first.
- `SupabaseHelpers.ts` caches profiles/villages per Supabase client for 5 seconds so parallel enrichment reads share one request; mutations invalidate the matching cache entry.
- Dashboard/reports read model views where output matches existing behaviour: `order_summary`, `inventory_status`, `visit_summary` (reports), plus `inventory_status` for admin dashboard stock alerts. Other aggregations stay in services because date-range or enrichment rules differ from the existing views.
- The consolidated migration (`supabase/migrations/20261223000001_consolidated_schema.sql`) includes targeted indexes for newest-first queries/consultations/schedules and village order rollups. RLS helper/policies were left unchanged pending query-plan measurement.
- `pnpm test` runs Node's built-in test runner with type stripping (no extra test dependency); `pnpm db:types` generates the Supabase schema types to a separate ignored file so `DatabaseTypes.ts` remains curated.
