> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Feature 12 — UI/UX Design System: Liquid-Glass Cards, Tiles and Map-First Dashboard (Web, with mobile notes)

**Status:** Phases 1–4 and the CSS part of 5 implemented on `feature/12-ui-ux-design-system` (2026-12-19). Token values stay PROPOSED until Figma/team approval (see `ui-context.md` §1). Implementation notes are in §18.
**Scope:** `apps/web` presentation layer only (tokens, shell, cards, tiles, dashboard layout, map framing, motion). No API, schema or business-logic change. Mobile (Expo/React Native Paper) gets the principles in §14, not a pixel spec.
**Builds on:** Feature 05 (map), Feature 11 (role dashboards, dark mode, i18n). Does not replace them; it defines how they look and feel.
**Updated:** 2026-12-19

## 1. Goal

One consistent, calm, premium look for Rent & Nest: frosted-glass floating layers, white card and tile surfaces, a large beautiful map that is a first-class part of the dashboard, and smooth ease-in/ease-out motion. It must stay fast, readable, accessible and free of overflow on every screen size, in English and Bangla, light and dark.

## 2. Ground rules

- Read first: `AGENTS.md`, `docs/ui-context.md`, `docs/code-standards.md`, specs 05 and 11.
- **Only the 8 brand colours** (§4). Glass tints, shadows, gradients and borders are *mixes of those 8* (as `theme.css` already does). No new hues.
- Reuse what exists: shadcn/ui primitives, Leaflet map, `app/theme.css` dark theme, `shared/i18n`, `shared/ui`, `shared/shell`. **No new dependency** is required; animation is CSS (optional: View Transitions API where supported, progressive enhancement).
- Presentation only. Do not change data fetching, routes or permissions.
- Every effect has a fallback (§12). If an effect hurts legibility, speed or accessibility, the effect loses.

## 3. Research summary and what we took from it

Sources are listed in §16. Items from vendor blogs are marked *(secondary)*; treat those as directional.

### 3.1 Liquid Glass and glassmorphism

| Finding | Source | Decision for us |
|---|---|---|
| Apple's Liquid Glass is a distinct functional layer for **controls and navigation** floating above content; content itself uses standard materials. Transient controls are the exception. | Apple HIG Materials, WWDC25 | **Glass on the floating layer** (header, sidebar, filter bar, map overlays, sheets, toasts, popovers). **Listing cards stay White** (this also matches `ui-context.md`: White for listing cards). |
| Glass on scrolling content collides with the navigation layer. | WWDC25 lab summary | Never put glass cards inside glass panels (no glass-on-glass). One glass level per region. |
| Legibility needs a dimming/scrim layer or high-opacity "regular" glass; "clear" glass needs care. | Apple | Only the **regular (frosted, ≥ 62% opaque)** variant; text on glass always sits on a scrim (§5.3). |
| Glass makes contrast unpredictable over busy backgrounds; test the worst case behind it. Automated contrast checkers can miss `backdrop-filter`. | NN/g, Axess Lab, Mozilla bug *(single report)* | Contrast is verified against the **worst backdrop** (map, photo) manually; glass opacity floors are set so text passes without the blur. |
| `prefers-reduced-transparency` (Chrome 118+) and `prefers-reduced-motion` are the standard fallbacks. | Chrome developers | Both implemented (§12). |

### 3.2 Map + list (what Airbnb/Zillow-style products converge on)

- Baymard found users do not find a separate "Map view" link when results default to a list; a **side-by-side split view** is recommended.
- Hovering a list item highlights its pin and vice-versa; show the **count of results in view**; offer "Search this area" (or an auto-update toggle) when the map moves. Primary Airbnb/Zillow documentation was not found; these come from Baymard plus *(secondary)* write-ups.
- On narrow screens use a **List / Map switch**, not both squeezed.

### 3.3 Laws and principles applied

| Law / principle | What it means here |
|---|---|
| **Fitts's Law** | Primary actions are large (≥ 44 px), placed near the thumb/cursor path; map zoom/locate controls sit at the map edge, not under glass chrome. |
| **Hick's Law** | Few choices per view: ≤ 5 top-level nav items, filters collapse into one "Filters" tile with progressive disclosure, one primary button per card. |
| **Miller's Law / chunking** | Information grouped into tiles of ≤ 7 data points; long forms split into steps. |
| **Jakob's Law** | Familiar patterns: search bar at top, price + rating on cards, heart to save, bottom tab bar on mobile, split map/list. |
| **Law of Proximity / Common Region / Similarity** | Related data shares a tile; same tile shape = same kind of thing; consistent 8 px grid. |
| **Aesthetic–Usability Effect** | Polished glass/motion raises perceived usability, but only if it never costs clarity. |
| **Doherty Threshold (< 400 ms)** | Feedback within 100 ms (press state), transitions 120–320 ms, skeletons for anything slower; never block on animation. |
| **Von Restorff (isolation) effect** | One Forest Green primary action per region; Warm Sand reserved for the single highlight (offer/new). |
| **Serial Position Effect** | Most important tiles first and last (search/summary first, map right beside it, key actions at the end). |
| **Peak–End Rule** | Success states (booking confirmed, listing published) get a considered, calm celebratory moment. |
| **Zeigarnik / Goal-Gradient** | Progress bars for onboarding, host application, listing completeness. |
| **Postel's Law** | Forgiving inputs (phone/price formats, ৳ and Bangla digits), clear inline errors. |
| **Tesler's Law** | Complexity (availability rules, fees) handled by the system, shown simply. |
| **Parkinson's Law / Occam** | Prefill, remember last mode/filters, drop optional fields. |
| **Nielsen's 10 heuristics** | Visible system status (loading/booking state), match real world, user control (undo, cancel), consistency, error prevention (confirm destructive actions), recognition over recall, flexibility, minimalism, plain-language errors, help. |
| **Gestalt: figure/ground, closure** | Glass floats above content; the map is "ground", tiles are "figure". |
| **WCAG 2.2 AA** | Contrast 4.5:1 text, 3:1 large text/UI; 24 px minimum target (we use 44 px); focus visible and not obscured; reduced motion. |
| **Material 3 / Apple HIG motion** | Motion is purposeful (orient, confirm, relate); standard easing; short durations; no decoration that delays tasks. |

## 4. Colour system (official, unchanged)

| Token | HEX | Role in this design |
|---|---|---|
| `--forest` | `#234B40` | Primary buttons, logo, active nav, key icons, focus ring |
| `--sage` | `#A8B9A0` | Secondary accents, badges, selected chips, ambient glow |
| `--ivory` | `#F6F4ED` | Page background |
| `--soft` | `#E5E9E0` | Secondary sections, filter band, category tiles, skeleton base |
| `--sand` | `#D9A66F` | Rare highlight (offer, "new", one pin state). Never a large area |
| `--charcoal` | `#252A27` | Headings, body text |
| `--muted` | `#68736B` | Secondary text |
| `--white` | `#FFFFFF` | Cards, inputs, modals |

### 4.1 Contrast reality check (computed, WCAG relative luminance)

| Pair | Ratio | Verdict / rule |
|---|---|---|
| Charcoal on Ivory / White | 13.3 / 14.6 | All text sizes |
| Forest on White / Ivory / Soft Sage | 9.8 / 8.9 / 7.9 | All text sizes; primary links |
| White on Forest | 9.8 | Primary button label |
| Muted on White | 4.94 | OK for body text |
| Muted on Ivory | **4.49** | Just under 4.5. Use only at ≥ 18 px, or ≥ 14 px bold; otherwise use Charcoal |
| Muted on Soft Sage | **4.01** | Fails for small text. Use Charcoal on Soft Sage |
| Forest on Sage | 4.7 | OK for badge text |
| Charcoal on Sage / Sand | 7.0 / 6.7 | Use Charcoal text on Sage and Sand fills |
| White on Sage / Sand | **2.08 / 2.18** | **Never** white text or icons on Sage or Sand |
| Sand as text on White/Ivory | ≈ 2.2 | **Never** use Sand as text; fills and borders only |

Rule: status is never conveyed by colour alone (always icon + label).

### 4.2 Glass tints and shadows (mixes of the 8, all PROPOSED)

```css
:root{
  --glass-bg:        color-mix(in srgb, #FFFFFF 68%, transparent);   /* regular glass */
  --glass-bg-strong: color-mix(in srgb, #FFFFFF 82%, transparent);   /* over map/photos, sheets */
  --glass-tint:      color-mix(in srgb, #E5E9E0 40%, transparent);   /* soft-sage wash */
  --glass-border:    color-mix(in srgb, #FFFFFF 70%, transparent);   /* 1px light edge */
  --glass-edge-dark: color-mix(in srgb, #234B40 14%, transparent);   /* hairline outside */
  --shadow-sm: 0 1px 2px color-mix(in srgb,#234B40 10%,transparent);
  --shadow-md: 0 8px 24px color-mix(in srgb,#234B40 12%,transparent);
  --shadow-lg: 0 20px 48px color-mix(in srgb,#234B40 16%,transparent);
  --blur: 16px;   /* 12px on mobile, 8px low-power */
}
:root[data-theme="dark"]{
  --glass-bg:        color-mix(in srgb, #234B40 70%, transparent);
  --glass-bg-strong: color-mix(in srgb, #234B40 86%, transparent);
  --glass-tint:      color-mix(in srgb, #A8B9A0 10%, transparent);
  --glass-border:    color-mix(in srgb, #A8B9A0 28%, transparent);
  --glass-edge-dark: color-mix(in srgb, #252A27 40%, transparent);
}
```

Dark theme extends the existing `theme.css` swap (Charcoal page, Forest surfaces, Ivory text, Sage accent).

## 5. Glass rules

### 5.1 Where glass is allowed
| Allowed (floating layer) | Not allowed |
|---|---|
| Top header, left sidebar (desktop), bottom tab bar (mobile) | Listing/venue cards, list rows, tables, forms (they stay **White**) |
| Search/filter bar over the map, map control cluster, map "results in view" pill, map pin popover | Body text blocks, long articles |
| Modals/sheets/popovers, toasts, dropdowns | Glass inside glass |
| Hero search tile on the landing page | Full-page glass backgrounds |

### 5.2 Glass needs something behind it
A frosted panel over flat Ivory looks invisible. Provide an **ambient background layer** (fixed, behind everything, `pointer-events:none`, `aria-hidden`): two or three large blurred radial blobs using Sage (14%), Soft Sage (60%) and, very faintly, Forest (6%). It never animates by default (a slow 40 s drift is allowed only when `prefers-reduced-motion: no-preference` and the tab is visible). The map itself is the main "backdrop" for map overlays.

### 5.3 Recipe (one utility class, not copy-pasted CSS)
```css
.glass{
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(var(--blur)) saturate(1.4);
          backdrop-filter: blur(var(--blur)) saturate(1.4);
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-md), inset 0 1px 0 color-mix(in srgb,#fff 60%,transparent), 0 0 0 1px var(--glass-edge-dark);
  border-radius: var(--r-lg);
}
.glass--strong{ background: var(--glass-bg-strong); }
@supports not (backdrop-filter: blur(1px)){ .glass{ background: var(--white); } }
```
Rules: ≥ 62% opacity (regular glass); text on glass is Charcoal at full strength (never Muted); over photos/map add `--glass-bg-strong`; max **3 glass surfaces visible at once** on a phone (performance); no `backdrop-filter` on elements that scroll or animate their size; use `transform`/`opacity` for motion instead.

### 5.4 Liquid feel (subtle, not gimmicky)
- Specular edge: the 1 px inner highlight above.
- Press response: glass buttons scale to 0.97 on press and spring back (§9).
- Active nav indicator is a glass "pill" that slides between items (transform only).
- A soft sheen sweeps across a card once on hover (desktop only, 600 ms, `opacity`+`transform`, disabled under reduced motion).

## 6. Layout system

### 6.1 Grid and spacing
- 8 px base (4 px half-step). Scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Page max width **1440 px**, centred; gutters 16 (phone) / 24 (tablet) / 32 (desktop).
- Radius: 12 (inputs/chips), 20 (cards/tiles), 28 (panels/sheets), 999 (pills).
- Icons: one set only (the project's existing set; **do not add another**), 20 px in tiles, 24 px in nav, 1.75 px stroke.

### 6.2 Breakpoints
| Name | Width | Layout |
|---|---|---|
| `sm` | < 640 | Single column, bottom tab bar, List/Map switch |
| `md` | 640–1023 | Two-column tiles, collapsible map panel under the main section |
| `lg` | 1024–1279 | Main column + map side by side (map ≈ 42%) |
| `xl` | ≥ 1280 | Sidebar + main column + larger map (map ≈ 44%) |

### 6.3 No-overflow contract (applies to every card, tile and page)
1. Every grid track is `minmax(0, 1fr)`; every flex child that holds text has `min-width: 0`.
2. Card grids use `repeat(auto-fill, minmax(min(100%, 260px), 1fr))`, so a card can never be wider than its container.
3. Text: titles `line-clamp: 2`, descriptions `line-clamp: 3`, single-line labels use `text-overflow: ellipsis`; long unbroken strings use `overflow-wrap: anywhere`. A full title is available via tooltip/`title` and the detail page.
4. Media uses a fixed `aspect-ratio` (4/3 cards, 16/9 hero) with `object-fit: cover`; never intrinsic size.
5. Rows of chips/filters **wrap**; horizontal scroll is allowed only for a deliberate carousel with `scroll-snap`, visible edge fade and keyboard support. No accidental horizontal page scroll at 320 px (test target).
6. Prices and counts use tabular numerals and fixed slots, so layout does not shift when numbers change (including Bangla digits, which are wider).
7. Card **height is content-driven but equalised per row** (`grid-auto-rows: 1fr` where rows are visual, otherwise `align-items: stretch`); footers are pinned with `margin-top: auto`.
8. Use container queries (`container-type: inline-size`) so a card adapts to its own width, not the viewport (the same card appears in the list column and the narrow map popover).
9. The page never scrolls inside two nested vertical scrollers except the deliberate one: the **main column scrolls, the map stays sticky** (§7).
10. Bangla is ~20–30% longer than English: every tile is designed with the longer string and tested in both languages.

## 7. Dashboard layout (map as a first-class citizen)

### 7.1 Desktop (≥ 1024) — three zones
```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [glass header]  logo · search · Customer/Host switch · EN/বাং · theme · avatar │
├────────┬─────────────────────────────────────────┬───────────────────────────┤
│ glass  │ Greeting + Search tile (glass hero)     │                           │
│ side-  │ ┌ Quick stats tiles (4, one row) ─────┐ │   MAP  (sticky, rounded   │
│ bar    │ ├ Filter chips (Soft Sage band) ──────┤ │   28px, fills full height │
│ (xl)   │ ├ "Near you" listing cards grid ──────┤ │   of viewport minus       │
│        │ ├ Saved / Upcoming visits tiles ──────┤ │   header)                 │
│        │ └ Recommended, Fun fact (optional) ───┘ │   glass overlays inside:  │
│        │   (main column scrolls)                 │   search-this-area, count │
│        │                                         │   pill, layer toggle,     │
│        │                                         │   locate, zoom, legend    │
└────────┴─────────────────────────────────────────┴───────────────────────────┘
```
- Map column: `position: sticky; top: calc(header + 16px); height: calc(100dvh - header - 32px)`. It is a tile like any other (28 px radius, `--shadow-lg`), not a full-bleed leftover.
- Main column and map are one CSS grid: `grid-template-columns: minmax(0,1fr) minmax(360px, 44%)` (xl), `minmax(0,1fr) minmax(320px, 42%)` (lg).
- Right-side placement matches Feature 11 decision 2. The map is **visible without scrolling on first paint**.
- **Expand**: a glass "Expand map" button animates the map to ~70% width while the list becomes a narrow rail (FLIP/`transform` animation, 320 ms). `Esc` or the same button returns.
- **Linked behaviour (Baymard / split-view convention):** hover or focus a card → its pin lifts and gets a Forest halo; click/hover a pin → the card scrolls into view and highlights; pins and cards share one selected id.
- **Search this area** pill appears only after the user pans/zooms (debounced 400 ms); it shows "N places in this area". An "Update as I move" toggle is off by default so the list never changes unexpectedly (user control).
- Keeps the fixed **1 km** radius circle, "Use my location", and pins with type icon + price from Feature 11.

### 7.2 Tablet (640–1023)
Main section first, then the map as a full-width 16:10 tile (min-height 360 px) with an "Expand" button that opens it as a full-screen glass sheet. A sticky glass "Map" chip keeps it one tap away.

### 7.3 Phone (< 640)
- Bottom glass tab bar (5 max): Home, Explore, Map, Saved, Profile. Active tab = Forest icon + glass pill.
- **List / Map segmented switch** (not both). Map is full-height with a draggable glass **bottom sheet** (peek 96 px → half → full) listing cards; the sheet snaps with ease-out. Back button/gesture closes the sheet before leaving the page.
- Filters open as a glass sheet; the primary "Show N places" button is sticky at the bottom.
- Thumb zone: primary actions in the lower third, map controls on the right edge above the sheet.

### 7.4 Per-role dashboards (Feature 11) in this system
| Role | Tiles (in order of priority) |
|---|---|
| Customer `/dashboard` | Search tile → stats (Saved, Upcoming visits, Bookings, Unread) → Near you (cards + map) → Recent activity → Recommended |
| Host `/host` | Status/next-step tile (application or "what needs attention") → stats (Active listings, Inquiries, Bookings, Rating) → My Listings / Venues / Experiences tiles → Map of own listings |
| Admin `/admin` | Queue tiles (Pending providers, Flagged listings) → stats → Activity/audit log. Map optional (listing locations for moderation) |
Cards for data with no API yet use the standard **Coming soon** tile (same size, dashed Sage border, icon, one line), so the layout never jumps.

## 8. Components

All built on shadcn/ui primitives (web) with project tokens. One component per concept; no per-page variants.

### 8.1 Surfaces
| Component | Surface | Notes |
|---|---|---|
| `ListingCard` | White, radius 20, `--shadow-sm` → `--shadow-md` on hover | 4:3 cover, heart (glass circle, top-right), type badge (Sage fill, Charcoal text, top-left), title (2 lines), location + distance (Muted on White), facilities (≤ 3 icons + "+N"), price (Forest, tabular), rating. Whole card is one link; heart and secondary actions are separate targets |
| `StatTile` | White (or Soft Sage band), radius 20 | Icon in Sage circle, big number (tabular), label, optional delta; count-up on first view (≤ 600 ms, skipped under reduced motion) |
| `ActionTile` | White, radius 20 | Icon, title, one line, chevron; the whole tile is the target |
| `CategoryTile` | Soft Sage, radius 20 | Icon + label; selected = Forest fill + White text |
| `GlassPanel` | `.glass` | Floating layer only (§5.1) |
| `MapShell` | White ring 6 px + radius 28 | Hosts Leaflet and glass overlays |
| `EmptyState`, `ErrorState`, `Skeleton`, `ComingSoon` | White / Soft Sage | Same footprint as the content they replace |

### 8.2 Controls
- **Buttons** (height 44; 36 compact): *Primary* Forest fill + White text; *Secondary* White fill + Forest text + 1 px Forest border; *Glass* on floating layers; *Tertiary* text + Forest; *Destructive* White fill + Charcoal text + icon, confirm dialog (no new red; uses existing `--danger` token). One primary per region.
- **Inputs** White fill, 1 px `--line`, radius 12, label always visible above, helper/error text below, focus = 2 px Forest ring + 2 px offset (never hidden behind glass).
- **Chips/filters** Soft Sage idle, Forest selected, wrap not scroll.
- **Badges** Sage fill + Charcoal text; Sand badge only for the single "Offer/New" highlight per card.
- **Toasts** glass, bottom-center (top on phone), auto-dismiss 5 s, pause on hover/focus, `role="status"`.
- **Modals** White (not glass) content over a dimmed scrim; sheets on phone slide up.

### 8.3 Map visual design (PROPOSED)
- Tiles: keep the existing OSM tiles, softened with a CSS filter (slightly desaturated and warmed toward Ivory in light mode); dark mode keeps the existing inverted-tile filter in `theme.css`.
- Pins: rounded-teardrop, **White body + Forest border + type icon + price label** (Feature 11); selected pin = Forest fill, White text, scales 1.12 and lifts with shadow; **at most one Sand pin state** (e.g. special offer). Cluster markers are Forest circles with White count; they expand with a 200 ms scale/fade.
- User location: Forest dot with a soft Sage pulse ring (pulse off under reduced motion). 1 km circle: Sage 18% fill, Forest 60% dashed stroke.
- Overlays (all `.glass`): search-this-area pill (top-center), results count (top-left), layer/nearby-facilities toggle, locate, zoom (right edge), legend (collapsed by default). Controls are ≥ 44 px, never covering more than ~20% of the map area at once.
- Popover (pin click) = a mini `ListingCard` (container-query compact variant) in a glass popover; arrow points at the pin; closes with `Esc`/tap outside.
- Attribution stays visible (licence requirement) and legible (small glass pill, bottom-left).

## 9. Motion

### 9.1 Principles
Purposeful (orient, relate, confirm), quick, interruptible, and never required to understand the UI. Easing is **ease-in-out for moving between states, ease-out for things entering, ease-in for things leaving**.

### 9.2 Tokens (PROPOSED)
```css
:root{
  --ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);   /* standard: A → B on screen */
  --ease-out:    cubic-bezier(0.0, 0, 0.2, 1);   /* entering, expanding */
  --ease-in:     cubic-bezier(0.4, 0, 1, 1);     /* exiting, collapsing */
  --ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1); /* press-release, pin select only */
  --d-fast: 120ms;  --d-base: 220ms;  --d-slow: 320ms;  --d-page: 400ms; /* hard ceiling */
}
```

### 9.3 What animates
| Interaction | Effect | Duration / easing |
|---|---|---|
| Hover card (desktop) | lift 2 px, shadow sm → md, cover zooms 1.03 | 220 ms ease-in-out |
| Press (any button/tile) | scale 0.97 | 120 ms ease-in-out; release spring |
| Page content in | tiles fade + rise 8 px, **stagger 40 ms**, max 8 items then rest appear together | 280 ms ease-out |
| Route change | cross-fade main column (View Transitions where supported) | 220 ms |
| Modal / sheet | scrim fade; sheet slides up | enter 320 ms ease-out, exit 220 ms ease-in |
| Nav active pill | slides between items | 280 ms ease-in-out |
| Map fly-to / expand | `flyTo` ≤ 600 ms; panel resize 320 ms | ease-in-out |
| Pin select | scale 1.12 + lift | 160 ms spring |
| Heart/save | fill with small pop; optimistic update | 200 ms; revert with toast if API fails |
| Skeleton | soft shimmer (Soft Sage → White) | 1.4 s loop, off under reduced motion |
| Counters | count-up once per session | ≤ 600 ms |

Rules: animate only `transform` and `opacity` (never `width/height/top/left`); no animation longer than 400 ms in UI feedback; nothing loops except skeleton and the optional ambient drift/location pulse; never block input while animating.

## 10. Typography (PROPOSED — Figma owns the final choice)
- One sans family with Latin **and Bangla** coverage, self-hosted via `next/font` (e.g. Inter for Latin + Hind Siliguri or Noto Sans Bengali for Bangla — confirm in Figma).
- Scale (rem): 12 / 14 / 16 (body) / 18 / 20 / 24 / 32 / 40; line-height 1.5 body, 1.2 headings, **1.7 for Bangla**; weights 400 / 500 / 600 only.
- Headings Charcoal, body Charcoal, secondary Muted (subject to §4.1). Body ≥ 16 px; no text under 12 px.
- Tabular numerals for prices, stats and times. Format with `Intl` (`bn-BD` digits on Bangla).

## 11. Usability patterns from the best products

1. **Search first.** A prominent search tile (location, dates/type, budget) on the dashboard and landing page; recent searches and "Use my location" inside it.
2. **Progressive disclosure.** Top filters (type, price, beds) visible; the rest behind "More filters". Show active filter count and a one-tap "Clear".
3. **Trust signals near the price/decision:** verified-host badge, rating + count, exact-vs-approximate location note, clear fees.
4. **Skeletons, not spinners,** for lists and maps; optimistic UI for save/favourite.
5. **Persistent context:** remember last mode, filters, map position and scroll position when returning from a detail page.
6. **Clear status language** for bookings/inquiries/visits with one shared badge component (icon + label + colour).
7. **Forgiving errors:** inline, specific, with the next action ("Retry", "Edit dates"); never a bare "Something went wrong".
8. **Confirm only the consequential:** cancel booking, delete listing, payment; allow undo for the rest.
9. **Empty states teach:** illustration-free, one sentence + one action ("Save places to compare them later").
10. **Keyboard and screen-reader parity:** every map action also exists as a list action; pins are focusable; "N results" announced via `aria-live="polite"`.
11. **Performance is UX:** target LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1; images via `next/image` with sizes; map tiles lazy; the map component is dynamically imported with a same-size skeleton so the layout does not jump.

## 12. Accessibility, fallbacks and performance budget

- **Contrast:** AA minimums; verify text on glass against the worst backdrop (a bright photo and a dense map area), not only the ideal one. Do not trust automated checkers for `backdrop-filter` areas.
- **Reduced transparency / no blur support:** `@media (prefers-reduced-transparency: reduce)` and `@supports not (backdrop-filter…)` → `.glass` becomes opaque White (Forest in dark), no blur, keep borders and shadows.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` → transitions ≤ 1 ms or opacity-only, no stagger, no shimmer, no pulse, no count-up, no ambient drift, `flyTo` becomes an instant `setView`.
- **High contrast / forced colours:** keep borders on every card and glass panel; do not rely on shadow.
- **Focus:** 2 px Forest ring (Sage in dark) with 2 px offset on every interactive element; `scroll-padding` so sticky glass bars never hide the focused element (WCAG 2.2 Focus Not Obscured).
- **Targets:** ≥ 44 × 44 px on touch, with ≥ 8 px between targets.
- **Semantics:** headings in order, landmarks (`header`, `nav`, `main`, `aside` for the map region labelled "Map"), `aria-current="page"` on active nav, map region has a keyboard-skip link.
- **Language:** `<html lang>` follows the language switch (`en` / `bn`).
- **Perf budget:** ≤ 3 simultaneous `backdrop-filter` surfaces on phones, `--blur` drops to 8 px on low-power/`save-data`; no layout-triggering animations; JS added by this feature ≤ 15 KB gzipped (CSS-first).

## 13. States every screen must have
Loading (skeleton matching final layout), empty, error (with retry), success, disabled, offline (banner, cached list stays), and permission-denied for location (map falls back to Dhaka with "Use my location" retry) — as in `ui-context.md` §5, now with concrete visuals above.

## 14. Mobile app notes (React Native Paper)
- Same tokens (colour, radius, spacing, motion durations); native navigation (tab bar, stack) rather than copying web chrome.
- Glass: use platform blur only where it is cheap and legible (iOS tab bar/sheets via the platform blur); Android uses the opaque fallback. Do not copy hover effects.
- Map screen: full-bleed map + draggable bottom sheet with the same snap points as §7.3.
- Detailed mobile screens belong in Feature 04's follow-ups.

## 15. Implementation plan and acceptance

### 15.1 Suggested file placement (inspect first; follow existing structure)
| What | Where |
|---|---|
| Design tokens (colour mixes, radius, spacing, shadows, motion, blur) | `apps/web/app/tokens.css` (new), imported in `app/globals.css`; dark overrides stay in `app/theme.css` |
| `.glass`, reduced-motion/transparency blocks | `apps/web/app/glass.css` (new) |
| Ambient background | `apps/web/shared/ui/ambient-background.tsx` (new, server component, CSS only) |
| `GlassPanel`, `StatTile`, `ActionTile`, `CategoryTile`, `EmptyState`, `ComingSoon`, `Skeleton` | `apps/web/shared/ui/` |
| `ListingCard` (container-query aware) | existing listing card in `features/listings/`, restyled, not duplicated |
| Dashboard grid + sticky map shell | `features/dashboard/` and `features/map/` (reuse `map-search.tsx`) |
| Shell (glass header, sidebar, bottom tabs) | `shared/shell/` |

### 15.2 Phases (each independently shippable)
1. **Tokens + glass + motion utilities**, reduced-motion/transparency fallbacks, ambient layer.
2. **Shell:** glass header, sidebar (xl), bottom tab bar (phone), language/theme/mode controls.
3. **Cards and tiles:** `ListingCard`, stat/action/category tiles, skeletons, empty/error states, no-overflow contract applied.
4. **Dashboard layout + map:** grid, sticky map tile, overlays, linked hover/selection, search-this-area, expand, phone bottom sheet.
5. **Polish:** page-in stagger, route transitions, count-ups, micro-interactions; remove anything that fails the checklist below.

### 15.3 Acceptance checklist
- [ ] Only the 8 brand colours (plus mixes of them); no new hues.
- [ ] No horizontal scroll at 320, 375, 768, 1024, 1440 and 1920 px; no clipped or overlapping card text in **English and Bangla**, light and dark.
- [ ] Map visible on first paint on desktop; sticky; hover/selection link works both ways; phone has a List/Map switch with a bottom sheet.
- [ ] Glass only on the floating layer; no glass inside glass; ≥ 62% opacity; text on glass passes 4.5:1 against the worst backdrop.
- [ ] `prefers-reduced-motion` and `prefers-reduced-transparency` verified in the browser; browsers without `backdrop-filter` fall back to opaque.
- [ ] All transitions use the §9.2 easing tokens, ≤ 400 ms, animate only `transform`/`opacity`.
- [ ] Every interactive element ≥ 44 px, has a visible focus ring, and works with the keyboard; screen-reader labels on map controls and pins.
- [ ] Loading, empty, error and "Coming soon" states exist for every tile that loads data.
- [ ] Lighthouse (mobile): Accessibility ≥ 95, CLS ≤ 0.1; LCP ≤ 2.5 s on the dashboard with cached data.
- [ ] `pnpm typecheck`, `pnpm lint` and web tests pass; checks reported with actual output.

## 16. Open decisions for the team
1. Confirm or replace the PROPOSED typography (Latin + Bangla families) in Figma.
2. Confirm the glass-only-on-floating-layer rule (cards stay White) versus glass cards. This spec recommends the former for legibility and brand fit.
3. Approve the ambient background (mixes of brand colours) or keep the page flat Ivory.
4. Approve the proposed map pin and cluster styling and the single Sand pin state.
5. Is the "Update as I move" toggle wanted at launch, or only "Search this area"?
6. Figma URL and frames to attach once the visual design exists (`ui-context.md` §10).

## 18. Implementation notes (2026-12-19)
- Added: `app/tokens.css`, `app/styles/` (one file per layer, entry `index.css`) (glass utility, ambient layer, shell, cards/tiles, dashboard map tile, phone tab bar, motion, accessibility fallbacks), `shared/ui/ambient-background.tsx`, `shared/shell/bottom-tabs.tsx`, "Expand map" button in `nearby-panel.tsx`, `InvalidateOnResize` in `base-map.tsx`, i18n keys `nav.home`, `map.expand`, `map.collapse`.
- Typography: the project already ships Plus Jakarta Sans (Latin) and Hind Siliguri (Bangla); the spec keeps them, so open decision 1 is resolved unless Figma says otherwise.
- Existing class names were restyled rather than renamed, so no page markup changed.
- Not done: card-to-pin hover linking on the dashboard (the dashboard cards and the map pins come from different data sources), "Search this area" on the dashboard map, and the draggable phone bottom sheet (the map is the existing collapsible block). The expand animation uses `grid-template-columns`, a small, deliberate exception to "transform/opacity only".
- Not verified: signed-in dashboards in a browser (no Clerk session available here). Verified: signed-out landing at 1440 px and 500 px in headless Chrome, light and dark.

### 18.1 Component library pass (2026-12-19)
- New shared library under `apps/web/shared/ui/`: `icons/` (one inline-SVG icon set, 46 icons, `Icon` component and `iconSvg()` for Leaflet pins), `brand/logo.tsx` (mark + wordmark), `surfaces/` (`Card`, `SectionCard`, `StatTile`, `ActionTile`, `IconBadge`, one `surfaces.css`). `ambient-background.tsx` and `states.tsx` stay beside them.
- "Hybrid painting" look: surfaces are White (Forest in dark) with layered radial brand-colour washes and a faint paper grain; tones `sage`, `soft`, `sand`, `forest` change which colours are washed in.
- Dashboard split into one file per concern: `dash-header`, `dash-tabs`, `dashboard-search`, `category-tiles`, `explore-row`, `use-card-value`; `stat-card.tsx` is now a thin adapter over `StatTile`. Listing card split into `listing-card`, `listing-card-facts`, `listing-cover`.
- Every dashboard section is a card; every number and category is a tile with an icon. Header, footer, tab bar, map controls, map pins, empty/error states and the landing cards use the shared icons and logo.
- Verified visually in headless Chrome (light and dark) with a throwaway preview page that was deleted afterwards.

### 18.2 Motion and map-band pass (2026-12-19)
- **Map placement changed from the original §7:** on every screen size the map is a card in the middle of the overview page, between the overview tiles and the content (it replaces the sticky right column). It appears on the overview routes only (`/dashboard`, `/host`); other tabs stay list-focused.
- **Hide/Show:** header button collapses the card to its header with an eased grid-row transition (480 ms) and fades the map; the map stays mounted so reopening is instant. **Expand/Shrink:** height eases between two sizes. `Esc` shrinks. Buttons show icon-only below 480 px.
- **Icon motion:** `app/icon-motion.css` gives each icon an animation that mirrors its task (bell rings, heart beats, pin hops, search sweeps, calendar flips, wallet nudges, eye blinks, arrow slides, and so on) on hover/focus of its link, button or tile. The header bell rings every few seconds while there are unread notifications; the locate crosshair spins while locating.
- **Transitions:** sliding glass pill under the active dashboard tab and phone tab, route fade-in (`app/template.tsx`), stat numbers count up, scroll-driven card reveal and header shadow where `animation-timeline` is supported, smooth anchor scrolling. All switched off by `prefers-reduced-motion`.
- Height and grid-row transitions are small, deliberate exceptions to "transform/opacity only".

## 19. Research and placement analysis (2026-12-19, third pass)

### 19.1 Research findings used
| Finding | Source | Decision |
|---|---|---|
| Search should be high on the page; oversized heroes push it below the fold; a compact hero invites scrolling. | Real-estate and vacation-rental UX guides *(secondary)* | Hero stage is 540–620 px and the search tile straddles its bottom edge, so search is visible on first paint on a 900 px screen. |
| Homepage carousels are usually done wrong: auto-rotate slowly, pause on hover, stop for good after any interaction; static sections often perform as well. | Baymard | Slideshow advances every 7 s, pauses on hover/focus, stops permanently after any manual control. The same places are also a static grid directly below, so the slideshow is never the only route. |
| Moving content longer than 5 s needs a pause/stop control (WCAG 2.2.2, level A); start paused for reduced-motion users; one control for the page; button state must update. | W3C, WebAIM, ARIA APG | Real pause/play button with `aria-pressed` and a changing label; autoplay off under `prefers-reduced-motion`; `aria-live` is `off` while playing and `polite` when paused; one hidden-from-AT slide at a time. |
| Bottom navigation: 3 to 5 destinations, at least 48 dp targets. | Material Design | Tab bar has 5 (signed in) or 4 (guest) items, 52 px high; notifications live in the header bell, bookings/visits in the dashboard tabs. |
| UI motion roughly 150–300 ms, ease-out in and ease-in out, longer for bigger movements; expressive motion for brand moments and small icons. | Material, Atlassian, Microsoft Fluent | Everyday transitions 120–320 ms; slow, soft brand moments (logo assembly 1.5 s, glass reflection 1.6 s, slide cross-fade 1.1 s). |
| Listing previews need photo, price, place, beds/baths, type and a short highlight. | Real-estate guide *(secondary)* | Card and slide caption show exactly these. |
"Famous" listings: the API has no popularity or rating sort, so "featured" means published places with a cover photo first, newest first, alternating homes and short-term places. Add a real ranking when reviews data is exposed.

### 19.2 Where each part goes, and why
Principle: put the user's most likely task first, status second, discovery third, persuasion last; keep one primary action per region.

**Signed-out landing (top to bottom)**
1. Header: logo, three links, host CTA, language, theme, sign in. (Phone: logo + menu; tab bar below.)
2. Hero stage: promise and slideshow. Headline is short; the slideshow proves the product with real places.
3. Search tile + quick category chips: the task. Directly under the stage so it is seen without scrolling.
4. Side column (desktop) / after search (phone): compact sign-in strip, then the map preview. Sign-in is conversion but must not compete with search, so it is a strip, not a hero card; on phones the header hides it behind the menu, so the strip is the visible route.
5. Featured grid (static, same places): inspiration with a persistent link to each listing.
6. What we provide, easier, host CTA, about: persuasion for people who scrolled. Host CTA is after proof, not before.
7. Footer.

**Signed-in overview (`/dashboard`, `/host`)**
1. Greeting and mode chip, then section tabs (sliding pill; scrolls inside itself on phones).
2. Search (customer): the main job of the page. Host overview has no search, so its first block is its own status content.
3. Overview tiles: glanceable counts, two per row on phones.
4. Map band in the middle: spatial discovery between status and lists; Hide/Show and Expand/Shrink.
5. Categories, then "More to explore": browse once the user has chosen not to search.
6. Fun fact/tip last: delight, never in the way.
The order is set with CSS `order` (see styles/ §12), so each component stays self-contained.

**Phone navigation:** bottom bar (Home, Explore, Map, Saved, Profile) for the five top destinations, header bell for notifications, hamburger sheet for language/theme/mode/sign-out. Host pages hide the customer bar because hosts have their own section tabs.

### 19.3 Implemented in this pass
- `features/landing/components/`: `hero-slideshow` (state, timer, swipe, keys), `hero-slide` (backdrop), `hero-caption`, `hero-controls`, `hero-search`, `hero-types`; `features/landing/hero-slides.ts` (picks and maps listings); `features/landing/hero.css`.
- `shared/ui/motion/motion-observer.tsx`: reveals cards, tiles, icon badges, logos and hero text with a staggered rise the first time they appear; failsafe reveals after 3 s if it does not run.
- Logo animation: tile pops, roof drops, nest arcs draw, sun rises, wordmark slides in; the sun twinkles every few seconds and spins on hover. Icon badges pop in when they appear.
- Header items drop in on load; tab bar lifts in; glass reflection on listing photos slowed to 1.6 s with a wide soft band; photo zoom 0.9 s.
- Fixed: the sliding tab indicator no longer calls `scrollIntoView` (it scrolled the whole page on phones).

## 20. Desktop side panel, hydro-painting and abstract backdrop (fourth pass)

### 20.1 Is a side panel appropriate?
Research: Nielsen Norman Group advises left vertical navigation for application-style products with many or growing top-level items where people switch between views; top navigation suits a few stable items. Collapsible side drawers reclaim width for dense, data- or map-heavy dashboards. Airbnb's host area uses a five-item top bar; Guesty uses a top bar plus a collapsible side menu.
Decision:
- Signed-in customer (7 sections) and host (11 sections) dashboards get a left side panel at 1024 px and wider. The public site (landing, listings, map) keeps the top bar because it has few, stable items.
- Phones keep the bottom tab bar (max 5) and the horizontal section tabs; the side panel is not rendered below 1024 px. Admin has its own shell and is unchanged.
- Contents, in groups: a primary action card ("Find a place" / "New listing"), Discover, Activity, Manage (host), Account, and a Collapse control. Inbox shows an unread badge. The active item has a sliding pill.
- Collapsible to an 84 px icon rail; the choice is remembered in localStorage (`rn.side`). The panel is sticky and scrolls on its own, so it never overflows.

### 20.2 Hydro-painting
Water-marbling swirls built from an SVG gradient of the brand colours, displaced with feTurbulence, used as a masked `::after` layer fading from one corner (`shared/ui/surfaces/hydro.css`). Used on some cards only: dashboard search, sign-in strip, host call-to-action, side panel card and sand/forest stat tiles. Content stays above the layer, so contrast is unaffected; it is toned down in reduced-motion and blended in dark mode.

### 20.3 Abstract backdrop
`AmbientBackground` now draws large soft shapes, contour rings, a dot grid and a sand sun, styled by `--art-*` tokens (light and dark) with a very slow sway under no-preference motion.

### 20.4 Colour note
"More colour" is delivered through more varied tones, tints and the marbling of the same eight brand colours. No new hues were added, because `ui-context.md` forbids them without team approval.

## 21. Glass variants, wider hydro-painting, side-panel hover and housing backdrop (fifth pass)
- **Glass variants** (`shared/ui/surfaces/glass.css`): `.glass-clear` is see-through with no blur (the page art stays crisp); `.glass-frost` is see-through with a strong blur (art becomes haze); the original `.glass` stays for floating UI. Both fall back to a solid surface under `prefers-reduced-transparency` or without `backdrop-filter`. Text stays Charcoal/Forest, so contrast does not depend on what is behind.
- **Hydro on glass:** `.hydro-sheer` keeps the marbling translucent so the glass still reads as see-through; `.hydro-flip`, `-bl`, `-br` move the swirl to another corner so neighbouring cards do not repeat.
- **Where:** categories (clear), explore row (frost), side nav (frost), collapse button (frost), tip/fun-fact (clear), stat tiles (soft = frost, sage = clear), provide cards (clear), landing map card (frost), empty/error/coming-soon boxes (clear), footer (clear).
- **Side panel hover:** the collapsed rail widens to full width on hover or keyboard focus (360 ms ease in/out, labels fade in), overlaying the page so content does not jump. Group titles keep their height so the active pill never shifts. Hover-expand applies to devices with hover only; clicking still pins it open or closed.
- **Housing backdrop** (`ambient-background.tsx`, styles/ §14): two skyline layers that pan slowly, windows that light up in turn, map pins with ripples joined by a dashed route that marches, floating houses, a key, and leaves drifting down (the nest). All motion is off under `prefers-reduced-motion`; houses and key are hidden on phones. Colours come from `--art-*` tokens, light and dark.

## 22. Whole-app rollout, file structure and softer dark mode (sixth pass)
**Structure (frontend)**
- `app/styles/`: `index.css` (entry, documents load order), `tokens.css`, `01-glass.css` to `14-backdrop-motifs.css` (one file per concern, same cascade order as before), `icon-motion.css`, `pages.css`. Component-owned styles stay beside components (`shared/ui/surfaces/{surfaces,hydro,glass}.css`, `features/*/…css`).
- Large components were split without behaviour change: `venue-form` → `venue-form-state.ts` + `field-error.tsx`; `ai-description-assistant` → `ai-assistant-support.ts`; `media-manager` → `media-rules.ts`; `map-search` → `map-search-parts.tsx`.
**Every page gets the system:** `pages.css` gives all page-level panels (`.panel`, apply/venue forms, filters, reviews, notifications, how-it-works, admin panels, stats and tables) translucent glass, a painted wash, a hydro corner behind the content, hover lift and reveal-on-view (classes registered in `12-reveal-placement.css` and `motion-observer.tsx`). Admin gets a glass bar and a frosted section nav. The About copy sits on frosted glass. The Clerk sign-in card is frosted. The footer is frost glass. The explore map page (`features/map/explore/map-explore.css`) has a frosted shell, clear-glass toolbar and list, painted result cards that rise in with a stagger, glass facility chips and a glass suggestions dropdown.
**Dark mode:** Forest is now only a tint inside Charcoal (`--dark-surface` = 36% Forest in Charcoal), glass, backdrop shapes and blobs use it at lower strength, lines are quieter. Result: calm deep grey-green instead of saturated green. Hero eyebrow, controls and kind badge use fixed Sage so they stay legible.

## 23. Brand loading scene
A full-screen scene shows the animated Rent & Nest mark (tile pops, roof drops, nest arcs draw, sun rises, ripple rings) over three slowly drifting hydro-painted sheets, with a frosted glass card, a marbled wordmark and a sliding progress bar. Files: `shared/ui/brand/{brand-loader.tsx,brand-loader.css,page-loader.tsx}`.
- **When:** first load (until the document and web fonts are ready, minimum 0.6 s so it never flashes, never waiting more than 2.2 s) and every in-app navigation to a different path (link click or back/forward, minimum 0.25 s, lifted when the new route has rendered). Query-only or hash changes do not trigger it.
- **How it hides content:** the head script sets `html.is-loading` before first paint; `<PageLoader/>` removes it. While it is set, page animations are paused, so reveals and the route-enter play when the scene fades out (620 ms ease in/out).
- **Safety:** a timer always clears it after 8 s; without JS the class is never added, so nothing is hidden. Reduced motion shortens the minimums to 30% and stops the paint movement; reduced transparency makes the card solid. Light and dark themes both styled (screen-blended paint in dark).

## 17. Sources (research)
- Apple Human Interface Guidelines, [Materials](https://developer.apple.com/design/human-interface-guidelines/materials) and [Split views](https://developer.apple.com/design/human-interface-guidelines/split-views); WWDC25 session 219 and the [WWDC25 design group lab summary](https://developer.apple.com/forums/thread/791070).
- Baymard Institute, [accommodations split view](https://baymard.com/blog/accommodations-split-view).
- Chrome for Developers, [CSS prefers-reduced-transparency](https://developer.chrome.com/blog/css-prefers-reduced-transparency).
- Nielsen Norman Group, [Glassmorphism](https://www.nngroup.com/articles/glassmorphism/); Axess Lab, [Glassmorphism meets accessibility](https://axesslab.com/?p=5111).
- Secondary / directional: [Raw Studio, maps in real-estate UX](https://raw.studio/blog/using-maps-as-the-core-ux-in-real-estate-platforms/), [ClickZ, mapping results on travel sites](https://clickz.com/?p=94783).
- Added in the third pass: Baymard [homepage and carousel guidance](https://baymard.com/blog/ecommerce-homepage-ux); W3C [SC 2.2.2 Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide); [WebAIM carousels](https://webaim.org/techniques/carousels/); Material [bottom navigation](https://material.io/components/bottom-navigation); Material [motion duration and easing](https://m1.material.io/motion/duration-easing.html); Atlassian [motion](https://atlassian.design/foundations/motion).
- Fourth pass: Nielsen Norman Group on vertical vs top navigation; Airbnb and Guesty host navigation (observed patterns).
- Established references used from knowledge, not re-fetched this session: Laws of UX (Yablonski), Nielsen's 10 usability heuristics, WCAG 2.2, Material Design 3 motion, Core Web Vitals thresholds.
- Contrast ratios in §4.1 were computed from the official hex values using the WCAG relative-luminance formula.
