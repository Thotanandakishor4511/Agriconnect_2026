# Agri Connect Brand Guide (single source of truth)

## Change colors in ONE place

**`packages/shared/src/brand.json`** is the only file where brand colors live.
**`assets/brand/tree-sun-mark.template.svg`** is the only file where the logo geometry lives
(the exact botanical tree + sun SVG).

After editing either one, run:

```powershell
pnpm brand:generate
```

This reads `brand.json` + the template and regenerates **every** SVG and PNG so logos,
app icon, splash and app UI always match:

- `assets/brand/tree-sun-mark.svg`, `tree-sun-lockup.svg`, `tree-sun-mark.png`, `tree-sun-lockup.png`, `tree-sun-icon-512.png`
- `apps/admin/public/icon.svg`, `brand-lockup.svg`
- `apps/mobile/assets/images/icon.png`, `favicon.png`, `splash-icon.png`, `android-icon-*.png`
- `apps/mobile/android/app/src/main/res/mipmap-*/ic_launcher*.png`, `drawable-*/splashscreen_logo.png`

How the UI reads the same file:
- `packages/shared/src/theme.ts` exports `brand`, `colors`, `spacing`, `radius` from `brand.json`.
- Mobile: `apps/mobile/src/ui/brand.tsx` renders the same SVG paths with `react-native-svg`
  using `brand.colors`; `apps/mobile/src/ui/theme.ts` and all screens use `brand.colors`.
- Admin: `apps/admin/src/app/layout.tsx` sets `--color-*` CSS variables from `brand.colors`;
  `apps/admin/src/components/brand-mark.tsx` renders the same SVG paths from the same tokens.

## Approved palette (from the botanical tree + sun logo)

| Token | Hex | Used for |
|---|---|---|
| `cream` | `#F8F4EA` | Page / splash background |
| `mintTile` | `#ECF0DE` | Logo tile, soft highlights |
| `sun` | `#EFBF49` | Sun |
| `trunk` | `#71552F` | Trunk and branches |
| `tree` | `#68852F` | Main canopy silhouette |
| `treeHighlight` | `#78983A` | Leaf structure |
| `treeLight` | `#87A447` | Front foliage highlights |
| `treeStroke` | `#A6BB67` | Small leaf stroke |
| `fieldLine` / `fieldLineSoft` | `#A8B77B` / `#C2CBA3` | Farmland curves |
| `deepGreen` | `#3F4A22` | "Agri Connect", "Welcome back." |
| `muted` | `#939A78` | "Farm smarter, together.", subtitles |
| `olive` | `#5A6E25` | Primary buttons ("Send OTP"), links |
| `heroStart` / `heroMid` / `heroEnd` | `#829D39` / `#5A6E25` / `#3F4A22` | All dashboard/profile/crop hero gradients |

**Zero hardcoded hex colors** in `apps/mobile/src` — every screen and shared component uses
`colors.*` from `brand.json`. No Expo logo, no old leaf brand icon, no dark-green hero.
