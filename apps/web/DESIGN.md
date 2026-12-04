---
name: GrammaLab
description: Tactile cut-paper and kraft-board automaton design system for interactive formal languages and automata.
world: "kinetic-sculpture-automata-crank-paper-menagerie"
colors:
  crimson-fold: "#a52420"
  crimson-deep: "#7c1815"
  crimson-bright: "#ba302b"
  crimson-tint: "#f4dfdc"
  forest-accept: "#1b5438"
  forest-tint: "#dcebe2"
  kraft-base: "#c3af91"
  kraft-light: "#d1c0a5"
  kraft-deep: "#af9876"
  kraft-seam: "#7c6648"
  kraft-rule: "rgba(66, 51, 33, 0.38)"
  pulp-bright: "#f8f5ed"
  pulp-base: "#f0ece3"
  pulp-shaded: "#e2dacd"
  pulp-crease: "#cfc5b3"
  ink-charcoal: "#201d19"
  ink-muted: "#322a21"
  ink-subtle: "#4e4234"
typography:
  display:
    fontFamily: "Staatliches, Archivo, sans-serif"
    fontSize: "4.75rem"
    fontWeight: 400
    lineHeight: 1.03
    letterSpacing: "0.02em"
  headline:
    fontFamily: "Staatliches, Archivo, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 400
    lineHeight: 1.03
    letterSpacing: "0.02em"
  title:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0em"
  body:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "0em"
  label:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.01em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "0em"
    fontFeature: "tnum"
rounded:
  none: "0px"
  cut: "1px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  3xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.crimson-fold}"
    textColor: "{colors.pulp-bright}"
    typography: "{typography.label}"
    rounded: "{rounded.cut}"
    padding: "10px 20px"
  button-secondary:
    backgroundColor: "{colors.pulp-base}"
    textColor: "{colors.ink-charcoal}"
    typography: "{typography.label}"
    rounded: "{rounded.cut}"
    padding: "10px 20px"
  button-secondary-hover:
    backgroundColor: "{colors.pulp-bright}"
    textColor: "{colors.ink-charcoal}"
  button-ink:
    backgroundColor: "{colors.ink-charcoal}"
    textColor: "{colors.pulp-bright}"
    typography: "{typography.label}"
    rounded: "{rounded.cut}"
    padding: "10px 20px"
  input-slotted:
    backgroundColor: "{colors.pulp-base}"
    textColor: "{colors.ink-charcoal}"
    typography: "{typography.mono}"
    rounded: "{rounded.cut}"
    padding: "10px 16px"
  input-recessed:
    backgroundColor: "{colors.pulp-bright}"
    textColor: "{colors.ink-charcoal}"
    typography: "{typography.body}"
    rounded: "{rounded.cut}"
    padding: "10px 14px"
  nav-tab:
    backgroundColor: "{colors.pulp-base}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
  nav-tab-active:
    backgroundColor: "{colors.crimson-fold}"
    textColor: "{colors.pulp-bright}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
  chip-preset:
    backgroundColor: "{colors.pulp-base}"
    textColor: "{colors.ink-charcoal}"
    typography: "{typography.mono}"
    rounded: "{rounded.cut}"
    padding: "4px 10px"
  chip-preset-active:
    backgroundColor: "{colors.crimson-fold}"
    textColor: "{colors.pulp-bright}"
    typography: "{typography.mono}"
    rounded: "{rounded.cut}"
    padding: "4px 10px"
  chip-accept:
    backgroundColor: "{colors.forest-tint}"
    textColor: "{colors.forest-accept}"
    typography: "{typography.label}"
    rounded: "{rounded.cut}"
    padding: "4px 10px"
  chip-reject:
    backgroundColor: "{colors.crimson-tint}"
    textColor: "{colors.crimson-deep}"
    typography: "{typography.label}"
    rounded: "{rounded.cut}"
    padding: "4px 10px"
  sheet-pulp:
    backgroundColor: "{colors.pulp-base}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.cut}"
    padding: "24px"
  sheet-ledger:
    backgroundColor: "{colors.pulp-bright}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.cut}"
    padding: "24px"
  plate-tab:
    backgroundColor: "{colors.pulp-base}"
    textColor: "{colors.ink-charcoal}"
    typography: "{typography.label}"
    rounded: "{rounded.cut}"
    padding: "6px 20px"
  stage-shadowbox:
    backgroundColor: "{colors.kraft-light}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.cut}"
    padding: "24px"
---

# Design System: GrammaLab

## Overview

**Creative North Star: "The Paper Automaton Workbench"**

GrammaLab treats formal language theory as a physical, hand-cut mechanical workshop rather than a software dashboard. Every surface behaves like matte archival cardstock assembled on a scored kraft cutting mat under a single top-left studio lamp: warm fibrous kraft board forms the structural chassis, crisp cotton-pulp sheets hold formal definitions and diagnostic reasoning, charcoal letterpress ink carries high-contrast mathematical notation, and a single crimson fold marks whatever state, symbol, tab, or crank is live right now.

This material split exists to serve mathematical truth and legibility in equal measure. On the Persuade-mode portada (`/`), the kraft workbench lets cut-paper state discs (`q₀`, `q₁`, `q₂`), riveted linkage bars, a folded concertina stack, and a rotary crank demonstrate deterministic execution at a glance. Across the Operate-mode laboratory screens (`/comparativa`, `/constructor`, `/simulador`, `/ejercicios`), the exact same world shifts weight toward bright pulp-white working sheets so grammar editors, transition tables, CYK matrices, and Socratic tutor drawers remain razor-sharp on a laptop screen or under a classroom projector.

The system explicitly rejects generic SaaS card grids, pill-rounded buttons, glossy plastic gradients, dark-mode neon charts, eyebrow kickers, and developer or infrastructure jargon in the visible UI.

**Key Characteristics:**
- **Tactile paper strata:** Warm kraft-board chassis (`#c3af91`) anchoring bright pulp-white sheets (`#f0ece3` / `#f8f5ed`) and charcoal letterpress ink (`#201d19`).
- **Single kinetic accent:** Matte crimson (`#a52420`) reserved strictly for live state, active navigation, primary actions, and rejection signals; deep forest green (`#1b5438`) reserved solely for acceptance verdicts and valid minimal corrections.
- **Die-cut mechanical geometry:** Knife-cut `1px` edges, physical slot notches, riveted button ears, and circular state discs lit from a consistent top-left light source.
- **Self-hosted editorial and formal typography:** Condensed letterpress uppercase display (`Staatliches`), clean UI sans (`Archivo`), and tabular monospace (`JetBrains Mono`) served locally with zero external font dependencies.
- **Projector-grade Operate clarity:** Dense formal tables, grammar editors, traces, and Socratic explanations always sit on bright matte pulp stock with generous breathing room and zero nested card clutter.

## Colors

All neutral tones sit inside a single warm archival hue corridor (kraft, cotton pulp, and letterpress charcoal), paired with one kinetic crimson accent and one botanical forest semantic role. Compared with the initial surface brief estimates, shipped `:root` tokens were calibrated slightly deeper so every surface retains crisp contrast under bright classroom projection.

### Primary
- **Crimson Fold** (`#a52420`): Primary active accent for primary die-cut buttons, the active navigation tab, brand emblem plate, live input-tape cell, active DFA state disc and linkage bar, active PDA stack pleat, focus rings, text selection, and display headline emphasis.
- **Crimson Deep** (`#7c1815`): Pressed border edge on crimson cardstock, high-contrast ink inside rejection chips and inline error alerts, and secondary inline text links (`Ver biblioteca`, `Avanzar`, `Diseñar tu propia gramática`).
- **Crimson Bright** (`#ba302b`): Lit highlight reserved for the protruding rotary crank knob tip.
- **Crimson Tint** (`#f4dfdc`): Soft matte wash for rejection verdict seals, residual stack symbol chips, and inline validation alerts.

### Secondary
- **Forest Accept** (`#1b5438`): Deep botanical ink and border reserved strictly for deterministic acceptance seals (`Aceptada`, `Vaciada`), valid minimal-correction callouts, and confirmation notices.
- **Forest Tint** (`#dcebe2`): Pale matte wash behind acceptance seals, minimal-correction banners, and session confirmation notices.

### Neutral
- **Warm Kraft Board** (`#c3af91`): Base workbench canvas tiled with `/textures/kraft-board.png` (`512px × 512px`), sticky header backdrop, and die-cut notch cut-through ground.
- **Light Kraft Relief** (`#d1c0a5`): Raised cardstock surface for automaton shadowboxes housing live state diagrams and stack chutes.
- **Deep Kraft Band** (`#af9876`): Recessed alternating workbench bands (tinted at 22% for editorial contrast sections, 55% for the footer) and scrollbar tracks.
- **Kraft Seam** (`#7c6648`): Structural hairline and `2px` seams framing the header, scored vertical board borders, shadowbox dividers, and recessed input borders.
- **Kraft Rule** (`rgba(66, 51, 33, 0.38)`): Quiet internal ink rules dividing grammar ledger entries, contrast subsections, and toolbar actions inside pulp sheets.
- **Bright Pulp Stock** (`#f8f5ed`): Highest-luminance matte paper stock for ruled grammar ledgers, form inputs, active hover surfaces, and inverse text on crimson or charcoal plates.
- **Standard Pulp Sheet** (`#f0ece3`): Core cut-paper sheet and tab surface tiled with `/textures/pulp-paper.png` (`512px × 512px`) for editorial panels, resting DFA discs, die-cut tabs, and secondary buttons.
- **Shaded Pulp Stock** (`#e2dacd`): Subtle recessed paper tone for consumed tape symbols, Chomsky classification tags, inactive segmented tabs, and hover washes inside pulp sheets.
- **Pulp Crease** (`#cfc5b3`): Shaded fold tone reserved for paper creases and folded underside planes.
- **Letterpress Charcoal** (`#201d19`): Primary high-contrast ink for display titles, body prose on kraft or pulp, active notation, dark `ink` variant buttons, and selected Socratic hint tabs.
- **Muted Charcoal Ink** (`#322a21`): Secondary prose ink inside pulp sheets, grammar production sublines, and resting navigation labels.
- **Subtle Umber Ink** (`#4e4234`): Low-emphasis ink strictly for input placeholder text.

### Named Rules
**The One Crimson Fold Rule.** Crimson (`#a52420`) occupies at most 10% of any viewport and is reserved exclusively for live execution focus, the active navigation tab, primary calls to action, and rejection diagnostics. Never flood full-width sections or passive containers with crimson.

**The Forest-for-Verdicts Rule.** Forest green (`#1b5438` on `#dcebe2`) appears only to certify deterministic mathematical acceptance, a valid minimal correction, or a completed session action. Never use green for generic marketing buttons, decorative icons, or neutral badges.

**The Pulp-Sheet Work Surface Rule.** On every Operate-mode screen (`/comparativa`, `/constructor`, `/simulador`, `/ejercicios`), dense reading and editing surfaces—grammar editors, instantaneous configuration tables, CYK parse grids, exercise prompts, and Socratic tutor drawers—sit on Bright Pulp (`#f8f5ed`) or Standard Pulp (`#f0ece3`) with Letterpress Charcoal (`#201d19`) ink so every symbol remains effortless to read from the back row of a projected classroom. Kraft board (`#c3af91` / `#d1c0a5`) remains the outer workbench frame and automaton chassis, never the background behind small monospace tables.

## Typography

**Display Font:** Staatliches (self-hosted WOFF2, fallback `Archivo, sans-serif`)
**Body Font:** Archivo variable `100–900` (self-hosted WOFF2, fallback `system-ui, -apple-system, sans-serif`)
**Label/Mono Font:** JetBrains Mono variable `100–800` (self-hosted WOFF2, fallback `ui-monospace, SFMono-Regular, monospace`)

**Character:** Woodblock poster conviction meets technical monograph clarity. Condensed uppercase `Staatliches` stamps architectural authority on headlines without consuming vertical height, `Archivo` delivers calm Spanish prose and crisp UI controls at every weight, and `JetBrains Mono` locks formal grammar symbols (`G = (V, Σ, P, S)`, `ε`, `q₀`, `δ`) onto an unwavering tabular grid.

### Hierarchy
- **Display** (`400`, `4.75rem` on desktop scaling down from `3.25rem` mobile and `4.25rem` tablet, `1.03` line-height, `0.02em` tracking, uppercase, `text-wrap: balance`): Hero headline only (`HomePage`), with subtle letterpress highlight (`0 1px 0 rgba(255, 248, 234, 0.3)`).
- **Headline** (`400`, `2.25rem` scaling from `1.875rem` mobile; `1.75rem` for ledger headers, `1.03` line-height, `0.02em` tracking, uppercase): Section headings (`h2`), ledger titles, and modal dialog titles.
- **Title** (`700`, `1rem`, `1.4` line-height): Sub-section headings (`h3`) inside pulp sheets (e.g., `Memoria finita · L₁`, `Memoria en pila · L₂`) and grammar list item names.
- **Body** (`400`, `1rem`–`1.06rem` lead prose and `0.875rem`–`0.98rem` dense explanations, `1.625` line-height, max measure `46ch`–`62ch`): Explanations, exercise statements, diagnostic prose, and Socratic tutor guidance.
- **Label** (`600`–`700`, `0.875rem` buttons/tabs and `0.75rem` plate tabs/badges, `1.25` line-height, `0.01em`–`0.04em` tracking): Navigation tabs, die-cut buttons, plate tabs, Chomsky badges, and verdict seals.
- **Mono** (`700` active notation / `400`–`600` inline formulas, `0.75rem` captions up to `1.5rem` DFA state discs, `1.35` line-height, `font-variant-numeric: tabular-nums`): Input tape symbols, grammar rules (`S → aS | bS`), state labels with subscripts (`q₀`, `q₁`, `q₂`), stack symbols, step counters, and the `GrammaLab` brand wordmark (`1rem`, `700`, `-0.02em` tracking).

### Named Rules
**The Tabular Formalism Rule.** Every mathematical tuple, production rule, tape cell, state subscript, stack depth counter, and step number uses `JetBrains Mono` with `tabular-nums` so numbers and symbols never jitter during step-by-step simulation or live playback.

**The No-Kicker Rule.** Sections open directly with their `Staatliches` heading—never precede headlines with micro-uppercase eyebrow labels, decorative pills, or numbered section tags.

## Layout

GrammaLab sits inside a continuous vertical architectural frame scored into the kraft board (`max-w: 1340px`, bordered left and right by `1px` scored grooves with subtle inner highlight), beneath a sticky tabbed navigation header (`max-w: 1320px`). Horizontal rhythm steps from `16px` (`px-4`) on `320px` mobile to `24px` (`sm:px-6`) at `640px` and `32px` (`lg:px-8`) at `1024px+`. Vertical sections separate cleanly via `2px` horizontal board seams and `48px`–`64px` (`py-12` / `sm:py-16`) breathing bands.

Asymmetry is intentional across desktop (`1024px+`): the hero workbench splits `0.88fr / 1.12fr` to privilege the mechanical automaton stage; the contrast band splits `1.2fr / 1fr` (pulp explanation sheet beside the ruled grammar ledger); the diagnostic band splits `1fr / 1.1fr` (flat prose on kraft beside a single raised pulp diagnostic sheet). Within the automaton stage, the two bays split `1.52fr / 1fr` above `640px` (`L₁ · AFD` beside `L₂ · AP`) and stack cleanly below `640px`.

### Operate-Mode Lab Translation

To preserve the paper-automaton identity across the four laboratory views while eliminating visual clutter during extended study or classroom projection:

- **Shared shell & framing:** All routes render inside `AppShell`'s sticky die-cut navigation bar and `1340px` scored kraft frame. Keep section chrome compact on Operate screens (`16px`–`24px` top padding instead of marketing hero spacing) so the active tool fills the first viewport immediately.
- **Comparativa (`/comparativa`):** Reuse the side-by-side kraft relief shadowbox (`1fr / 1fr` or `1.3fr / 1fr` on `lg`, stacked below `sm`) topped by `PaperPlateTab` headers (`L₁ · AFD` and `L₂ · AP`), driven by a single shared slotted string input and rotary crank / step transport bar so students witness memory-finite vs. stack divergence synchronously. Place comparative configuration tables beneath on a Bright Pulp ledger sheet.
- **Constructor (`/constructor`):** Asymmetric two-column workbench (`lg:grid-cols-[320px_minmax(0,1fr)]`): left column is a `ledger-ruled` template & saved-grammar catalog (`Plantillas oficiales` + user grammars); right column is a clean `surface-pulp` working sheet combining the guided production editor, textual quick editor (`ε`, `lambda`, `''`), instant Chomsky classification seal, and JSON import/export controls. Never bury form controls inside multiple nested sub-cards.
- **Simulador (`/simulador`):** Primary focal canvas (`lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)]`): left side holds the dual visualizer (DFA cut-paper graph / PDA tape + concertina stack / CYK triangular matrix rendered on crisp pulp paper for maximum contrast) anchored at the bottom by the overhanging kraft step-transport plinth (`Play`, `Pause`, step stops, `Avanzar`, `Reiniciar`, rotary crank slider); right side holds a single tabbed `surface-pulp` sheet switching cleanly between the instantaneous configuration table and the formal rejection diagnostic (with one-click `Probar corregida`).
- **Ejercicios (`/ejercicios`):** Primary focused `surface-pulp` examination sheet (`max-w: 760px` or left column `1.25fr`) containing one active exercise prompt, modality/difficulty filter strip (`Pertenencia`, `Clasificación`, `Corrección`), interactive answer controls, and immediate deterministic verdict seal. Pair it on desktop (`lg`) with a calm right-hand `ledger-ruled` Socratic Tutor sheet (or slide-over paper drawer on smaller screens) offering progressive `Nivel 1 / 2 / 3` hint tabs, error explanation, and contextual chat—strictly separated from the deterministic grading seal.

### Named Rules
**The Scored Frame Rule.** Every page lives inside the continuous `1340px` scored kraft board frame with `2px` horizontal seams separating major bands—never float disconnected SaaS hero boxes over empty white space.

**The Single-Task Workbench Rule.** Every Operate-mode route dedicates ≥65% of the desktop viewport to one primary mathematical surface (comparison stage, grammar editor, automaton visualizer, or active exercise sheet), capping visible top-level panels to two columns on `lg` and zero nested cards inside cards.

## Elevation & Depth

Depth in GrammaLab is architectural and physical, never decorative glassmorphism or diffuse SaaS drop-glow. Every lifted sheet, tab, disc, and shadowbox shares one **top-left directional light source**: shadows always project down-right in warm sepia-umber (`rgba(26–30, 17–21, 8–10)`), paired with a crisp `1px` bright lit highlight along the top cut edge (`inset 0 1px 0`) and a darker underside paper thickness bevel (`inset 0 -1px` to `-3px`). Recessed channels (form inputs, the bellows chute, and the carved crank groove) invert the cue using inward top-left shadows.

### Shadow Vocabulary
- **Tab Elevation (`--shadow-tab`)** (`box-shadow: 2px 4px 8px rgba(30, 21, 10, 0.28), 0 1px 2px rgba(30, 21, 10, 0.2), inset 0 1px 0 rgba(255, 253, 247, 0.78), inset 0 -1px 0 rgba(96, 77, 53, 0.34)`): Small die-cut paper elements resting directly on kraft board—navigation tabs, secondary buttons, plate tabs, tape cells, slotted inputs, and the step-transport bar.
- **Sheet Elevation (`--shadow-sheet`)** (`box-shadow: 4px 9px 18px rgba(30, 21, 10, 0.26), 1px 2px 4px rgba(30, 21, 10, 0.18), inset 0 1px 0 rgba(255, 253, 247, 0.8), inset 0 -1px 0 rgba(102, 82, 56, 0.28)`): Full working pulp sheets—editorial sheets, official grammar ledgers, diagnostic sheets, modal dialogs, and the mobile navigation drawer.
- **Shadowbox Elevation (`--shadow-box`)** (`box-shadow: 6px 12px 24px rgba(28, 19, 9, 0.34), 2px 4px 8px rgba(28, 19, 9, 0.22), inset 0 1px 0 rgba(255, 247, 232, 0.45), inset 0 -2px 0 rgba(86, 67, 43, 0.36)`): Thick kraft-board relief chambers housing interactive automata.
- **Plinth Elevation (`--shadow-plinth`)** (`box-shadow: 0 10px 20px rgba(26, 17, 8, 0.38), 0 3px 6px rgba(26, 17, 8, 0.24), inset 0 1px 0 rgba(255, 246, 228, 0.52), inset 0 -3px 0 rgba(74, 56, 35, 0.44)`): Overhanging 3D cardstock transport shelf carrying the rotary crank and playback controls.
- **Recess Elevation (`--shadow-recess`)** (`box-shadow: inset 2px 3px 7px rgba(30, 21, 10, 0.34), inset -1px -1px 0 rgba(255, 246, 228, 0.48)`): Carved input wells inside modal forms and Operate-mode editors.
- **Crimson Fold Elevation (`--shadow-crimson`)** (`box-shadow: 3px 6px 14px rgba(64, 13, 10, 0.38), 0 1px 3px rgba(30, 21, 10, 0.26), inset 0 1px 0 rgba(255, 200, 194, 0.32), inset 0 -2px 0 rgba(78, 13, 11, 0.56)`): Active crimson paper folds—primary buttons, active nav tab, active tape cell, and active DFA state disc.

### Named Rules
**The Top-Left Lamp Rule.** Every cast shadow projects downward and to the right with warm umber pigment—never use centered ambient glow, pure black `#000` drop shadows, or reversed bottom-right highlights.

**The Matte Cardstock Rule.** Surfaces stay strictly matte with paper-grain overlays (`/textures/kraft-board.png` and `/textures/pulp-paper.png`) and `1px` edge bevels; never apply glass blur (`backdrop-filter`), specular plastic shine, or neon outer glows.

## Shapes

Every silhouette reads as hand-cut cardstock or punched mechanical hardware:

- **Knife-Cut Corners (`1px`):** All rectangular buttons, inputs, pulp sheets, ledgers, badges, tape cells, and shadowboxes use a nearly sharp `1px` radius—crisp enough to look blade-cut without harsh digital aliasing.
- **True Zero (`0px`):** Connected navigation tab strips, board seams, segmented control wells, bellows pleats, and overhanging crank shelves keep square `0px` edges where pieces butt tightly together.
- **Die-Cut Circles (`9999px`):** Reserved exclusively for mechanical or formal circular parts—DFA state discs (`q₀`, `q₁`, `q₂`) with double concentric rings for accepting states, riveted linkage bars, brass/charcoal rivets, the carved crank groove, and the rotary crank hub/knob.
- **Physical Slot Notches:** Rectangular paper tabs, inputs, and buttons carry small `5px × 9px` left/right cut-through notches (`.slot-notch-left` / `.slot-notch-right`) and pulp sheets carry centered `14px × 5px` top notches (`.slot-notch-top`) painted with the underlying kraft board texture and inset shadows—achieved cleanly without `clip-path` polygon clipping so shadows and borders remain intact.
- **Geometric Miter Iconography (`PaperIcons.tsx`):** Custom inline SVGs drawn with `1.7–2px` stroke width, `strokeLinecap="square"`, and `strokeLinejoin="miter"` (no soft rounded icon packs or emoji glyphs).

### Named Rules
**The Knife-Cut Edge Rule.** Rectangular paper surfaces use `1px` radius (or `0px` on flush seams) and never exceed `2px`; pill shapes (`9999px`) belong strictly to circular automaton states, rivets, linkages, and crank channels—never to text buttons or cards.

## Components

Every component is mechanical, keyboard-operable, and grounded in physical cardstock behavior. Tactile press transitions run at `150ms`; state transitions and bellows folds decelerate along `--ease-paper` (`cubic-bezier(0.22, 1, 0.36, 1)`) over `200ms`–`320ms`; autoplay ticks every `900ms`; and `@media (prefers-reduced-motion: reduce)` collapses all transitions and animations to `0.01ms`.

### Buttons
Tactile die-cut cardstock bars (`PaperButton`, `PaperLinkButton`) that physically depress by `1px` on click.
- **Shape:** Knife-cut rectangle (`1px` radius) with a left die-cut notch (`5px × 9px`) and either a right die-cut notch or an attached `16px × 16px` kraft **rivet ear** (`withRivet`) pinned with a `6px` charcoal eyelet on flagship calls to action.
- **Primary (`variant="primary"`):** Crimson Fold (`#a52420`) with multiply pulp grain, Bright Pulp text (`#f8f5ed`), `1px` Crimson Deep border (`#7c1815`), `--shadow-crimson`, padding `10px 20px` (`px-5 py-2.5`), `14px` semibold `Archivo`.
- **Secondary (`variant="secondary"`):** Standard Pulp (`#f0ece3`) with pulp grain, Letterpress Charcoal text (`#201d19`), `--shadow-tab`, padding `10px 20px`.
- **Ink (`variant="ink"`):** Letterpress Charcoal (`#201d19`), Bright Pulp text (`#f8f5ed`), `--shadow-tab`, used for high-contrast editorial actions inside pulp sheets (`Abrir comparativa completa`).
- **Hover / Focus / Active:** Primary brightens (`brightness(1.05)`), Secondary shifts to Bright Pulp (`#f8f5ed`), Ink lightens subtly (`#312c26`). Active press shifts `translateY(1px)`. Keyboard focus draws a `2px solid #a52420` ring offset `2px`.

### Chips & Verdict Seals
Compact knife-cut paper tags (`1px` radius, `11px`–`12px` bold) for live presets, Chomsky classifications, and deterministic outcomes.
- **Preset String Chips:** `JetBrains Mono` (`12px` bold), padding `4px 10px`, Standard Pulp (`#f0ece3`) resting with `1px` Kraft Seam border; switches to solid Crimson Fold (`#a52420`) with Bright Pulp ink when selected.
- **Accepted Verdict Seal:** Forest Tint (`#dcebe2`) fill, Forest Accept (`#1b5438`) text and border, paired with `CheckSealIcon`.
- **Rejected Verdict Seal / Residual Stack Chip:** Crimson Tint (`#f4dfdc`) fill, Crimson Deep (`#7c1815`) text and border, paired with `AlertPinIcon`.
- **Chomsky Taxonomy Tag:** Shaded Pulp (`#e2dacd`) fill, Letterpress Charcoal (`#201d19`) text, `1px` Kraft Seam border, padding `2px 6px` (`Tipo 3 · Regular`, `Tipo 2 · Libre de contexto`).

### Cards / Containers
Un-nested cut-paper sheets resting directly on the kraft workbench—never cards nested inside cards.
- **Corner Style:** Knife-cut `1px` radius with centered `14px × 5px` top slot notch.
- **Standard Pulp Sheet (`.surface-pulp`):** `#f0ece3` + `/textures/pulp-paper.png`, `1px` warm seam border, `--shadow-sheet`, padding `24px`–`32px`. Used for explanatory sheets, diagnostic sheets, and Operate-mode primary editors/exercises.
- **Ruled Ledger Sheet (`.ledger-ruled`):** Bright Pulp (`#f8f5ed`) + `/textures/pulp-paper.png`, `--shadow-sheet`, `2px` charcoal header rule and `1px` `--kraft-rule` row dividers. Used for the 6 official templates catalog, saved grammar lists, and Socratic tutor drawers.
- **Kraft Relief Shadowbox (`.surface-kraft-panel`):** Light Kraft (`#d1c0a5`) with subtle directional gradient, kraft texture, and `--shadow-box` depth, housing automaton bays.

### Inputs / Fields
Two field styles matching context: workbench live-entry bars and recessed form fields.
- **Slotted String Bar (Workbench Input):** Standard Pulp (`#f0ece3`) die-cut bar with left/right notches, `--shadow-tab`, inline bold `Cadena:` prefix, and transparent `JetBrains Mono` (`16px` bold) input. Focus adds a `2px` Crimson Fold ring (`focus-within:ring-2`). Caret renders in Crimson Fold (`#a52420`).
- **Recessed Form Field (Dialogs & Operate Forms):** Bright Pulp (`#f8f5ed`), `1px` Kraft Seam border, `--shadow-recess` inward shadow, padding `10px 14px`, `14px` `Archivo` (or `JetBrains Mono` for formal rules), Subtle Umber (`#4e4234`) placeholder. Inline validation errors render below in a Crimson Tint (`#f4dfdc`) alert box with Crimson Deep text.

### Navigation
Sticky full-width kraft header (`border-b-2` Kraft Seam, soft downward cast shadow) holding three distinct die-cut assemblies inside `1320px`:
- **Brand Plate:** Two-part riveted plate pairing a Crimson Fold `FoldEmblemIcon` square with a right-notched pulp nameplate displaying `GrammaLab` in bold `JetBrains Mono`.
- **Desktop Tab Strip (`md+`):** Connected `0px`-radius pulp tabs separated by Kraft Seam dividers; outer edges carry side notches while the active route lifts vertically (`-my-1`, `surface-crimson`, Bright Pulp ink) with a top cut-out notch.
- **Account Tab:** Right-aligned pulp tab flanked by narrow `10px` crimson edge strips (right strip punched with a pulp pinhole) when signed out, or a double-notched pulp nameplate with `UserStampIcon`, user name, and `Salir` control when authenticated.
- **Mobile Treatment (`< 768px`):** Collapses nav strip into a square pulp menu button (`MenuTabsIcon` / `CloseMarkIcon`) toggling a full-width pulp paper drawer (`--shadow-sheet`) with full-width crimson active links and login/register buttons.

### Automaton Relief Stage & Rotary Crank
Signature interactive component (`PaperAutomatonStage`) uniting deterministic simulation with physical paper mechanics:
- **Plate Tabs (`PaperPlateTab`):** Die-cut pulp nameplates (`L₁ · AFD (Tipo 3)`, `L₂ · AP (Pila)`) overlapping the top border of the kraft shadowbox by `-14px`.
- **DFA Cut-Paper Linkage Bay:** Live tabular tape cells (`32px` height; active cell lifts `-2px` in Crimson Fold, consumed cells step down to Shaded Pulp), start cut-paper triangle, circular pulp state discs (`72px`–`78px`; accepting `q₂` bears an inset `2px` concentric ring; active disc flips to Crimson Fold and lifts `-4px` at `scale(1.05)`), cut-paper self-loop arcs, and riveted kraft linkage bars that turn crimson on active transition.
- **PDA Concertina Bellows Bay:** Recessed kraft vertical chute (`.bellows-chute`, `perspective: 460px`) bordered by protruding cardstock guide rails, displaying `⊥ / Pila vacía` when empty or matte 3D folded cardstock pleats (`rotateX(16deg)` upper lit face + `rotateX(-34deg)` shaded crease, entering via `pleatUnfold 280ms var(--ease-paper)`), turning crimson on the active top push or residual rejection symbol.
- **Overhanging Crank Plinth & Step Strip:** Wide cardstock shelf extending `6px` beyond each side of the shadowbox (`--shadow-plinth`), featuring a carved dark-umber slot groove, a pointer- and keyboard-operable (`role="slider"`, `Arrow` / `Home` / `End`) crimson rotary hub whose riveted arm sweeps `15°–165°` in sync with simulation progress, and a side-notched pulp step-control strip (`Play`/`Pause`, numbered stops, `Avanzar`/`Reiniciar`, `ResetCrankIcon`).

### Official Grammar Ledger & Diagnostic Sheet
Reusable informational patterns designed to carry directly into `/constructor`, `/simulador`, and `/ejercicios`:
- **Official Grammar Ledger:** Bright Pulp sheet (`--pulp-bright`) listing templates separated by `--kraft-rule` hairlines, each row displaying short name, Shaded Pulp Chomsky tag, single-line tabular monospace production summary, and a right arrow shifting `2px` on hover into `/simulador`.
- **Diagnostic & Socratic Sheet:** Standard Pulp sheet pairing the rejected monospace string chip and red `Rechazada` seal with plain Spanish diagnosis, highlighted residual stack chips, a Forest Tint minimal-correction bar (`Probar corregida` deep link), and a Charcoal-selected `role="tablist"` cycling `Nivel 1 · Conceptual`, `Nivel 2 · Regla y pila`, and `Nivel 3 · Corrección guiada`.

## Do's and Don'ts

### Do:
- **Do** keep every Operate-mode reading, editing, table, and CYK matrix surface on Bright Pulp (`#f8f5ed`) or Standard Pulp (`#f0ece3`) with Letterpress Charcoal (`#201d19`) ink so notation stays crisp on classroom projectors.
- **Do** reserve Crimson Fold (`#a52420`) strictly for live execution state, active navigation tabs, primary actions, and rejection cues—keeping it under ~10% of the visible screen.
- **Do** render every formal symbol, tuple, production, tape cell, state subscript, and step number in `JetBrains Mono` with `tabular-nums`.
- **Do** preserve top-left directional sepia shadows (`--shadow-tab` through `--shadow-plinth`) and `1px` blade-cut corners on rectangular paper pieces, reserving `9999px` circles strictly for state discs, rivets, linkages, and crank channels.
- **Do** keep all simulation controls, rotary sliders, dialogs, and Socratic hint tabs fully operable by keyboard with visible `2px solid #a52420` focus outlines and `prefers-reduced-motion` compliance.
- **Do** write all visible UI copy in clear, natural Spanish centered on formal language concepts, with zero technical implementation jargon.

### Don't:
- **Don't** place dense monospace tables, multi-line grammar editors, or long exercise statements directly on dark textured kraft board (`#af9876` / `#c3af91`).
- **Don't** introduce generic SaaS 4-card feature rows, nested cards inside cards, pill-rounded buttons (`border-radius > 2px`), glassmorphism (`backdrop-filter`), or dark-mode neon charts.
- **Don't** add micro-uppercase eyebrow kickers above section headlines, emoji/glyph icons, or external web-font CDN requests.
- **Don't** use Forest Accept (`#1b5438`) for primary marketing CTAs or neutral decorative badges—it certifies deterministic acceptance and valid corrections only.
- **Don't** expose internal package names, API keys, database engines, cloud/AI providers, fallback codes, subphase numbers, university/course labels, or fabricated testimonials/metrics anywhere in the UI.
