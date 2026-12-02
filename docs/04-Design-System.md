# TrolleyBee — UI/UX Design System Documentation

**Document version:** 1.1
**Last updated:** May 2026
**Source of truth (web):** `src/styles/theme.css` and `src/styles/fonts.css` (Tailwind v4 `@theme inline`).
**Source of truth (Flutter):** `Flutter/lib/core/theme/app_theme.dart`.

---

## 1. Design Principles

1. **Calm, grocery-store-friendly palette** — sage greens for primary actions evoke fresh produce and reduce visual fatigue during long shopping sessions.
2. **Thumb-first** — floating pill nav bar, large +/add buttons, swipeable rows for delete/edit. All primary actions reachable with the thumb on a 6"+ phone. The central Scan tab is elevated above the pill for instant one-thumb access.
3. **Bilingual / multilingual native** — Latin and Indic scripts share a single font stack (Inter + Noto Sans family) with consistent x-height; no script feels like a fallback.
4. **Auto-hide chrome when content matters** — list detail hides the bottom tab bar; receipt scanner uses a full-bleed dark frame; AI cards stretch edge-to-edge.
5. **Honest about empty state** — every empty surface explains what to do next with a single CTA.
6. **Depth through glass, not shadows** — the nav bar and hero cards use glassmorphism (`backdrop-filter: blur`) to float above content without heavy drop shadows elsewhere. Surfaces are otherwise flat.
7. **System theme by default** — the user shouldn't have to choose; we follow the OS unless they override.

---

## 2. Typography

### Font stack

```
Body:    'Inter', 'Noto Sans', 'Noto Sans Malayalam',
         'Noto Sans Devanagari', 'Noto Sans Tamil',
         'Noto Sans Telugu', 'Noto Sans Kannada',
         system-ui, -apple-system, sans-serif
```

Weights loaded:
- **Inter** 300, 400, 500, 600, 700, 800
- **Noto Sans** + Indic variants 400, 500, 600, 700

### Type scale

| Token | px | Use |
|---|---|---|
| Base (`--font-size`) | 16 | Body copy |
| `h1` | 32 / 700 | Page hero titles |
| `h2` | 24 / 700 | Section titles |
| `h3` | 20 / 600 | Card titles |
| `h4` | 18 / 600 | Subsections |
| `label` | 14 / 500 | Form labels |
| `button` | 16 / 600 | Button labels |
| Small (Tailwind `text-sm`) | 14 / 400 | Captions, helper text |
| XSmall (Tailwind `text-xs`) | 12 / 400 | Tags, badges |

Flutter mirrors this via `ThemeData.textTheme` defaults:
- `headlineLarge` — bold
- `headlineMedium` — w600
- `bodyLarge` / `bodyMedium` — regular
- `bodySmall` — secondary color

### Line height & tracking
- Default line height: 1.5 (browser default).
- Headings: 1.2.
- Indic script line height: matches Inter so multi-language sentences don't jump.

---

## 3. Color Palette

### Light mode
| Token | Hex | Use |
|---|---|---|
| `--background` | `#EDF0E7` | App background (sage off-white) |
| `--foreground` | `#1E1E1E` | Default text |
| `--card` | `#F7F8F4` | Card surface (slightly lighter than bg) |
| `--popover` | `#F7F8F4` | Popovers, dropdowns |
| `--primary` | `#327F39` | Brand green; primary CTAs |
| `--primary-foreground` | `#FFFFFF` | Text on primary |
| `--primary-hover` | `#2A6B30` | Primary CTA hover |
| `--secondary` | `#D4E4C4` | Subtle backdrops, chip backgrounds |
| `--secondary-foreground` | `#1B4620` | Text on secondary |
| `--muted` | `#DDE1D5` | Disabled or low-emphasis surfaces |
| `--muted-foreground` | `#6B6B7B` | Secondary text |
| `--accent` | `#D4E4C4` | Alternate accent |
| `--accent-foreground` | `#1B4620` | Text on accent |
| `--destructive` | `#D4183D` | Delete buttons, error icons |
| `--destructive-foreground` | `#FFFFFF` | Text on destructive |
| `--border` | `rgba(0,0,0,0.1)` | Hairline separators |
| `--input` | `transparent` | Input border default |
| `--input-background` | `#E5E8DF` | Input fill |
| `--switch-background` | `#BDC3B3` | Off-state switch track |
| `--ring` | `#327F39` | Focus rings |

### Dark mode
| Token | Hex | Use |
|---|---|---|
| `--background` | `#171D1D` | Deep teal-black |
| `--foreground` | `#EDEDED` | Default text |
| `--card` | `#1F2828` | Card surface |
| `--popover` | `#1F2828` | Popovers |
| `--primary` | `#A9E761` | Lime green for high-contrast CTA |
| `--primary-foreground` | `#1A2E05` | Text on primary |
| `--primary-hover` | `#96D44D` | Hover |
| `--secondary` | `#253030` | Subtle surface |
| `--secondary-foreground` | `#C5E89A` | Text on secondary |
| `--muted` | `#253030` | Low emphasis |
| `--muted-foreground` | `#A1A1A6` | Secondary text |
| `--accent` | `#253030` | Same as secondary |
| `--accent-foreground` | `#C5E89A` | Text on accent |
| `--destructive` | `#FF453A` | iOS-style red |
| `--destructive-foreground` | `#FFFFFF` | Text on destructive |
| `--border` | `rgba(255,255,255,0.1)` | Hairline |
| `--input` | `#253030` | Input border |
| `--input-background` | `#1F2828` | Input fill |
| `--switch-background` | `#354040` | Off-state track |
| `--ring` | `#A9E761` | Focus rings |

### Glassmorphism tokens (nav bar + overlays)

Added to `src/styles/theme.css` under `:root` (light) and `.dark` (dark):

| Token | Light value | Dark value | Use |
|---|---|---|---|
| `--nav-glass-bg` | `rgba(247, 248, 244, 0.84)` | `rgba(30, 40, 40, 0.90)` | Floating pill nav background |
| `--nav-glass-border` | `rgba(255, 255, 255, 0.88)` | `rgba(255, 255, 255, 0.10)` | Pill nav border |
| `--nav-glass-shadow` | `0 8px 32px rgba(0,0,0,0.11), 0 2px 8px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.95)` | `0 8px 32px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)` | Pill nav box shadow |

Flutter equivalents (in `_FloatingNavBar`):
- Light: `Color(0xD7F7F8F4)` — alpha `0xD7` ≈ 84%
- Dark: `Color(0xE61E2828)` — alpha `0xE6` ≈ 90%

### Chart palette (`--chart-1` through `--chart-5`)
- Light mode: oklch hues at 75°, 150°, 230°, 50°, 340°.
- Dark mode: shifted hues for darker backgrounds.

### Store / category deterministic color palette

`ReceiptHistorySection` and `ReceiptStats` use `getStoreColor(name)` — a pure function that hashes the store name's char-codes to one of five tonal pairs:

| Index | Badge bg | Badge text | Example |
|---|---|---|---|
| 0 | `bg-emerald-100` | `text-emerald-700` | A–E names |
| 1 | `bg-sky-100` | `text-sky-700` | F–J names |
| 2 | `bg-violet-100` | `text-violet-700` | K–O names |
| 3 | `bg-orange-100` | `text-orange-700` | P–T names |
| 4 | `bg-rose-100` | `text-rose-700` | U–Z names |

Dark-mode equivalents use the `dark:` variant (`bg-emerald-900/30 text-emerald-300`, etc.).

### Flutter constants (mirror)
| Light | Dark |
|---|---|
| `primaryGreen #327F39` | `primaryGreenDark #A9E761` |
| `backgroundLight #EDF0E7` | `backgroundDark #171D1D` |
| `cardLight #F7F8F4` | `cardDark #1F2828` |
| `mutedLight #DDE1D5` | `mutedDark #2A3535` |
| `mutedFgLight #6B6B7B` | `mutedFgDark #8A9A8A` |
| `textPrimaryLight #1A1D1A` | `textPrimaryDark #E6EDE6` |
| `borderLight #DDE1D5` | `borderDark #2A3535` |
| `destructiveLight #D4183D` | `destructiveDark #FF453A` |

---

## 4. Spacing System

Tailwind v4 spacing scale (rem-based). The app primarily uses:

| Tailwind | px | Use |
|---|---|---|
| `space-1` | 4 | Tight icon gaps |
| `space-2` | 8 | Inline gaps |
| `space-3` | 12 | Card internal gaps |
| `space-4` | 16 | Default screen padding |
| `space-6` | 24 | Section spacing |
| `space-8` | 32 | Hero margins |

Flutter uses `EdgeInsets.all(8/12/16/24)` matching the same rhythm.

### Bottom padding rule (floating nav)

Because the nav bar floats above the screen, page content must reserve space beneath its lowest visible element:

- **Web:** `<main>` in `TabLayout` adds `pb-28` (112 px). Individual pages must **not** add their own `pb-24` or `pb-28`; that causes double-padding.
- **Flutter:** `Positioned.fill` child in `MainShell` adds `EdgeInsets.only(bottom: 90)`. Individual pages must **not** add equivalent bottom padding.

---

## 5. Border Radius

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | calc(--radius − 4px) ≈ 0.5rem | Buttons (small), chips |
| `--radius-md` | calc(--radius − 2px) | Inputs |
| `--radius-lg` | var(--radius) = 0.75rem | Cards, primary buttons |
| `--radius-xl` | calc(--radius + 4px) ≈ 1rem | Bottom sheets, dialogs |
| `rounded-2xl` | 1rem (16px) | Receipt cards, history rows |
| `rounded-3xl` | 1.5rem (24px) | Hero cards (e.g. Scan hero card) |
| `rounded-full` / 9999px | pill | Floating nav bar, action pill buttons, search bar, filter chips |

Flutter equivalent: `BorderRadius.circular(8/10/12/16/24)`.
Flutter pill equivalent: `BorderRadius.circular(9999)` (used on `_FloatingNavBar` via `ClipRRect`).

---

## 6. Grid / Layout System

- **Mobile-first.** Single column at <768 px.
- **Floating pill nav** (see §17) replaces a fixed-bottom tab bar. Content is padded below, not clipped by the nav.
- **Tablet/desktop (web).** Centered max-width content (`max-w-screen-md` for most screens; `max-w-screen-lg` for analytics).
- **List cards** stack vertically; full-width minus 16 px horizontal padding.
- **Modal sheets** (vaul on web, `showModalBottomSheet` in Flutter) attach to bottom, max 90% viewport height, rounded top corners 20 px.

### Global header (web)

`TabLayout` renders a sticky global slim header (height ≈ 48 px) above the `<main>` area:

```
┌──────────────────────────────────────────────────────────────┐
│  🐝 TrolleyBee (gradient text)          [user avatar ring]  │
└──────────────────────────────────────────────────────────────┘
```

- Background: `bg-card/80 backdrop-blur-sm` — frosted, sticks to top (`sticky top-0 z-40`).
- Logo: 28×28 px image + gradient text wordmark.
- Avatar: 32×32 px, `ring-2 ring-secondary`, shows first-initial fallback if no avatar URL.
- Individual tab pages do **not** render their own top header (removed to avoid duplication).

---

## 7. Component Library (shadcn/ui — Web)

44 Radix-based primitives in `src/app/components/ui/`. Each is restyled with Tailwind tokens.

### Inventory
`accordion, alert, alert-dialog, aspect-ratio, avatar, badge, breadcrumb, button, calendar, card, carousel, chart, checkbox, collapsible, command, context-menu, dialog, drawer, dropdown-menu, form, hover-card, input, input-otp, label, menubar, navigation-menu, pagination, popover, progress, radio-group, resizable, scroll-area, select, separator, sheet, sidebar, skeleton, sonner, switch, table, tabs, textarea, toggle, toggle-group, tooltip`

Plus utilities: `use-mobile.ts`, `utils.ts` (className merger using `clsx` + `tailwind-merge`).

### Notable composite components (TrolleyBee-specific)
| Name | File | Purpose |
|---|---|---|
| `TabLayout` | components/layout/TabLayout.tsx | Root shell: sticky header + scrollable main + floating glass pill nav. |
| `GroceryItemRow` | components/lists/GroceryItemRow.tsx | Item row with checkbox, emoji, name, qty, edit/delete affordances, drag handle. |
| `QuickAddBar` | components/lists/QuickAddBar.tsx | Type-to-add input with NL parsing + autocomplete. |
| `SmartSuggestions` | components/lists/SmartSuggestions.tsx | Autocomplete dropdown. |
| `RecurringSuggestions` | components/lists/RecurringSuggestions.tsx | Horizontal scroll of recurring items. |
| `BudgetTracker` / `BudgetIndicator` | components/lists/BudgetTracker.tsx | Progress bar + pill widgets. |
| `CompletionCelebration` | components/lists/CompletionCelebration.tsx | Confetti overlay when list is 100% checked. |
| `VoiceButton` | components/voice/VoiceButton.tsx | Floating mic FAB + transcript pill + parsed-item sheet. |
| `ReceiptScanner` | components/receipt/ReceiptScanner.tsx | Premium hero card + camera/upload CTA + phase indicator + editable preview. |
| `ReceiptHistorySection` | components/receipt/ReceiptHistorySection.tsx | Searchable, filterable receipt history with expandable cards + store avatars. |
| `ReceiptStats` | components/receipt/ReceiptStats.tsx | 2×2 gradient stat cards + ranked store list with letter avatars. |
| `OnboardingTutorial` | components/onboarding/OnboardingTutorial.tsx | 5-step swipe carousel. |
| `InviteQRCode` | components/settings/InviteQRCode.tsx | QR generator for invite codes. |

---

## 8. Buttons

### Variants
| Variant | Visual | Use |
|---|---|---|
| Primary | Solid `--primary` background, white/primary-foreground text | Main action per screen |
| Secondary | Solid `--secondary` background, dark text | Alternative actions |
| Outline | Transparent bg, `--border` outline, foreground text | Tertiary actions |
| Ghost | No bg, no border, foreground text | Inline links inside cards |
| Destructive | Solid `--destructive` background | Delete, irreversible actions |
| Icon-only | Square, padding-only | Tab bar, list-item edit |
| **Pill action** | `rounded-full` outline or filled, small padding | Receipt card actions (Share, Edit, Delete), filter chips |

Sizes:
- `sm` 32 px height
- `default` 40 px height (most CTAs)
- `lg` 48 px height (form submit / hero CTA)

### Scan hero button (ReceiptScanner)

The primary camera-capture CTA on the Receipt tab uses a distinct elevated style:
- **Camera button:** gradient fill (`linear-gradient(135deg, var(--primary), var(--primary-hover))`), white icon, colored glow `box-shadow`.
- **Gallery button:** tinted outline (`color-mix(in srgb, var(--primary) 20%, var(--border))`), no fill.

### Flutter mapping
- Primary → `ElevatedButton` styled via `elevatedButtonTheme` (primary background, w600 16 px label, 10 px radius).
- Outline → `OutlinedButton` with `borderLight/Dark`.
- Text-only → `TextButton` (primary green foreground).
- FAB → `FloatingActionButton.extended` for the +Create list shortcut.
- Circular add → `FilledButton` with `CircleBorder()` shape (used in list detail quick-add bar).

---

## 9. Forms

### Inputs
- Background: `--input-background` (filled style); border `--input` (transparent in light mode for floating effect on the filled background).
- Focus state: 2 px `--ring` outline.
- Error state: 2 px `--destructive` outline + helper text in destructive color.
- Label above input, 14 px / 500 weight.
- Helper text below, 12 px / muted color.

### Checkboxes
- Circular in item rows (24 px), green fill on checked with white check icon.
- Square in admin/setting toggles (16 px).

### Switches (`Switch`)
- Track: `--switch-background` off, `--primary` on.
- Thumb: white, with 200 ms ease transition.

---

## 10. Cards / Modals / Sheets

### Cards
- Background: `--card`.
- Border: 1 px `--border`.
- Radius: 12 px (`rounded-xl`) default; 16 px (`rounded-2xl`) for receipt history rows.
- Padding: 16 px.
- Shadow: none (flat).

### Hero cards
- Used on the Receipt Scan page as the primary CTA surface.
- Radius: 24 px (`rounded-3xl`).
- Background: `radial-gradient(ellipse at 70% 20%, color-mix(in srgb, var(--primary) 14%, transparent), transparent 60%), var(--card)`.
- Border: `1px solid color-mix(in srgb, var(--primary) 20%, var(--border))`.
- Box-shadow: soft glow using `color-mix(in srgb, var(--primary) 10%, transparent)`.
- Icon container: 64×64 px circle, green linear gradient, matching glow shadow.

### Bottom sheets
- Web: `vaul` (rounded top, drag handle, dark scrim).
- Flutter: `showModalBottomSheet` (rounded top 20 px, full-width).
- Max height: 90 vh.

### Dialogs (full modals)
- Centered on web (Radix dialog), bottom sheet on Flutter.
- Title 18 px / 600.
- Body 14 px.
- Actions: secondary on left, primary on right.

### Toasts
- Web: `sonner` library, positioned bottom-center, 4 s default duration.
- Flutter: `ScaffoldMessenger.of(context).showSnackBar(...)`.
- Variants: default (foreground/background), success (green), error (destructive), info (blue).

---

## 11. Interaction States

| State | Visual |
|---|---|
| Hover (web) | 10% darker bg, cursor pointer |
| Active / pressed | 20% darker bg, slight scale (0.98) via `motion` |
| Focus (keyboard) | 2 px `--ring` outline + offset 2 px |
| Disabled | 50% opacity, no-cursor, no event listeners |
| Loading | Spinner replaces label; button width preserved to avoid layout shift |
| Selected (tab, chip) | Solid primary background |

---

## 12. Animation & Motion Guidelines

| Pattern | Duration | Easing |
|---|---|---|
| Theme toggle (web) | 300 ms | ease-in-out (CSS transition on `*`) |
| Item check-off | 200 ms | ease-out (Flutter `AnimatedContainer`) |
| Bottom sheet open | 300 ms | spring (motion/vaul defaults) |
| Toast appear | 200 ms | ease-out |
| Onboarding carousel | swipe-following with rubber-band on edges (motion `useTransform`) |
| Voice transcript pulse | 1 s | ease-in-out infinite |
| Skeleton shimmer | 1.5 s | ease-in-out infinite (CSS `@keyframes shimmer`) |
| Confetti completion | 2 s | spring (one-shot) |
| **Nav tab switch** | 200 ms | ease (Flutter `AnimatedContainer` on icon circle + active dot) |
| **Receipt card expand** | 220 ms | ease-out (Framer Motion `AnimatePresence` on web; `ExpansionTile` on Flutter) |
| **Mic button state change** | 200 ms | ease (Flutter `AnimatedContainer` bg color + glow ring) |
| **Hero scan card appear** | 400 ms | spring (Framer Motion, web) |

Principle: motion is **fast** (<300 ms) and **purposeful**; the only continuous motion is loading/skeleton.

---

## 13. Accessibility Guidelines

### Color contrast
- All foreground/background pairs target WCAG AA (≥ 4.5:1 for body, ≥ 3:1 for large text).
- Primary green `#327F39` on `#EDF0E7` ≈ 4.6:1 — passes AA.
- Destructive `#D4183D` on `#EDF0E7` ≈ 4.7:1 — passes AA.

### Touch targets
- Minimum 44×44 px on mobile.
- Tab bar items: 56 px (the floating pill nav items are 50 px wide with `HitTestBehavior.opaque`; center Scan button is 46×46 px circle elevated above the pill).
- Checkbox tappable area: 32×32 px (visual 24 px).
- Mic button: 46×46 px (Flutter), 40×40 px (web).

### Keyboard navigation (web)
- All Radix primitives ship keyboard support (Tab, Arrow keys, Enter, Esc).
- Focus rings always visible (no `outline: none`).

### Screen readers
- Form inputs have explicit `<label>` association.
- Icon-only buttons have `aria-label` (e.g. mic button: "Start voice input").
- Live regions used for transcript updates (web).
- Flutter components inherit Material semantics by default.

### Language attribute
- `<html lang="en">` initially; updated to active language on switch (`document.documentElement.lang = …`).

### Outstanding accessibility work
- Full screen-reader audit pending.
- High-contrast theme option not yet implemented.
- Font-size scaling beyond OS default not yet tested.

---

## 14. Responsive Behavior

### Web
- ≥ 768 px: content gets a max-width and horizontal padding scales up. Floating pill nav remains centered with `width: min(calc(100% - 32px), 400px)`.
- ≥ 1024 px: side margins increase; cards may render 2-up on the lists home.
- Print: not styled (out of scope).

### Flutter
- Phones only (no tablet adaptive layout yet).
- Material 3 `MediaQuery` is consumed in `MainShell` for safe-area aware bottom nav: `bottom: 14 + MediaQuery.of(context).padding.bottom`.

---

## 15. Iconography

### Web
- **Primary set:** `lucide-react` (Lucide). Currently 60+ unique icons referenced.
- **Secondary set:** `@mui/icons-material` used on a few screens (legacy from Figma Make import; consolidation pending).
- **Size scale:** 16 px (inline with text), 20 px (default), 24 px (tab bar, icon-only buttons), 28 px (list card titles), 48–64 px (empty state hero).

### Flutter
- **Material Icons** built-in (auto tree-shaken in release).
- Sizes mirror web (16/20/24/28/48).
- Nav icons: 20 px (regular tabs), 22 px (center Scan tab elevated circle).

### Emoji-as-icon
- List icons: 🛒 🥗 🍕 🏠 💊 🎁 🐾 🌿
- Category icons: 🥛 (dairy), 🌾 (grains), 🥦 (veg), 🍎 (fruits), 🥩 (meat), 🐟 (seafood), 🥤 (bev), 🍿 (snacks), 🌶️ (spices), 🍞 (bakery), 🧊 (frozen), 🧹 (household), 🧴 (personal care), 👶 (baby), 📦 (other).
- Empty-state heroes: 🛒, 📊, 📸.

---

## 16. Dark / Light Mode Handling

### Storage
- Web: localStorage key `trolleybee-theme` with values `'light' | 'dark' | 'system'`.
- Flutter: `SharedPreferences` key `theme_preference` with the same values.

### Resolution
- `'system'` → reads `prefers-color-scheme` (web) or `MediaQuery.platformBrightness` (Flutter).
- Resolved theme drives the active class / `ThemeMode` enum.

### Transition
- Web: `.theme-transition` class on `<html>` triggers a 300 ms `transition: all` to soften the switch.
- Flutter: instant (no transition support on `ThemeData` switches; acceptable given screen size).

### Consistency
- All `theme.css` tokens have light + dark values; **no hardcoded hex in components** outside the token system.
- Flutter `AppTheme` mirrors all tokens; **no hardcoded hex in widgets** outside the token system.
- Glassmorphism tokens (`--nav-glass-*`) are defined in both `:root` and `.dark` — the pill nav adapts automatically.

---

## 17. Reusable UI Patterns

| Pattern | Where used |
|---|---|
| **Empty state card** with emoji + message + CTA | Lists home, list detail, analytics, receipt history. |
| **Pending vs Purchased sections** with header + count | List detail (web + Flutter). |
| **Bottom-anchored input bar** with circular FAB | List detail add-item, voice transcript editor. |
| **Phase indicator** (resizing → uploading → processing) | Receipt scanner. |
| **Refresh + cache-age** combo | AI Hub cards (web). |
| **Member chip row** with avatar + name + admin badge | Settings family list, list members manager. |
| **Budget progress** as horizontal bar with percent label | List detail, family budget card. |
| **Confirmation dialog** with destructive primary action | List delete, member remove. |
| **Snackbar after async action** | Item add, archive, scan-and-save. |
| **Floating glassmorphic pill nav bar** | Main shell (web: `TabLayout`; Flutter: `MainShell` + `_FloatingNavBar`). 5 tabs; center tab (Scan) elevated 14 px above pill with gradient circle + glow. Active tabs show tinted icon circle + dot indicator below label. |
| **Pull-to-refresh** | Lists home, list detail, analytics, receipt history (Flutter); web equivalent is invalidate-on-realtime-event. |
| **Voice mic button in add-item bar** | List detail (Flutter). Circular 46×46 px button; AnimatedContainer pulses with green glow ring when active. Hint text switches to `items.listening` while active; auto-stops after 3 s (stub — wire to `speech_to_text`). |
| **Store letter avatar with deterministic color** | Receipt history cards, ReceiptStats top-stores list. First character of store name in a tinted circle; color hash consistent for same store across sessions. |
| **Premium scan hero card** | ReceiptScanner. `rounded-3xl`, radial-gradient tint, large icon container with glow, gradient-filled Camera CTA button. |
| **2×2 gradient stat cards** | ReceiptStats. Four metric cards each with a distinct color pair (emerald/sky/violet/orange), colored icon badge, large number, caption. |
| **Receipt expand/collapse card** | ReceiptHistorySection. `rounded-2xl` card, animated ChevronDown rotation, `AnimatePresence` reveal of line items with check circles. |
| **Global sticky header with logo + avatar** | Web `TabLayout`. `bg-card/80 backdrop-blur-sm`, gradient wordmark, user avatar with ring. |

---

## 18. Tone of Voice (Microcopy)

- **Friendly, second-person:** "No lists yet — create one to get started!"
- **No exclamation overload:** one per screen at most.
- **Specific over generic:** "Couldn't read a receipt from this image" beats "Error".
- **Localized to active language** for every user-facing string (i18n).
- **Avoid jargon:** "Family group" rather than "tenant" or "workspace".

### i18n keys added in this update

| Key | Used in |
|---|---|
| `items.listening` | Flutter list detail — mic button hint text while voice is active |

---

## 19. Inconsistencies & Tech Debt (to fix)

| Issue | Where | Action |
|---|---|---|
| MUI + shadcn co-exist on web | Settings + a few screens still import `@mui/material` | Consolidate on shadcn |
| Some Flutter dialogs hardcode English | List delete confirm: "Delete '{name}'? This cannot be undone." | Localize via `l.t(...)` |
| Two icon libraries on web | `lucide-react` + `@mui/icons-material` | Pick lucide and migrate |
| Flutter doesn't surface drag-to-reorder | Items can't be reordered visually | Add `ReorderableListView` |
| Color references in raw hex inside components | A handful of feature files still use `Colors.green`, `Colors.blue` | Move to theme tokens |
| `withValues(alpha:)` adoption in progress | Most Flutter files now use `withValues(alpha:)` (Flutter 3.29+). A handful of older files may still call `withOpacity`. | Grep for `withOpacity` and migrate; `withValues` is the standard going forward. |
| Currency symbol hardcoded `$` in a few Dart files | `analytics_page.dart`, item edit dialog | Replace with `₹` and a `formatCurrency()` util |
| Voice mic in Flutter list detail is a stub | `_toggleVoice()` simulates 3 s listening with no actual STT | Wire up `speech_to_text` package |

---

## 20. Design System Source

The visual design reference for this system was generated from a bundled design file (`trolleybee-design-system/`) containing:

```
chats/
  chat1.md          — Annotated design conversation (nav, voice, receipts, avatars, dark mode)
project/
  README.md         — Brand spec: colors, typography, spacing, radii
  ui_kits/
    web/
      components.jsx  — TabBar, QuickAddBar, token system (TB_LIGHT / TB_DARK)
      screens.jsx     — UserAvatar, ScannerScreen, ReceiptCard, ListsHomeScreen
    flutter/          — Flutter widget reference (MainShell, ListDetailPage patterns)
```

Key design decisions extracted from `chat1.md`:
- Floating glass pill nav with elevated center Scan button.
- Avatar-first headers (user photo/initial in top-right of every screen).
- Receipt management dashboard with gradient stat cards and deterministic store colors.
- Voice input as a prominent in-context control (not a hidden FAB).
- Full light and dark mode support for every surface including glassmorphism overlays.
