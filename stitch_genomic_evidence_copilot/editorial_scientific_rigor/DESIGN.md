---
name: Editorial Scientific Rigor
colors:
  surface: '#f1fcf7'
  surface-dim: '#d1ddd8'
  surface-bright: '#f1fcf7'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#ebf6f1'
  surface-container: '#e5f0eb'
  surface-container-high: '#dfebe6'
  surface-container-highest: '#dae5e0'
  on-surface: '#141e1b'
  on-surface-variant: '#3f4945'
  inverse-surface: '#28332f'
  inverse-on-surface: '#e8f3ee'
  outline: '#6f7975'
  outline-variant: '#bec9c4'
  surface-tint: '#186a57'
  primary: '#005645'
  on-primary: '#ffffff'
  primary-container: '#1f6f5c'
  on-primary-container: '#a3efd7'
  inverse-primary: '#8ad5be'
  secondary: '#805600'
  on-secondary: '#ffffff'
  secondary-container: '#ffc160'
  on-secondary-container: '#754e00'
  tertiary: '#882b1b'
  on-tertiary: '#ffffff'
  tertiary-container: '#a84230'
  on-tertiary-container: '#ffd7cf'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#a5f2d9'
  primary-fixed-dim: '#8ad5be'
  on-primary-fixed: '#002019'
  on-primary-fixed-variant: '#005141'
  secondary-fixed: '#ffddb0'
  secondary-fixed-dim: '#f9bc5b'
  on-secondary-fixed: '#281800'
  on-secondary-fixed-variant: '#614000'
  tertiary-fixed: '#ffdad3'
  tertiary-fixed-dim: '#ffb4a6'
  on-tertiary-fixed: '#3f0300'
  on-tertiary-fixed-variant: '#822617'
  background: '#f1fcf7'
  on-background: '#141e1b'
  surface-variant: '#dae5e0'
typography:
  headline-xl:
    fontFamily: Source Serif 4
    fontSize: 36px
    fontWeight: '600'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Source Serif 4
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Source Serif 4
    fontSize: 26px
    fontWeight: '600'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Source Serif 4
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Source Serif 4
    fontSize: 17px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Source Serif 4
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Source Serif 4
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
  label-lg:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: IBM Plex Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.05em
  code-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  code-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 16px
spacing:
  gutter: 1.5rem
  gutter-desktop: 2.5rem
  margin: 1rem
  margin-tablet: 2rem
  margin-desktop: 3rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system serves clinical geneticists, molecular bioinformaticians, and medical researchers interrogating complex variant literature and multi-omic data. The aesthetic abandons superficial SaaS trends—eliminating floating conversational bubbles, playful rounded corners, and decorative gradients—in favor of authoritative scientific publishing and critical typographic discipline. 

The emotional tone is objective, forensic, quiet, and profoundly trustworthy. Operating within this interface should feel akin to reading a living Nature or NEJM manuscript augmented by real-time computational synthesis. Precision takes precedence over decorative delight; dense, structured annotations and lateral margins replace ephemeral chat patterns. The style merges classic typographic hierarchy with utilitarian laboratory metadata display.

## Colors

The palette is rooted in physical paper and archival printing inks, paired with distinct diagnostic functional accents.

- **Canvas Base & Surfaces:** The primary canvas uses `#F6F7F5` (Paper Base), establishing a subdued, anti-glare reading environment. Raised editorial panels and elevated data planes use pristine `#FFFFFF` (Surface Paper) to mimic physical scientific inserts and analytical figures.
- **Inks & Text:** All primary editorial prose, headlines, and critical readouts are set in `#1A2421` (Primary Ink), a high-density forest near-black. Secondary metadata, timestamps, author rosters, and tabular captions utilize `#4A5853` (Secondary Ink / Muted).
- **Structural Lines:** Structural division relies entirely on `#DCE1DC` (Hairline Rule), defining strict Cartesian boundaries and separating margin notes from the main narrative measure.
- **Evidence & Diagnostic Accents:**
  - `#1F6F5C` (Verified Evidence Green): Applied exclusively to verified assertions, peer-reviewed citations, consensus ACMG classifications, and confirmed variant pathogenicity flags.
  - `#C08A2E` (Attention Ochre): Denotes ambiguous literature, conflicting ACMG interpretations (VUS), pending assay validations, or variable penetrance alerts.
  - `#A6402E` (Alert Brick): Reserved for safety guardrails, variant annotation contradictions, audit failures, and pipeline quality control flags.

## Typography

Typography establishes the operational credibility of this interface. A tri-font hierarchy is strictly maintained:

1. **Source Serif 4** governs narrative synthesis, scientific hypotheses, generated clinical assessments, and executive summaries. Its optical sizing and proportional numerals mirror physical biomedical journals, optimizing continuous legibility over sustained review sessions.
2. **IBM Plex Sans** structures the analytical envelope—table headers, sidebar filters, system prompts, navigation triggers, and metadata descriptors. It acts as an objective, neutral instrument counterbalancing the literary serif.
3. **JetBrains Mono / IBM Plex Mono** handles genomic locus notations, protein sequences, rsIDs, HGVS cDNA alterations, ClinVar accession keys, and algorithmic confidence metrics. It is rendered with distinct letter spacing to avoid misinterpreting ambiguous base-pairs or codons.

## Layout & Spacing

The layout model simulates an academic journal format paired with a scholarly critical apparatus:

- **Primary Narrative Measure:** The central editorial column conforms to an unyielding optimal reading measure (`max-w-3xl`, approximately 65–75 characters per line). Synthetic outputs, variant analyses, and evidence texts are contained strictly within this column to maximize reading speed and comprehension.
- **Marginalia & Sidebars:** Rather than inline interruptions or transient popovers, annotations, primary citations (PMIDs), DOI links, and conflicting assay evidence live in an asynchronous right-hand margin track (`w-72` to `w-80` on viewports ≥ 1280px). Margin notes align vertically with the exact paragraph or variant token they corroborate.
- **Grid Architecture:** 
  - **Desktop (≥1280px):** Three-tier layout comprising a compact collapsible navigation/cohort rail (240px), the editorial central column (`max-w-3xl`), and the margin evidence stream (`w-80`).
  - **Tablet (768px - 1279px):** Two-tier layout where marginalia folds into high-density collapsible side-drawers or immediate sub-paragraph inserts bracketed by hairline borders.
  - **Mobile (<768px):** Linear single-column flow with margin citations collapsed into concise bottom-anchored accordions.
- **Rhythm:** Spacing follows precise increments of 4px. Structural white space serves as the primary visual divider, supplemented by 1px rules rather than tonal card gaps.

## Elevation & Depth

This system intentionally eliminates all drop shadows, ambient blurs, and glassmorphism. Elevation is zero-depth, communicating focus through Cartesian geometry and tonal flat surfaces:

- **Level 0 (Canvas Base):** Uniform `#F6F7F5`. Represents the ambient workspace.
- **Level 1 (Editorial Plinth):** Solid `#FFFFFF` flat paper panel. Anchors the primary reading document, data grids, and variant tables. Separation is accomplished purely via 1px `#DCE1DC` hairline borders.
- **Level 2 (Active Inspection & Overlays):** Modals, cohort selector dropdowns, and deep-dive variant flyouts use `#FFFFFF` bounded by a 1px `#1A2421` hairline rule or a 1px `#DCE1DC` border paired with an opaque 40% `#1A2421` dimming veil over the canvas.
- **Hierarchy via Rules:** Visual nesting is achieved through line weight and opacity: vertical and horizontal 1px hairline rules (`#DCE1DC`) organize high-density data without adding spatial clutter.

## Shapes

The design language mandates absolute geometric precision (`roundedness: 0`). 

- **Sharp Corners (0px):** All bounding boxes, input fields, badges, data cells, buttons, and popover panels are strictly rectilinear. Curved corners are viewed as casual and decorative; razor-sharp corners evoke microscope reticles, clinical diagnostic slips, and archival paper prints.
- **Hairlines:** Dividing borders are consistently 1px wide (`border-[#DCE1DC]`). Interactive focus rings use a sharp, offset 1px or 2px outline in `#1F6F5C` with no blur.

## Components

### Buttons & Action Triggers
- **Primary Action:** Sharp `#1F6F5C` background, `#FFFFFF` text, `font-mono` or `font-sans` bold (12px, uppercase tracking), 0px radius, 8px 16px padding. No shadow. Hover: `#165446`.
- **Secondary / Ghost:** Transparent background, 1px `#DCE1DC` border, `#1A2421` text. Hover: `#F6F7F5` with a `#1A2421` border.
- **Danger / Flag Action:** Sharp `#A6402E` border and text, transparent background. Hover: `#A6402E` text on `#A6402E` 10% tint background.

### Margin Citations & Evidence Annotations (Marginalia)
- Placed in the dedicated marginal track. Structured with a top hairline rule (`#DCE1DC`), an uppercase mono tag (e.g., `PMID:34210982 | ACMG:PS3`), a brief 13px Source Serif summary, and confidence score pill. 
- Interactive anchor numbers in the editorial text (e.g., `[1]`, `[PVS1]`) highlight both the text fragment and corresponding margin card in `#1F6F5C` on hover.

### Variant & Locus Chips
- Displayed in `JetBrains Mono` 11px. Rectangular 0px border.
- **Confirmed Pathogenic:** `#FFFFFF` background, 1px `#1F6F5C` border, `#1F6F5C` text, paired with a leading filled 4px square indicator.
- **Uncertain Significance (VUS):** `#FFFFFF` background, 1px `#C08A2E` border, `#C08A2E` text, accompanied by an open square glyph.
- **Quality Alert:** `#FFFFFF` background, 1px `#A6402E` border, `#A6402E` text.

### Input Fields & Query Consoles
- Flat `#FFFFFF` panels framed by 1px `#DCE1DC`. Focus state shifts border directly to `#1A2421` or `#1F6F5C` without glowing halos.
- Multi-line scientific prompts feature an integrated top status bar denoting genome assembly build (`GRCh38.p14`) and active filtering ontologies.

### Data Tables & Variant Matrices
- Ultra-dense tabular typography. Headers set in `IBM Plex Sans` 11px uppercase, tracking-wider, with a 1px `#1A2421` bottom border.
- Table body cells set in `JetBrains Mono` 12px with a 1px `#DCE1DC` horizontal divider. Alternating rows remain white; row selection introduces an immediate `#F6F7F5` background with a left 3px `#1F6F5C` edge marker.

### Checkboxes & Radios
- Sharp 14x14px square boxes. Checked state displays a solid `#1F6F5C` square fill or an inner nested square indicator (no rounded dots or checkmark curves).