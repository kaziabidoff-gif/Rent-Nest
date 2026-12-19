# UI/UX Playbook — recreate the Rent & Nest look in any project

**Purpose:** a portable recipe (rules, tokens, code, file structure and a copy-paste master prompt) that is enough to rebuild this UI/UX in another project: liquid-glass + glassmorphism surfaces, painted ("hydro-painting" / water-marbling) cards, an abstract themed backdrop, a collapsible desktop side panel, a fixed phone tab bar, a map-first dashboard, a brand loading scene, and smooth ease-in/ease-out motion everywhere.
**Reference implementation:** this repo, `apps/web` (Next.js 16 App Router, React 19, plain CSS, no CSS framework needed). Full spec and research: `docs/feature-spec/12-ui-ux-design-system.md`.
**Stack assumptions:** React + any bundler. Next.js specifics are marked. Everything is CSS custom properties + small hooks, so it ports to Vite/Remix/Astro/Vue with trivial changes.

---

## 0. How to use this document

1. Read §1 (the look and the rules) so you know what "done" means.
2. Either (a) paste the **master prompt** (§2) into an AI coding agent together with this file, or (b) follow §3 to §13 manually.
3. Swap the palette (§3) and the domain motifs (§10) for the new product. Everything else stays.
4. Verify with the checklist and the browser sweep in §14.

---

## 1. The look in one paragraph, and the non-negotiable rules

Warm light-ivory page with a **fixed abstract backdrop** (soft colour blobs, contour rings, a dot grid, a sun, and product-themed motifs that drift very slowly). On top: **glass** (translucent, blurred) for floating layers and **painted cards** (a soft colour wash, paper grain, and a marbled "hydro" corner) for content. Navigation is glass; the active item is a **pill that slides** to the new position. Everything enters with a short **ease-out rise** when it scrolls into view, hovers lift by 2-3 px, icons perform a small task-relevant animation, and the whole app shows a **branded loading scene** between pages. Dark mode is a calm charcoal with only a *tint* of the brand green.

Rules (copied from big-company guidance: Apple HIG Materials, Material 3, NN/g, WCAG 2.2, Laws of UX):
- **Palette discipline.** A fixed brand palette (8 colours here). No new hues. "More colour" = more tones/tints (`color-mix`) and marbling made of the same colours.
- **Glass only where something floats** (header, tab bar, side panel, map overlays, popovers, toasts) plus decorative panels over the backdrop. Text never depends on what is behind glass: text colours are fixed Charcoal/Forest, and glass has a minimum 44-68% white.
- **Contrast.** Muted text on the page background is 4.49:1 (borderline); never put white text on the light accent colours (about 2.1:1).
- **Motion.** Moves use ease-in-out, entrances use ease-out, 120-400 ms for UI, slower (600 ms-1.6 s) only for brand moments. Animate `transform` and `opacity` only. Always provide `prefers-reduced-motion` and `prefers-reduced-transparency` fallbacks. Autoplaying carousels pause on hover/focus, stop after manual use and have a pause button (WCAG 2.2.2).
- **No overflow contract.** Every card/tile: `min-width:0`, `overflow:hidden`, long text wraps (`overflow-wrap:anywhere`) or clamps, images use `aspect-ratio` + `object-fit:cover`, grids use `repeat(auto-fill,minmax(…,1fr))`. Verify with the sweep in §14.
- **Touch targets** at least 44 x 44 px. **Phone bottom nav: max 5 items**, fixed to the viewport (not to the page end).
- **Map is a first-class citizen** of any location product: a map band in the middle of the dashboard (both phone and desktop), with Hide/Show and Expand/Shrink.
- **Progressive enhancement.** Without JavaScript nothing may stay hidden (reveal system and loader are only activated by a head script, and a CSS/JS failsafe always lifts them).

---

## 2. Master prompt (copy-paste into an AI coding agent)

> You are a senior front-end engineer. Rebuild the UI/UX described in `ui-ux-playbook.md` in this project. Work in this order, committing nothing until I ask, and run type-check, lint, tests and a production build at the end.
>
> **Inputs I will give you:** my brand palette (up to 8 hex colours with roles: primary, secondary accent, page background, secondary background, small highlight, text, muted text, surface), my product domain (for backdrop motifs and icons), my route list, and which routes are signed-in dashboards.
>
> **Steps:**
> 1. Create `styles/` with `tokens.css` (§3), then the layer files in the order of §12. Put component-owned CSS beside components (§12).
> 2. Build the shared UI library (§12): `Icon` + path set + per-icon motion CSS, `Logo` (animated mark), `Card`, `SectionCard`, `StatTile`, `ActionTile`, `IconBadge`, `CountUp`, `useSlidingIndicator`, `MotionObserver`, `AmbientBackground`, `BrandLoader` + `PageLoader`.
> 3. Implement glass variants (clear, frost, strong), painted cards with tones, the hydro-painting corner and its modifiers (§4-§6).
> 4. Implement the app shell: glass sticky header with sliding active pill, fixed phone tab bar (max 5), desktop collapsible side panel with hover-expand for signed-in dashboards (§8).
> 5. Implement the dashboard overview order: greeting, search, stat tiles, **map band in the middle**, category tiles, listings/explore row, tip. Use CSS `order` so components stay self-contained (§9).
> 6. Apply the system to **every page**: a `pages.css` that gives all page-level panels, forms, tables and admin screens the same glass + painted look and registers them with the reveal system (§7, §11).
> 7. Add the backdrop with motifs relevant to my domain (§10) and the brand loading scene (§13).
> 8. Dark mode: charcoal page, brand green only as a tint (§3.2).
> 9. Accessibility fallbacks (§1) and the no-overflow contract. Then run the verification sweep (§14) at 1440, 820 and 390 px, fix every overflow/stuck-loader/contrast problem you find, and report what you actually ran.
>
> **Hard rules:** only my palette; no extra UI libraries for effects; transform/opacity animations only; every animation has a reduced-motion fallback; never hide content when JS is absent; keep files small and single-purpose (split anything over about 300 lines); document the work in a spec and a progress file.

---

## 3. Design tokens (`styles/tokens.css`)

Replace the eight hex values with your palette; keep the roles.

| Role | Rent & Nest value | Used for |
|---|---|---|
| Primary | `#234B40` Forest | buttons, logo, active nav, key icons |
| Accent 1 | `#A8B9A0` Sage | badges, highlights, dark-mode accent |
| Page | `#F6F4ED` Ivory | page background |
| Secondary bg | `#E5E9E0` Soft Sage | filters, sections |
| Highlight | `#D9A66F` Sand | small highlights only (never dominant) |
| Text | `#252A27` Charcoal | headings/body |
| Muted | `#68736B` | secondary text |
| Surface | `#FFFFFF` | cards, inputs, modals |

### 3.1 Light tokens

```css
:root{
  --r-sm:12px; --r-md:20px; --r-lg:28px; --r-pill:999px;
  --header-h:72px; --blur:16px;

  /* glass = surface colour at partial alpha, built from the palette */
  --glass-bg:color-mix(in srgb,#FFFFFF 68%,transparent);
  --glass-bg-strong:color-mix(in srgb,#FFFFFF 82%,transparent);
  --glass-border:color-mix(in srgb,#FFFFFF 70%,transparent);
  --glass-edge-dark:color-mix(in srgb,#234B40 14%,transparent);
  --glass-highlight:color-mix(in srgb,#FFFFFF 60%,transparent);
  --glass-solid:#FFFFFF;                       /* fallback when blur is unsupported or reduced */

  --shadow-sm:0 1px 2px color-mix(in srgb,#234B40 10%,transparent);
  --shadow-md:0 8px 24px color-mix(in srgb,#234B40 12%,transparent);
  --shadow-lg:0 20px 48px color-mix(in srgb,#234B40 16%,transparent);

  /* backdrop art (tints only) */
  --art-1:color-mix(in srgb,#A8B9A0 30%,transparent);   /* big shape */
  --art-2:color-mix(in srgb,#E5E9E0 85%,transparent);   /* big shape */
  --art-3:color-mix(in srgb,#234B40 9%,transparent);    /* big shape */
  --art-line:color-mix(in srgb,#234B40 20%,transparent);/* contour rings */
  --art-dot:color-mix(in srgb,#234B40 30%,transparent);
  --art-sun:color-mix(in srgb,#D9A66F 42%,transparent);
  --art-city-far:color-mix(in srgb,#234B40 3.5%,transparent);
  --art-city-near:color-mix(in srgb,#234B40 5.5%,transparent);
  --art-glyph:color-mix(in srgb,#234B40 30%,transparent);
  --art-pin:color-mix(in srgb,#D9A66F 70%,transparent);

  /* motion */
  --ease-in-out:cubic-bezier(.4,0,.2,1);   /* things that move */
  --ease-out:cubic-bezier(0,0,.2,1);       /* things that enter */
  --ease-in:cubic-bezier(.4,0,1,1);        /* things that leave */
  --ease-spring:cubic-bezier(.34,1.4,.64,1);/* pops (badges, logo) */
  --d-fast:120ms; --d-base:220ms; --d-slow:320ms; --d-page:400ms;
}
@media(max-width:750px){:root{--blur:12px;--header-h:64px}}
```

### 3.2 Dark theme ("ink", not green)

Swap the *roles*, do not invent colours. Lesson learned: a brand-green dark surface looks like a green wall. Use the **text colour deepened toward black as the page**, the same colour lifted with a whisper of the light accent as surfaces, and keep green only in accents (buttons, badges, active pill).

```css
:root[data-theme="dark"]{
  color-scheme:dark;
  --dark-page:color-mix(in srgb,#252A27 74%,#000000);      /* page: deep ink */
  --dark-surface:color-mix(in srgb,#A8B9A0 7%,#252A27);    /* cards/glass base */
  --ivory:var(--dark-page);
  --white:var(--dark-surface);                             /* "surface" role */
  --soft:color-mix(in srgb,#A8B9A0 11%,#252A27);
  --charcoal:#F6F4ED;                                      /* text = ivory */
  --muted:#A8B9A0;
  --forest:#A8B9A0;                                        /* primary becomes sage on dark */
  --sage:color-mix(in srgb,#A8B9A0 20%,#252A27);           /* chip/pill background; light text on it */
  --line:color-mix(in srgb,#A8B9A0 16%,transparent);
  --glass-bg:color-mix(in srgb,var(--dark-surface) 70%,transparent);
  --glass-bg-strong:color-mix(in srgb,var(--dark-surface) 86%,transparent);
  --glass-border:color-mix(in srgb,#A8B9A0 16%,transparent);
  --glass-edge-dark:color-mix(in srgb,#000000 40%,transparent);
  --glass-solid:var(--dark-surface);
  --glass-highlight:color-mix(in srgb,#A8B9A0 22%,transparent);
  --shadow-sm:0 1px 2px color-mix(in srgb,#252A27 50%,transparent);
  --shadow-md:0 8px 24px color-mix(in srgb,#252A27 45%,transparent);
  --shadow-lg:0 20px 48px color-mix(in srgb,#252A27 55%,transparent);
  --art-1:color-mix(in srgb,#A8B9A0 9%,transparent);       /* backdrop: faint sage/sand on ink */
  --art-2:color-mix(in srgb,#A8B9A0 4%,transparent);
  --art-3:color-mix(in srgb,#D9A66F 5%,transparent);
  --art-line:color-mix(in srgb,#A8B9A0 20%,transparent);
  --art-glyph:color-mix(in srgb,#A8B9A0 34%,transparent);
}
/* bright accent chips in dark use the light accent explicitly with dark text */
:root[data-theme="dark"] .icon-badge.tone-forest{background:#A8B9A0;color:#252A27}
```
Theme is chosen before first paint by a head script (cookie `theme`, else `prefers-color-scheme`). Code that must look the same in both themes (hero over photos, loader) uses fixed hex, not the swapped variables.

---

## 4. Glass

```css
/* floating layers */
.glass{
  background:var(--glass-bg);
  -webkit-backdrop-filter:blur(var(--blur)) saturate(1.4);backdrop-filter:blur(var(--blur)) saturate(1.4);
  border:1px solid var(--glass-border);
  box-shadow:var(--shadow-md),inset 0 1px 0 var(--glass-highlight),0 0 0 1px var(--glass-edge-dark);
  color:var(--charcoal);
}
/* variants (loaded after card styles; doubled class beats card tints) */
.glass-clear.glass-clear{  /* see-through, NO blur: art stays crisp */
  background:color-mix(in srgb,#FFFFFF 22%,transparent);-webkit-backdrop-filter:none;backdrop-filter:none;
  border:1px solid color-mix(in srgb,#FFFFFF 66%,transparent);
  box-shadow:var(--shadow-sm),inset 0 1px 0 color-mix(in srgb,#FFFFFF 75%,transparent),inset 0 0 0 1px color-mix(in srgb,#234B40 6%,transparent);
}
.glass-frost.glass-frost{  /* see-through WITH strong blur: art becomes haze */
  background:color-mix(in srgb,#FFFFFF 44%,transparent);
  -webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);
  border:1px solid color-mix(in srgb,#FFFFFF 70%,transparent);
  box-shadow:var(--shadow-md),inset 0 1px 0 color-mix(in srgb,#FFFFFF 80%,transparent);
}
:root[data-theme="dark"] .glass-clear.glass-clear{background:color-mix(in srgb,var(--dark-surface) 34%,transparent);border-color:color-mix(in srgb,#A8B9A0 18%,transparent)}
:root[data-theme="dark"] .glass-frost.glass-frost{background:color-mix(in srgb,var(--dark-surface) 58%,transparent);border-color:color-mix(in srgb,#A8B9A0 18%,transparent)}
/* fallbacks */
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.glass,.glass-frost.glass-frost{background:var(--glass-solid)}}
@media(prefers-reduced-transparency:reduce){.glass,.glass-clear.glass-clear,.glass-frost.glass-frost{background:var(--glass-solid);-webkit-backdrop-filter:none;backdrop-filter:none}}
```
Usage: header/tab bar/side nav/popovers = `.glass`; decorative panels over the art = `glass-clear` (crisp) or `glass-frost` (hazy). Mix both on one page so it does not feel like one repeated card.

---

## 5. Painted cards (white-ish card with a watercolour wash + paper grain)

```css
.ui-card{
  --paint-1:color-mix(in srgb,#A8B9A0 22%,transparent);
  --paint-2:color-mix(in srgb,#E5E9E0 80%,transparent);
  --paint-3:color-mix(in srgb,#D9A66F 8%,transparent);
  position:relative;isolation:isolate;overflow:hidden;min-width:0;
  border:1px solid var(--line);border-radius:var(--r-md);box-shadow:var(--shadow-sm);
  background:
    radial-gradient(120% 95% at 0% 0%,var(--paint-1),transparent 62%),
    radial-gradient(95% 85% at 100% 100%,var(--paint-2),transparent 66%),
    radial-gradient(55% 45% at 88% 8%,var(--paint-3),transparent 72%),
    var(--glass-solid);
}
/* paper grain: tiny noise tile, multiplied in */
.ui-card::before{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;opacity:.5;mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .14  0 0 0 0 .29  0 0 0 0 .25  0 0 0 .07 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.ui-card>*{position:relative;z-index:1}
/* tones = which palette colours are washed in */
.tone-sage{--paint-1:color-mix(in srgb,#A8B9A0 46%,transparent);--paint-2:color-mix(in srgb,#E5E9E0 95%,transparent)}
.tone-soft{--paint-1:#E5E9E0;--paint-2:color-mix(in srgb,#A8B9A0 30%,transparent)}
.tone-sand{--paint-1:color-mix(in srgb,#D9A66F 34%,transparent);--paint-2:#F6F4ED;--paint-3:color-mix(in srgb,#A8B9A0 22%,transparent)}
.tone-forest{--paint-1:color-mix(in srgb,#234B40 22%,transparent);--paint-2:color-mix(in srgb,#A8B9A0 36%,transparent)}
.ui-card.is-interactive{transition:transform var(--d-base) var(--ease-in-out),box-shadow var(--d-base) var(--ease-in-out)}
@media(hover:hover){.ui-card.is-interactive:hover{transform:translateY(-2px);box-shadow:var(--shadow-md)}}
```
React primitives (all tiny): `Card({tone,interactive,className})`, `SectionCard({title,icon,tone,action,className})` (header row: icon badge + h2 + optional link), `StatTile({icon,label,value,href,tone,kind:"value|loading|soon|error"})` (count-up number, skeleton, retry), `ActionTile`, `IconBadge({name,tone,size})`.

---

## 6. Hydro-painting (water marbling)

**What it is:** an SVG linear gradient of palette colours with `spreadMethod="reflect"` (so bands repeat), pushed through `feTurbulence` + `feDisplacementMap` (so bands swirl like marbled paper). Embedded as a data-URI background of `::after`, masked so it fades from one corner. It is decorative only and sits behind content.

Source SVG (store as two variants, `--hydro-a` and `--hydro-b`, different seed/stops/frequency):

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="700" height="460" viewBox="0 0 700 460">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.34" y2="0.22" spreadMethod="reflect">
      <stop offset="0"    stop-color="#A8B9A0"/>
      <stop offset="0.18" stop-color="#E5E9E0"/>
      <stop offset="0.34" stop-color="#D9A66F"/>
      <stop offset="0.46" stop-color="#F6F4ED"/>
      <stop offset="0.62" stop-color="#A8B9A0"/>
      <stop offset="0.8"  stop-color="#234B40"/>
      <stop offset="1"    stop-color="#E5E9E0"/>
    </linearGradient>
    <filter id="f" x="-30%" y="-30%" width="160%" height="160%">
      <feTurbulence type="fractalNoise" baseFrequency="0.007 0.013" numOctaves="3" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="170" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>
  <rect x="-100" y="-100" width="900" height="660" fill="url(#g)" filter="url(#f)"/>
</svg>
```
Variant B: gradient `x2=.28 y2=.3`, stops Forest > Sage > Ivory > Sand > Sage > Soft > Forest, `baseFrequency="0.009 0.016"`, `seed=19`, `scale=150`.

Encode into CSS (`%23` for `#`, `%3C` `%3E` for angle brackets, single quotes inside, `%25` for `%`):

```bash
python3 - <<'EOF'
import urllib.parse
svg=open('hydro-a.svg').read().replace('"',"'")
print('url("data:image/svg+xml;utf8,'+urllib.parse.quote(svg,safe="/:=' ,.-_()*")+'")')
EOF
```

CSS:

```css
:root{--hydro-a:url("data:image/svg+xml;utf8,…");--hydro-b:url("data:image/svg+xml;utf8,…")}
.hydro::after{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;
  background:var(--hydro-a) center/cover no-repeat;opacity:.55;
  -webkit-mask-image:radial-gradient(85% 130% at 100% 0%,#000 0%,transparent 72%);
          mask-image:radial-gradient(85% 130% at 100% 0%,#000 0%,transparent 72%);
  transform:var(--hf,none);
  transition:opacity 900ms var(--ease-in-out),transform 1400ms var(--ease-in-out)}
.hydro:hover::after{opacity:.7;transform:var(--hf,none) scale(1.04)}
.hydro.tone-forest::after,.hydro.tone-sand::after{background-image:var(--hydro-b)}
/* modifiers */
.hydro-sheer::after{opacity:.36}                 /* stays see-through: use on glass */
.hydro-flip{--hf:scaleX(-1)}  .hydro-bl{--hf:rotate(180deg)}  .hydro-br{--hf:scaleY(-1)}   /* move the corner */
:root[data-theme="dark"] .hydro::after{opacity:.34;mix-blend-mode:screen}
@media(prefers-reduced-motion:reduce){.hydro::after,.hydro:hover::after{transition:none}}
```
Rules: (1) the host needs `position:relative;overflow:hidden;isolation:isolate`; (2) with `.ui-card>*{z-index:1}` the swirl is under content; for hosts that do not lift children use `z-index:-1` on `::after` plus `isolation:isolate` on the host (see `pages.css`); (3) use on about 1 card in 3 and alternate corner/variant so it feels hand-made; (4) **glass + hydro**: `class="glass-clear hydro hydro-sheer hydro-flip"` gives a see-through glass pane with a translucent marbled corner.

---

## 7. Page-level panels and "every page gets it" (`styles/pages.css`)

Legacy/feature pages usually have flat white boxes (`.panel`, forms, tables, admin). Do not edit 50 files: one stylesheet maps those classes to the new surface and registers them with reveal. Use `html body :is(…)` to out-rank feature CSS.

```css
html body :is(.panel,.apply-card,.apply-form,.filter-drawer,.review-card,.notifications-list li,.admin-panel,.admin-stat,.admin-table-wrap){
  position:relative;isolation:isolate;border-radius:var(--r-md);
  background:radial-gradient(120% 95% at 0% 0%,color-mix(in srgb,#A8B9A0 20%,transparent),transparent 62%),color-mix(in srgb,#FFFFFF 58%,transparent);
  -webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5);
  border:1px solid color-mix(in srgb,#FFFFFF 70%,transparent);
  box-shadow:var(--shadow-sm),inset 0 1px 0 var(--glass-highlight);
}
html body :is(.notifications-list li):nth-child(even){background:color-mix(in srgb,#FFFFFF 24%,transparent);-webkit-backdrop-filter:none;backdrop-filter:none} /* alternate clear/frost */
html body :is(.admin-table-wrap,.apply-form){background:color-mix(in srgb,#FFFFFF 74%,transparent)}   /* text-heavy = more opaque */
html body :is(.panel,.apply-card,.admin-panel)::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;
  background:var(--hydro-a) center/cover no-repeat;opacity:.3;
  -webkit-mask-image:radial-gradient(85% 130% at 100% 0%,#000,transparent 72%);mask-image:radial-gradient(85% 130% at 100% 0%,#000,transparent 72%)}
```
Also in this file: auth provider card (e.g. Clerk `.cl-card`) frosted; admin bar = glass charcoal; admin nav = frosted card with a forest active pill; About-style text pages put copy on a frost panel so text never fights the backdrop; dark overrides; `@supports`/reduced-transparency fallbacks. Then **add the same selectors to the reveal list** (§11).

---

## 8. Navigation and shell

### 8.1 Header
Sticky, `.glass`, logo left, links centre, actions right. Active link has a soft glass pill. On first load items drop in with 70 ms stagger (`animation:rn-drop 560ms var(--ease-out) backwards`).

### 8.2 Sliding active pill (the "everything is smooth" trick)
A hook measures the child with `aria-current="page"` and writes CSS variables; CSS animates a pseudo-element.

```ts
export function useSlidingIndicator<T extends HTMLElement>(deps: ReadonlyArray<unknown>) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current; if (!node) return;
    const place = () => {
      const a = node.querySelector<HTMLElement>('[aria-current="page"]');
      if (!a) { node.style.setProperty("--ind-on","0"); return; }
      node.style.setProperty("--ind-x",`${a.offsetLeft}px`); node.style.setProperty("--ind-w",`${a.offsetWidth}px`);
      node.style.setProperty("--ind-y",`${a.offsetTop}px`);  node.style.setProperty("--ind-h",`${a.offsetHeight}px`);
      node.style.setProperty("--ind-on","1");
      // scroll only the nav's own scroller; scrollIntoView would also scroll the page
      if (node.scrollWidth > node.clientWidth) node.scrollTo({ left: a.offsetLeft-(node.clientWidth-a.offsetWidth)/2, behavior:"smooth" });
    };
    place();
    const f = requestAnimationFrame(() => node.classList.add("is-ready"));  // transition only after first placement
    const ro = new ResizeObserver(place); ro.observe(node);
    return () => { cancelAnimationFrame(f); ro.disconnect(); };
  }, deps);   // [pathname, collapsed…]
  return ref;
}
```
```css
.slide-nav{position:relative}                       /* horizontal */
.slide-nav::before{content:"";position:absolute;z-index:0;top:0;bottom:0;left:0;width:var(--ind-w,0);border-radius:var(--r-pill);
  background:var(--glass-bg-strong);box-shadow:var(--shadow-sm);transform:translateX(var(--ind-x,0));opacity:var(--ind-on,0);pointer-events:none}
.slide-nav.is-ready::before{transition:transform 380ms var(--ease-in-out),width 380ms var(--ease-in-out),opacity var(--d-base)}
.slide-nav>*{position:relative;z-index:1}
.bottom-tabs.slide-nav{position:fixed}              /* IMPORTANT: the pill rule must not un-fix the tab bar */
/* vertical twin for the side panel: use --ind-y/--ind-h with translateY */
```

### 8.3 Phone bottom tab bar
`position:fixed;left:0;right:0;bottom:0` + `padding-bottom:env(safe-area-inset-bottom)`, glass, **max 5 items** (Home, Explore, Map, Saved, Profile; 4 for guests), icon + label, active icon lifts 2 px and scales 1.12. Body gets `padding-bottom` equal to its height on phones. Hidden ≥ 751 px. Notifications live in the header bell; language/theme/mode/sign-out in a hamburger sheet.

### 8.4 Desktop side panel (signed-in dashboards, ≥ 1024 px only)
Why: vertical nav suits apps with 7-11 sections people switch between (NN/g); public pages keep the top bar; phones keep the tab bar.
- Layout: `.dash-shell{display:grid;grid-template-columns:var(--side-w,268px) minmax(0,1fr);gap:24px;transition:grid-template-columns 360ms var(--ease-in-out)}`; collapsed → `--side-w:84px` (use `:has(.dash-side.is-collapsed)`). `.dash-body{position:relative;z-index:0;isolation:isolate}` **so map/Leaflet z-indexes never cover the panel**; `.dash-side{position:sticky;top:calc(var(--header-h)+16px);max-height:calc(100dvh - var(--header-h) - 32px);z-index:40}`.
- Content: top card with the primary action (customer "Find a place", host "New listing"), grouped nav (Discover / Activity / Manage / Account), unread badge on Inbox, collapse button. Each link: 44 px high, icon + label, `title` tooltip.
- **Hover-expand** (the collapsed rail widens over the page without pushing it): `.dash-side{width:100%;justify-self:start;transition:width 360ms var(--ease-in-out)} .dash-side.is-collapsed{width:84px} @media(hover:hover){.dash-side.is-collapsed:hover,.dash-side.is-collapsed:focus-within{width:268px}}`; labels fade in with `@keyframes side-reveal{from{opacity:0;transform:translateX(-8px)}}` delayed 140 ms. Keep group-title height constant in both states so the sliding pill does not jump (collapsed titles are transparent with a hairline `::after`).
- Persist collapsed state in `localStorage` through `useSyncExternalStore` (SSR-safe: server snapshot = expanded).
- Navigation is convenience only; the API enforces authorization.

---

## 9. Dashboard and map placement (what goes where)

Overview order, top to bottom: 1 greeting + mode chip; 2 search (the main job); 3 stat tiles (2 per row on phones, count-up); 4 **map band**; 5 category tiles; 6 "More to explore" row; 7 tip/fun-fact. Implement with `.dash-main{display:flex;flex-direction:column}` and `order` on children so components stay independent.

Map band: a card with title + buttons **Expand/Shrink** and **Hide/Show**. Hide uses `display:grid;grid-template-rows:1fr` → `0fr` with an inner `min-height:0;overflow:hidden` wrapper (smooth height animation without measuring), plus `inert` while hidden. Expand changes the stage height (`clamp(260px,42vh,420px)` → `clamp(380px,70vh,720px)`). Call `map.invalidateSize()` with a `ResizeObserver` after any size change. Overlay "Use my location" top-right (away from zoom), "Open full map" bottom-right, price pins as small DivIcons with SVG glyphs. Map tiles invert-filtered in dark mode.

Landing order: hero (copy + featured slideshow + search + category chips) → featured listings → what we provide → "made easier" → host call-to-action → about → footer. Hero slideshow rules: slow autoplay (6-7 s), pause on hover/focus and when tab hidden, **stop for good after manual use**, visible Pause/Play button, off for reduced motion, swipe + arrow keys, `aria-live` polite caption, text on image sits on a gradient scrim for contrast.

---

## 10. Backdrop (abstract, themed, alive)

One fixed, `pointer-events:none`, `aria-hidden` layer at `z-index:-1`: three blurred colour blobs (slow drift), then an SVG (`viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"`) containing: 3 big organic shapes (`--art-1..3`), a sun circle (`--art-sun`, "breathes"), a dot grid masked by a radial gradient, two groups of nested **contour rings** (`<use href="#ring">` scaled copies, stroke `--art-line`, `vector-effect:non-scaling-stroke`, slow sway), and **domain motifs**.

Rent & Nest motifs (replace with yours): two skyline layers (rect lists, pan slowly), windows that light up in turn, map pins with ripples joined by a dashed route (`stroke-dashoffset` marching), floating line-art houses, a key, drifting leaves (the "nest"). Examples for other domains: food delivery = bowls/steam/scooter route; fitness = rings/pulse line; fintech = coins/chart line; travel = planes on dashed arcs; education = books/stars.

Rules: (a) all colours from `--art-*` tokens; (b) every animated node is wrapped in a static `<g transform>` and the animation is on an inner `<g>` (a CSS `transform` would otherwise override the attribute); (c) `transform-box:fill-box;transform-origin:center`; (d) animations only under `@media (prefers-reduced-motion:no-preference)`; (e) hide the busiest motifs on phones; (f) keep skyline/lines at 3-10% alpha so text over glass stays readable.

```css
.art-city.far rect{fill:var(--art-city-far)} .art-city.near rect{fill:var(--art-city-near)}
.art-route{fill:none;stroke:var(--art-glyph);stroke-width:2;stroke-dasharray:3 12;stroke-linecap:round}
.art-pin path{fill:var(--art-pin)} .art-ripple{fill:none;stroke:var(--art-pin);stroke-width:1.6;opacity:0}
.art-house path,.art-key path{fill:none;stroke:var(--art-glyph);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.art-leaf path{fill:var(--art-1)}
@media(prefers-reduced-motion:no-preference){
  .art-city.far{animation:art-pan 140s var(--ease-in-out) infinite alternate}
  .art-window{animation:art-lit 9s var(--ease-in-out) infinite}      /* per-window animation-delay */
  .art-route{animation:art-march 26s linear infinite}
  .art-pin{animation:art-bob 5.5s var(--ease-in-out) infinite alternate}
  .art-ripple{animation:art-ripple 5.5s var(--ease-out) infinite}
  .art-house{animation:art-float 15s var(--ease-in-out) infinite alternate}
  .art-leaf{animation:art-leaf 60s linear infinite}
}
@keyframes art-pan{to{transform:translateX(-48px)}}
@keyframes art-lit{0%,55%,100%{opacity:.12}70%,85%{opacity:.85}}
@keyframes art-march{to{stroke-dashoffset:-300}}
@keyframes art-bob{to{transform:translateY(-9px)}}
@keyframes art-ripple{0%{opacity:.7;transform:scale(.3)}80%,100%{opacity:0;transform:scale(2.4)}}
@keyframes art-float{to{transform:translateY(-14px) rotate(2deg)}}
@keyframes art-leaf{0%{transform:translate(0,0) rotate(0)}50%{transform:translate(-30px,560px) rotate(150deg)}100%{transform:translate(0,1160px) rotate(300deg)}}
```
Tip: generate deterministic skylines from `[width,height]` lists so SSR and client markup match (no `Math.random()` in render).

---

## 11. Motion system

### 11.1 Reveal on screen (every card/tile/heading rises in once, staggered)
```ts
const TARGETS = ".icon-badge,.section-card,.stat-card,.landing-card,.panel,.admin-panel,…";   // keep in sync with CSS
export function MotionObserver() {
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") { /* add .in-view to all + MutationObserver */ return; }
    const io = new IntersectionObserver((entries) => {
      entries.filter(e => e.isIntersecting)
        .sort((a,b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
        .forEach((e,i) => { const el = e.target as HTMLElement; el.style.setProperty("--stagger",`${Math.min(i,8)*60}ms`); el.classList.add("in-view"); io.unobserve(el); });
    }, { threshold:.12, rootMargin:"0px 0px -6% 0px" });
    const seen = new WeakSet<Element>();
    const scan = (root: ParentNode) => root.querySelectorAll(TARGETS).forEach(el => { if (!seen.has(el)) { seen.add(el); io.observe(el); } });
    scan(document);
    const mo = new MutationObserver(r => r.forEach(x => x.addedNodes.forEach(n => n instanceof Element && (n.matches(TARGETS) && !seen.has(n) && (seen.add(n), io.observe(n)), scan(n)))));
    mo.observe(document.body,{childList:true,subtree:true});
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
  return null;
}
```
```css
/* head script adds html.js-motion; without JS nothing is hidden */
.js-motion :is(.section-card,.stat-card,.panel,…):not(.in-view){opacity:0;animation:rn-failsafe 1ms 3s forwards}   /* CSS failsafe */
@keyframes rn-failsafe{to{opacity:1}}
@media(prefers-reduced-motion:no-preference){
  .js-motion :is(.section-card,.stat-card,.panel,…):not(.in-view){transform:translateY(18px) scale(.985)}
  .js-motion :is(.section-card,.stat-card,.panel,…).in-view{animation:rn-in 640ms var(--ease-out) var(--stagger,0ms) backwards}
}
@keyframes rn-in{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:none}}
```
Also: route enter (`app/template.tsx` → `<div className="route-enter">` with a 400 ms fade/rise), logo parts animate when the logo first shows, `CountUp` (ease-out cubic, 700 ms, `aria-label` = final value), count and badges pop with `--ease-spring`.

### 11.2 Hover/press
Cards `translateY(-2px)` + `--shadow-md`; photos zoom 1.05 over 900 ms; **glass reflection** = a wide blurred diagonal band (`linear-gradient(105deg, transparent 30%, white22% 44%, white34% 50%, …)`) on `::after` translating `-70% → 70%` over 1.6 s (slow and soft); buttons `:active{transform:scale(.97)}`. Hover only under `@media(hover:hover)`.

### 11.3 Icon animations that explain the task
A single `Icon` component renders SVG paths with `class="icon" data-icon="bell"`. A generated stylesheet keys keyframes on `.icon[data-icon="…"]`, triggered when the parent link/button/tile is hovered or focused: bell rings, heart pulses, compass spins, pin drops, search tilts, chevron nudges, arrow slides, trash shakes, check draws, plus bounces, key turns, calendar flips, message wobbles, logout slides out. 0.6-0.9 s, once per hover, transform only.

---

## 12. File structure (what to create)

```
src/
  app/ (or routes/)
    layout.tsx            fonts, providers, <BrandLoader/> <PageLoader/> <AmbientBackground/> <MotionObserver/>, head script (theme + js-motion + is-loading)
    template.tsx          route-enter wrapper
    styles/
      index.css           ordered @imports (documents the cascade)
      tokens.css          §3
      01-glass.css  02-ambient-blobs.css  03-shell.css  04-cards-tiles.css  05-controls.css
      06-dashboard-map.css  07-phone.css  08-motion.css  09-accessibility.css  10-ui-library.css
      11-map-band-nav.css  12-reveal-placement.css  13-backdrop-art.css  14-backdrop-motifs.css
      icon-motion.css     generated per-icon keyframes
      pages.css           §7
  shared/
    ui/
      icons/ icon-paths.ts, icon.tsx
      brand/ logo.tsx, brand-loader.tsx, brand-loader.css, page-loader.tsx
      surfaces/ card.tsx, section-card.tsx, stat-tile.tsx, action-tile.tsx, icon-badge.tsx,
                surfaces.css, hydro.css, glass.css, index.ts
      motion/ use-sliding-indicator.ts, count-up.tsx, motion-observer.tsx
      ambient-background.tsx, states.tsx (Empty/Error/ComingSoon)
    shell/ site-header.tsx, site-footer.tsx, bottom-tabs.tsx, theme-toggle.tsx, language-switch.tsx
  features/<feature>/ components/…, <feature>.css, api.ts
```
Conventions: one component per file, ≤ 300 lines (extract state/helpers into `*-state.ts`, `*-support.ts`, `*-parts.tsx`); component-owned CSS beside the component and imported by it; feature CSS never restyles shared classes (that is what `styles/` is for); `index.css` order is load order: tokens → component CSS → layers 01-14 → icon-motion → glass variants → pages.

---

## 13. Brand loading scene (first load and every navigation)

Behaviour: a full-screen scene (mark + wordmark over slowly flowing hydro paint, a frosted card, a progress bar) covers the app **until the page is ready**, then fades out and the page's own reveal animations play.

- Head script adds `html.is-loading` before first paint (with `js-motion`). `<PageLoader/>` (client) removes it:
  - first load: wait for the document + `document.fonts.ready` (not every image), minimum 0.6 s, give up waiting after 2.2 s;
  - navigation: capture-phase `click` listener on `document` (capture, **not** bubbling: the framework's Link calls `preventDefault` first); for same-origin `<a>` without modifier keys/`target`/`download` whose pathname differs → add class; `popstate` too; remove when the pathname changes (min 0.25 s); a timer always clears it (4 s navigation, 8 s first load);
  - query/hash-only changes do not trigger it; reduced motion scales minimums to 30%.
- CSS:
```css
.brand-loader{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;overflow:hidden;background:var(--ivory);
  opacity:0;visibility:hidden;pointer-events:none;transition:opacity 620ms var(--ease-in-out),visibility 0s linear 620ms}
html.is-loading .brand-loader{opacity:1;visibility:visible;pointer-events:auto;transition:opacity 260ms var(--ease-in-out),visibility 0s}
html.is-loading{overflow:hidden}
html.is-loading :where(main,.site-header,.site-footer,.bottom-tabs) *{animation-play-state:paused!important}  /* page animations wait, then play */
.bl-paint{position:absolute;width:140vmax;height:100vmax;left:50%;top:50%;margin:-50vmax 0 0 -70vmax;background:var(--hydro-a) center/cover no-repeat;opacity:.55;
  -webkit-mask-image:radial-gradient(55% 55% at 50% 50%,#000 10%,transparent 72%);mask-image:radial-gradient(55% 55% at 50% 50%,#000 10%,transparent 72%)}
.bl-paint.b{background-image:var(--hydro-b);opacity:.45}  .bl-paint.c{opacity:.35}      /* three sheets, different rotation/flip */
.bl-center{position:relative;display:grid;justify-items:center;gap:22px;padding:34px 40px;border-radius:36px;
  background:color-mix(in srgb,#FFFFFF 38%,transparent);-webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5);
  border:1px solid color-mix(in srgb,#FFFFFF 66%,transparent);box-shadow:var(--shadow-lg)}
/* wordmark filled with marbling */
.bl-word .w1,.bl-word .w3{background:var(--hydro-b) 0% 50%/320% auto;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.bl-word .w2{color:#D9A66F}
.bl-bar{width:min(240px,60vw);height:5px;border-radius:99px;overflow:hidden;background:color-mix(in srgb,#234B40 14%,transparent)}
.bl-bar i{display:block;height:100%;width:42%;border-radius:inherit;background:linear-gradient(90deg,#A8B9A0,#234B40,#D9A66F)}
@media(prefers-reduced-motion:no-preference){
  html.is-loading .bl-paint.a{animation:bl-flow-a 18s var(--ease-in-out) infinite alternate}
  html.is-loading .bl-center{animation:bl-rise 800ms var(--ease-out) backwards}
  html.is-loading .bl-mark .logo-mark{animation:bl-float 3.6s var(--ease-in-out) infinite alternate}
  html.is-loading .bl-word .w1{animation:lg-word 700ms var(--ease-out) 400ms backwards,bl-marble 9s var(--ease-in-out) infinite alternate}
  html.is-loading .bl-bar i{animation:bl-bar 1.7s var(--ease-in-out) infinite}
}
@keyframes bl-flow-a{to{transform:translate(6%,-5%) rotate(26deg) scale(1.12)}}
@keyframes bl-marble{to{background-position:100% 50%}}
@keyframes bl-bar{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}
@keyframes bl-float{to{transform:translateY(-7px)}}
@keyframes bl-rise{from{opacity:0;transform:translateY(16px) scale(.96)}}
```
Markup: `<div class="brand-loader" role="status" aria-live="polite" aria-label="Loading …">` + 3 `.bl-paint` + `.bl-center` (mark with two ripple rings, wordmark spans `w1 w2 w3`, `.bl-bar > i`), rendered server-side, hidden by CSS until the class exists.

Logo mark (animated SVG, brand colours): tile `rect rx=14` primary, roof path Ivory, two nest arcs (stroke-dash draw), sun circle Sand. Animate in order: tile pop (spring) → roof drop → arcs draw → sun rise → wordmark parts slide in (`rent`, `&` spins in, `nest`), then the sun twinkles every few seconds. Run it when the logo first appears on screen.

---

## 14. Verification (do this before calling it done)

1. `tsc --noEmit`, `eslint`, unit tests, production build: all must pass; report real output.
2. **Overflow sweep** (headless Chrome via CDP, or Playwright): for each public route at 1440, 820 and 390 px assert `documentElement.scrollWidth === clientWidth`, and list elements whose `getBoundingClientRect().right > clientWidth + 2` (ignore fixed/map/scroller regions). Expected result: none.
3. **Loader sweep:** load each route, wait 3 s, assert `html.is-loading` is gone; click internal links and assert the path changed and the class is gone 2.6 s later; assert page scroll is not locked afterwards.
4. **Visual checks:** screenshot light and dark at 1440 and 390; confirm side panel expanded, collapsed and hover-expanded (does not sit under the map), phone tab bar stays fixed while scrolling, hero slideshow Next/Pause works, glass text readable over art, hydro never under text at full strength.
5. **Accessibility:** keyboard through header, side panel, tab bar, slideshow; focus rings visible; reduced-motion (OS setting or DevTools emulation) = no movement, content visible; reduced-transparency = solid surfaces; contrast ≥ 4.5:1 for body text.
6. Things that can only be verified with a real account/session (signed-in dashboards): say so explicitly rather than claiming they were checked.

Minimal Playwright version of step 2:
```ts
for (const w of [1440, 820, 390]) for (const path of ROUTES) {
  await page.setViewportSize({ width: w, height: 800 }); await page.goto(path);
  await page.waitForFunction(() => !document.documentElement.classList.contains("is-loading"));
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
}
```

---

## 15. Known pitfalls we hit (so you do not)

- A `position:relative` rule on the sliding-pill container silently un-fixed the phone tab bar → add `.bottom-tabs.slide-nav{position:fixed}`.
- `scrollIntoView` inside the pill hook scrolled the whole page on phones → scroll the nav's own container with `scrollTo`.
- A stacking context (`z-index` on the hero) put the dock under the scrim; Leaflet panes (z-index up to 1000) covered the expanded side panel → give the page body its own `isolation:isolate` context and the panel `z-index:40`.
- Collapsing a block with an explicit child height does not animate; use the grid `1fr → 0fr` trick with an `overflow:hidden; min-height:0` wrapper.
- `mix-blend-mode`/opacity on text-bearing glass in dark mode lowers contrast: use `screen` only on the decorative hydro layer.
- White text on Sage/Sand fails contrast (~2.1:1); use Charcoal on them.
- CSS `transform` animations on SVG nodes override the `transform` attribute: wrap in a static `<g>`.
- Fake carousels: autoplay without pause/stop fails WCAG 2.2.2.
- Click listener for the loader must be in the **capture** phase, or framework links (which call `preventDefault`) are skipped.
- A cancelled/hash-only back navigation never changes the pathname → always keep a timeout that lifts the loader.
- Clerk (or any auth widget) injects high-specificity CSS: use `!important` only on its card background/border, nothing else.

---

## 16. Adaptation checklist for a new project

- [ ] Palette hex values and roles replaced in `tokens.css`, `hydro.css` (gradient stops), `glass.css`, `surfaces.css`, dark `--dark-surface` mix.
- [ ] Logo mark redrawn (keep the sequence: tile, symbol, accents, wordmark).
- [ ] Icon set + per-icon motion mapped to the product's verbs.
- [ ] Backdrop motifs swapped for the domain (§10).
- [ ] Nav groups for the side panel defined (≤ 5 items on the phone bar).
- [ ] Which pages are dashboards (side panel) vs public (top bar) decided.
- [ ] Reveal target list synced between CSS and `MotionObserver`.
- [ ] Verification sweep (§14) green; spec + progress docs updated.
