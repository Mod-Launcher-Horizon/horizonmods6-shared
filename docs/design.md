# Design: Tidewater, violet edition

Identity comes from the neon **H-orbit logo** (`brand/logo-master.png`): violet planet ring, white-lilac H, four-point star.

## Colour (tokens in `ui/src/tokens.css`)
- All neutrals share one deep-indigo hue (~262deg). Chrome (title bar, status bar) is one step darker than the content.
- `--hz-brand` (solid violet) is reserved for Launch / primary CTA and the logo. `--hz-accent` (light violet) is for links, focus, active tab.
- Semantic colours are separate and never brand colours: `--hz-ok` mint, `--hz-amber` warning, `--hz-danger` red.
- Themes (app, Settings → Appearance, stored in `localStorage`): **Violet** (default), **Midnight** (near-black), **Dusk** (warm magenta-violet). They only override tokens (`:root[data-theme=...]` in the app stylesheet).
- Glow is used on two things only: the Launch button and the active top tab. Everything else is flat.

## Layout (app): Steam-style client frame
- Frameless window: the top bar is the title bar (`data-tauri-drag-region` + own minimize/maximize/close). Onboarding has its own slim bar.
- Top tabs: Home, Discover, Garage, Workshop; search pill (Ctrl K), settings gear, account avatar.
- Left list on library-like pages (hidden on Discover, Workshop, Settings, Sign-in): game entry, Tools (Sequence, Loadouts, Updates, Transfers), installed mods with on/off dot.
- Bottom status bar: "+ Add a mod", Downloads progress, game and Atlas state.
- Right panel: a full-height column flush with the app's right edge (portal into the shell's `#panel-slot`), fades/slides in; shows the selected mod, or the game card (icon in an orbit ring, store, path, "Choose game folder") when nothing is selected. Discover's detail drawer and all modals render on `<body>` with the same geometry (between the bars, flush right) because a fixed overlay inside an animated page would be sized by that page.
- The ambient background (violet/magenta radial glows) is on the content area only.

## Details
- Scrollbars are custom (slim, indigo, violet on hover) in the app and the site.
- Page entrance is a short fade/slide; everything animated is disabled under `prefers-reduced-motion`.
- No build or Atlas text in the UI (the game version is fixed). The title bar shows the name only.
- The game is chosen by folder; its exe and banner are found by content (PE header + publisher marker; 16:9 PNG header), never by file name.
- Discover shows sample mods while the server is unreachable and nothing is cached; Settings → Demo installs placeholder mods into the Garage.

## Motifs
- **Orbit ring** (`OrbitRing`): progress around the game icon during Launch (applying 25%, verifying 55%, starting 85%, running 100%), star at the progress point.
- **Generated cover art** (`coverArt()` in `@horizon/ui`, rendered as SVG by the app and the site): skyline under a ringed planet, stable per mod ident. No external images.
- "Load horizon" bar: loadout health as segments (mint on, amber clash, muted off).

## Typography
Sora (display), Manrope (body), JetBrains Mono (labels). Do not use Pricedown or any Rockstar asset, logo or font. Write "GTA VI" descriptively only, never as part of the product name.

## Process notes
- Mockups were iterated four times in Claude Design; the user rejected "vibecoded" looks (rainbow palettes, retro, gimmicks) in favour of one harmonious hue family.
- Inspiration was taken from the principles of other launchers (ambient glow, rich detail panel, real artwork, roomy spacing, Steam-like frame), not from their assets or code.
- Headless Edge + DevTools protocol is used to screenshot screens (see `docs/project-status.md`, "Visual checks").
