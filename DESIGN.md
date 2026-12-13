---
name: Artifact Server (fork)
description: A content-first reader, where the artifact lies as a paper sheet on a quiet whiteboard and the interface is ink, paper and one blue.
colors:
  paper: "#F1F6F9"
  surface: "#F8FBFD"
  topbar: "#EDF3F7"
  hover: "#E5EEF3"
  stage: "#E1E9EF"
  sheet: "#FFFFFF"
  ink: "#0A2239"
  ink-soft: "#2F4458"
  muted: "#546676"
  rule: "#D5DDE2"
  rule-strong: "#C3CCD3"
  rule-subtle: "#E0E6EB"
  track: "#DCE5EB"
  baltic: "#176087"
  baltic-hover: "#124E6E"
  baltic-ink: "#FFFFFF"
  baltic-wash: "#DCEBF2"
  ocean: "#1D84B5"
  warn: "#8A5300"
  ok: "#2D6A4F"
  ok-wash: "#E6F1EC"
  danger: "#9E2A2B"
  danger-wash: "#EAE6E9"
  ink-wash: "rgb(10 34 57 / 0.032)"
  row-hover-wash: "rgb(23 96 135 / 0.055)"
  selection-wash: "rgb(29 132 181 / 0.22)"
  scrim: "rgb(10 34 57 / 0.32)"
  board-dot: "rgb(140 152 166 / 0.22)"
  board-line: "rgb(140 152 166 / 0.07)"
  night-paper: "#0D1923"
  night-surface: "#12202B"
  night-topbar: "#0A141D"
  night-hover: "#182A38"
  night-stage: "#050B11"
  night-ink: "#DFE8EF"
  night-ink-soft: "#BCCAD6"
  night-muted: "#93A6B6"
  night-rule: "#223340"
  night-rule-strong: "#2F4454"
  night-rule-subtle: "#1A2A36"
  night-track: "#1B2C3A"
  night-baltic: "#5DAAD4"
  night-baltic-hover: "#7BBCE0"
  night-baltic-ink: "#061420"
  night-baltic-wash: "#15303F"
  night-cool: "#7FBFE0"
  night-cool-wash: "#132C3B"
  night-rail: "#53A2BE"
  night-warn: "#E2B15C"
  night-ok: "#7CC9A0"
  night-ok-wash: "#12291F"
  night-danger: "#EF8B82"
  night-danger-wash: "#2E1716"
  night-scrim: "rgb(2 6 10 / 0.6)"
typography:
  page-title:
    fontFamily: "Noticia Text, Noto Serif TC Variable, Songti TC, serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  reading-figure:
    fontFamily: "Noticia Text, Noto Serif TC Variable, Songti TC, serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.15
    fontFeature: "\"tnum\""
  storage-figure:
    fontFamily: "Noticia Text, Noto Serif TC Variable, Songti TC, serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.2
    fontFeature: "\"tnum\""
  section-title:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "15.5px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  card-title:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "14.5px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\""
  nav:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "13.5px"
    fontWeight: 500
    lineHeight: 1.2
  label:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.2
  table-head:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.2
  chip:
    fontFamily: "Source Sans 3 Variable, Noto Sans TC Variable, PingFang TC, Microsoft JhengHei, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1
  code:
    fontFamily: "ui-monospace, SF Mono, Geist Mono Variable, Menlo, Consolas, Noto Sans TC Variable, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  rail: "1px"
  chip: "4px"
  control: "6px"
  card: "6px"
spacing:
  3xs: "2px"
  2xs: "4px"
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  3xl: "48px"
components:
  topbar:
    backgroundColor: "{colors.topbar}"
    textColor: "{colors.muted}"
    typography: "{typography.nav}"
    padding: "0 20px"
    height: "44px"
  topbar-area-current:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.nav}"
  page-head:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.page-title}"
    padding: "0 24px"
    height: "57px"
  button-primary:
    backgroundColor: "{colors.baltic}"
    textColor: "{colors.baltic-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.baltic-hover}"
    textColor: "{colors.baltic-ink}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-ghost-hover:
    backgroundColor: "{colors.hover}"
    textColor: "{colors.ink}"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-dense:
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "28px"
  button-danger:
    backgroundColor: "{colors.danger-wash}"
    textColor: "{colors.danger}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  input:
    backgroundColor: "{colors.topbar}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "4px 12px"
    height: "32px"
  segmented:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "2px"
    height: "32px"
  segment-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.chip}"
    padding: "0 11px"
    height: "26px"
  view-tab:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    typography: "{typography.nav}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "36px"
  view-tab-current:
    backgroundColor: "{colors.baltic-wash}"
    textColor: "{colors.ink}"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink-soft}"
    typography: "{typography.chip}"
    rounded: "{rounded.chip}"
    padding: "0 6px"
    height: "20px"
  table-header:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    typography: "{typography.table-head}"
    height: "36px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  board:
    backgroundColor: "{colors.stage}"
    padding: "24px"
  board-sheet:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.card}"
    width: "1280px"
  outline-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "10px"
  version-rail:
    backgroundColor: "{colors.ocean}"
    rounded: "{rounded.rail}"
    width: "2.5px"
    height: "13px"
  bottom-bar:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    height: "36px"
---

# Design System: Artifact Server (fork)

## Overview

**Creative North Star: "The Content-First Reader"**

Reader is the palette the owner uses every day, and it is this system's primary world. It reproduces the reader direction's dashboard comp (方向一：內容先行閱讀器, November 25, 2026): ink `#0A2239` on a cool paper, hairline rules, one Baltic blue for links and the one primary action, an Ocean blue for focus and "you are here", and a serif page title over a quiet humanist sans. The artifact is the content; the interface is paper and ink around it and never competes with it.

The source of truth is code and spec, in this order: `apps/web/src/themes/reader.css` (palette: colours and faces), `apps/web/src/review/styles/component-standard.css` (the component standard, in every palette), `apps/web/src/theme-tokens.css` (the role tokens every palette fills in), and `project/spec/review-refinements-spec.md` sections 11 to 15 and 20 (UXR-027 palette, UXR-028 page head, UXR-029 component standard, UXR-030 reading board, UXR-035 standard in every palette). When this file and those disagree, the code and spec win and this file is stale.

Every page shares one top bar, one page head, one component standard and, in Review, one whiteboard on which the artifact lies as a paper sheet. Reading and Annotate are the same board; Annotate only adds the review layer. Density is a desk tool's: long sessions on a large display, in light and dark.

**Key Characteristics:**
- Paper, surface and top-bar steps of one cool blue-grey, separated by hairlines at 12% and 7.5% ink, never by shadows on resting panes.
- Two blues with fixed jobs: Baltic is the action and the link, Ocean is focus, the current place and the version rail.
- Source Sans 3 for words and measured facts (tabular figures), Noticia Text only for the page title and readings, monospace only for code and keys.
- One measured component standard: 32px controls (28px dense), 6px corners, 20px chips with 4px corners, 36px table headers.
- Review is a whiteboard: a faint grid, a centred paper sheet with a per-mode display cap, at least 24px of board above it.
- Light and dark are both required; the artifact itself is never recoloured.

## Colors

Ink on a cool paper with two blues: Baltic for what you act on, Ocean for where you are. Every token has a day value (`:root.theme-reader`) and a night value (`:root.theme-reader.dark`); keys prefixed `night-` are the night values.

### Primary
- **Baltic** (`baltic`, night `night-baltic`): links, the one primary action per screen (filled button), the checkbox accent, the tinted wash under a current view tab (`baltic-wash`). Hover darkens to `baltic-hover` by day and lightens by night. Role token: `--color-accent`. It doubles as the instrument colour by day (`--color-cool`); by night the instrument lifts to `night-cool`.

### Secondary
- **Ocean** (`ocean`, night `night-rail`): the focus ring (`--color-focus`), the 2px underline under the current top-bar area and view tab, the 2.5 by 13px rail beside every version number, the text caret, the text-selection wash (`selection-wash`), and the 2px underline under the board's current place, the current outline section and the current board-menu choice (UXR-048). It marks position, never an action.

### Tertiary
- **Ok, Warn and Danger** (`ok`, `warn`, `danger` with their washes): success, caution and destructive or failed states, the failed tile on Home's review progress. Never decorative.

### Neutral
- **Paper** (`paper`): the page ground and the page head.
- **Surface** (`surface`): cards, panels, popovers, segmented tracks, secondary buttons.
- **Top bar** (`topbar`): the band at the top of every page, one step off the paper, and the sunk fill of fields.
- **Hover** (`hover`): hover fill on ghost buttons and rows; `ink-wash` is the fainter hover in the top bar and on view tabs; `row-hover-wash` is the faint blue on table rows.
- **Stage** (`stage`, night `night-stage`): the ground under the artifact in Review. By day a sunk paper one step below the bar, so the white sheet reads as lit; by night the darkest ground (ARTSV-29).
- **Sheet** (`sheet`): the artifact's own white page, white in both themes, because the artifact is third-party content.
- **Ink, Ink Soft, Muted**: primary text; secondary text and ghost-button labels; metadata, table headers and inactive tabs. Muted is the comp's 68% ink made solid (5.6:1 on paper).
- **Rule, Rule Strong, Rule Subtle, Track**: hairlines between panes and around cards; the line-button and segmented-track outline; the 7.5% hairline between table rows; progress tracks.
- **Board Dot and Board Line** (`board-dot`, `board-line`): the whiteboard grid, the same translucent grey in every palette and both themes.
- **Scrim** (`scrim`): behind drawers that overlay the preview on narrow screens and behind dialogs.

### Other palettes
One other palette fills the same role tokens; layout, type sizes and the component standard do not change with it. Borderloop, the indigo palette that was once a second choice, has been removed with its menu: there is one palette, Reader, and a stored name for any other falls back to it.
- **Plannotator base** (`apps/web/src/themes/plannotator.css`): the token layer on plain `:root`, cool blue-grey on hue 260 with a violet primary and a teal instrument. It is the fallback every palette overrides, not a choice in the menu. The earlier "workbench under one lamp" world (violet for people, teal for machines, Geist and Geist Mono, a lamp gradient on a dark stage) described this layer; it no longer governs new work.

### Named Rules
**The Two Blues Rule.** Baltic is something you act on; Ocean is where you are. A link, a primary button or a checked box is Baltic; a focus ring, a current-place underline (the top bar, a view tab, the board's current section or menu choice) or a version rail is Ocean. Never swap them and never add a third accent hue.

**The One Fill Rule.** One filled Baltic button per screen. Every other control is ghost, line, danger or text. Review is quieter still (UXR-050): it has no filled button, and its primary action, 交給 Agent (or 連接 Agent in its place), is a line in Baltic, its hairline and words in Baltic at the standard 13px/500, the one accent in the title bar; elsewhere on Review the accent marks only what is chosen.

**The Solid Values Rule.** The comp's translucent colours are resolved to solid colours over the paper so contrast holds on every surface. The only translucent tokens are the washes listed above (hover, selection, scrim, board grid).

## Typography

**Display Font:** Noticia Text (Han falls to Noto Serif TC, Songti TC)
**Body Font:** Source Sans 3 Variable (Han falls to Noto Sans TC, PingFang TC, Microsoft JhengHei)
**Label/Mono Font:** the body face with tabular figures for measured facts; a system monospace (`ui-monospace`, SF Mono, Geist Mono) for code, keys and shortcuts only.

**Character:** A calm humanist sans for everything you read and operate, with one serif voice reserved for the page's name and its headline figures, so a page reads like a well-set report rather than a console. Every face is self-hosted through Fontsource and the Han faces load one unicode-range slice at a time (CSP `font-src 'self'`).

### Hierarchy
- **Page title** (Noticia 700, 22px, -0.01em): the page head's one h1 on every page.
- **Readings** (Noticia 700, 20px on the activity rail, 24px on the storage strip, tabular): the headline figures on Home.
- **Section title** (Source Sans 600, 15.5px, -0.01em): every section heading under the page head.
- **Card title** (Source Sans 600, 14.5px, -0.01em): card, panel, settings-section and empty-state headings.
- **Body** (Source Sans 400, 14px, 1.45, tabular figures): running text, comments, table cells, descriptions.
- **Navigation** (Source Sans 500, 13.5px; 600 when current): top-bar areas and view tabs.
- **Label** (Source Sans 500, 13px): buttons, fields, segmented controls, version numbers (600). Table headers are 13px at 400 in muted ink.
- **Chip and meta** (Source Sans 500, 12px): chips, tags, small metadata. Code and keys use the monospace at 12px.

### Type scale
The only sizes are **12, 13, 13.5, 14, 14.5, 15.5, 20, 22 and 24px**. The Reader steps 13.5, 14.5, 15.5 and 22 are the primary ladder (navigation, card title, section title, page title); 12, 13 and 14 carry chips, controls and body; 20 and 24 are figures only.

**The Retired Sizes Rule.** 11, 11.5 and 12.5px are retired. Any size off the scale moves to the nearest step: 11 and 11.5 become 12, 12.5 becomes 13 (table figures and activity times read with the 13px table text), and other strays (15, 16, 18px) move to 15.5 or 14.5 by role. Content rendered inside the artifact sheet keeps its own sizes; this scale is the interface's.

### Named Rules
**The Text-Face Facts Rule.** Times, counts, sizes and versions are set in the text face with tabular figures, never in a monospace. Monospace means code, keys or shortcuts.

**The One Serif Rule.** Only the page title and the readings use Noticia Text. Every h2 to h4 is the text face at 600.

**The Absolute Time Rule.** A time in a table or list is absolute (date and time, in the interface's language), and hovering it shows the full timestamp. Relative time ("3 分鐘前") appears only in the 最近活動 (recent activity) summary.

## Layout

**Shell.** Every page has the same top bar (`--as-bar-height`, 44px): the Artifact Server mark, a divider, the project selector, the areas 首頁, 檔案, 審閱, 專案, and on the right language, theme, 設定, 登出, identical on every page. Under it is one page head (57px, 24px gutter, 12px below 760px, a rule inset to the gutter) that holds the page's only h1, its navigation and its controls. Home, Files and settings share one frame: a 1440px maximum on the same 24px gutter.

**Project selector.** The top bar shows the project selector on Review, Home, Files, Trash and Linked folders, and in settings only on tabs whose content belongs to a project. Settings tabs that are installation-wide hide it rather than show 所有專案.

**Review.** The preview fills the window; the catalog (left) and the comments and version information (right, sharing one side) are drawers that start closed. The document card does not move when a drawer opens or closes or the mode changes (round 3, R4 to R6, Q29): from 1400px the board keeps the comments drawer's width free on its right whether the drawer is open or closed, so the sheet sits where it sits beside the open drawer; from 761px the catalog opens over the board, its own overlay shadow on the board's edge, instead of pushing it; at 760px and below both drawers overlay the preview over the scrim and leave at least 56px of it visible. Between 761px and 1399px an open comments drawer still narrows the board. Each of these changes moves the card by a layout shift of at most 0.02. In Reading a 36px bottom bar carries previous/next, the position, the path and file facts. Annotate has no bottom bar's controls (UXR-040) but keeps its 36px row, empty, so the sheet keeps its height between modes: previous/next and the position move into the title bar as a compact ‹ n/N › beside the catalog button (←/→ and K/J), and Reload moves into ⋯ (UXR-041).

**Quiet chrome (UXR-050).** Review's title bar and bottom bar print no shortcut hints: each control names its keys in its tooltip, 目錄（T 或 [）, 留言（C 或 ]）, 資訊（I）, the version's name with （V）, 上一個 Artifact（← 或 K）, and in aria-keyshortcuts, and ? lists them all. A count shows only above zero (目錄 2, 留言 1; never 目錄 0 or 留言 0). The title bar's line buttons have no hairline of their own, only the hover fill and the 2px focus ring; the catalog, its stepper, the name, the version and Info form the left group, the mode and the actions the right group, apart by the free space, with a wider step after the mode and before 交給 Agent. On a phone an icon-only title-bar button without a count is a 32px square like ⋯, and the 請在桌機標註 note is 12px on 16px lines and gives way: it takes the room the buttons leave and wraps to a second line inside their 32px, so the actions end at the right edge and the second row stays one row at 390px in every palette, whatever the platform's fonts measure.

**The reading board.** Reading and Annotate render the same whiteboard: the grid (a dot every 24px, a line every 120px, scrolling with the board), the artifact sheet centred on it, the board controls (Centered/Free view as one segmented control, the 文件寬度 menu, and one 縮放 menu holding −, the percentage, +, 符合寬度 and 重設位置), and the outline (文件大綱), a flat group of the left panel (UXR-050), that lists the artifact's headings and marks the current one. Annotate alone adds ▸ 脈絡 (the file, people and history, folded into the board controls), the comment status card, the comment cards beside the sheet and the lines to their anchors. Above 1100px the board controls are the first card of the left column, so on a wide screen only the title bar sits above the sheet and the sheet starts one row higher (UXR-042); at 1100px and below they are a wrapping row above the sheet again. The comment status card is the only place comment counts appear (each number 4px after its own label, never space-between, UXR-045), and its rows are the comments' filters: 全部 (All), then 未解決, 待你確認, 已派工 and 已解決, which partition the threads so each counts once and they add up to 全部; the Comments button shows the open count again only while that card is out of view (UXR-040, UXR-041, UXR-042, UXR-043). At 1100px and below there is no cards row: the outline and the status card fold into the end of the board controls row as two small triggers, the outline's ▾ n/N and the chosen status with its count (全部 4 ▾), so the sheet starts at most 214px down at 700×900 (UXR-046). Each drops its list below the row over the sheet, anchored to the row's end (the sheet does not move, nothing scrolls sideways): the outline lists every section and jumps to one, the status list holds the five filters; opening takes focus into the list, and Escape, a choice or a press outside closes it, Escape returning focus to the trigger without switching modes (UXR-045, UXR-046). An expanded ▸ 脈絡 drops over the sheet the same way, so expanding it never shrinks the document. Dropped lists take the surface, the border and --shadow-overlay. Full screen drops the board and gives the stage to the artifact.

| Width mode | Layout width | Zoom limit | Display cap |
|---|---|---|---|
| Narrow (窄) | 560px | 150% | 840px |
| Original (原始) | 780px | 133% | 1040px |
| Wide (寬) | 1280px | 100% | 1280px |
| Custom (自訂) | 480 to 1600px, in 20px steps | 100% | its own width |

Zoom stops at the cap, Fit width returns to 100%, and past the cap the sheet stays centred while only the board around it grows. On a window narrower than a mode's layout width the sheet lays out at the available width less 48px of board.

**Top spacing.** The top of the sheet always keeps at least 24px of visible board below whatever sits above it: the title bar on a wide screen, the board controls at 1100px and below, and ▸ 脈絡 when it is expanded; after Centered, Fit width, any zoom and any upward free-view move, at 390 to 2560px. The sheet is never flush with or clipped by the UI above it.

**Phones.** Annotate is not offered on phone widths: the Reading/Annotate toggle is hidden and the place where it was says 請在桌機標註 (annotate on a desktop). Reading, the comment list and replies stay. At 760px and below the board controls wrap onto a second row, every control in view, and the outline card sits above the sheet; the page itself never scrolls sideways at 390px.

**Rhythm and breakpoints.** Spacing steps are 2, 4, 6, 8, 12, 16, 20, 24 and 48px: 6px between a control's icon and text and between top-bar items, 8 to 12px inside rows, 16px card padding, 20px top-bar padding, 24px page gutters and board padding. Breakpoints in use: 760px (both drawers overlay, phone layouts, 12px gutter; from 761px only the catalog overlays), 1100px (the board folds its cards into the controls row, and Home's rail and storage panels stack under the main column; UXR-054), 1400px (the board keeps the comments drawer's width free while it is closed), 1440px (frame maximum).

### Named Rules
**The 24px Board Rule.** No zoom, pan, width or mode leaves the sheet's top edge closer than 24px to the UI above it (the title bar, the board controls on a narrow screen, or an expanded context).

**The Display Cap Rule.** Each width mode has a designed maximum display width (840, 1040 and 1280px, and a custom width's own width; UXR-051). Neither zoom nor Fit width may exceed it; a wider window grows the board, not the sheet.

## Elevation & Depth

Reader is flat and ruled. Depth comes from the paper, surface and top-bar steps and from hairlines. Cards carry only the comp's one-pixel lift by day and none by night; things that float over the page carry the overlay shadow; in the dark theme layers separate with a border, never a shadow.

### Shadow Vocabulary
- **Card lift** (`box-shadow: 0 1px 0 rgb(10 34 57 / 0.05)`, light only): cards, panels, the files tree.
- **Overlay** (`box-shadow: 0 1px 0 rgb(10 34 57 / 0.05), 0 8px 24px rgb(10 34 57 / 0.10)`; night `0 0 0 1px #2F4454`): popovers, menus, dialogs, drawers over the preview.
- **Sheet** (`box-shadow: 0 -1px 0 color-mix(in oklab, var(--color-ink) 4%, transparent), 0 18px 48px -18px var(--color-overlay-shadow)`): the artifact frame, and nothing else.
- **Board card glass** (surface at 72% with `backdrop-filter: blur(10px) saturate(1.2)`): the comment cards floating on the board, so the grid and sheet stay faintly visible behind them. The outline and status groups of the left panel are flat, with no fill, frame or blur (UXR-050).
- **Board paper** (UXR-050): the sheet on the board, in Reading and Annotate. A one-pixel `--sheet-edge` ring, three `--sheet-shadow` layers from near to far (`0 1px 2px`, `0 2px 6px -1px`, `0 4px 12px -4px`), a `--sheet-halo` layer (`0 0 12px 4px`) a step lighter than the board (paler than the board by day), and under them a layer in the board's own colour (`--color-surround`, `0 0 128px 64px`) that fades the grid toward the paper; corners `--sheet-radius`, 8px. **Gutter rule:** everything that lights or darkens the board ends inside the 24px Board Rule gutter (the halo and shadows are spent 16px from the paper), so when the paper sits 24px from the board's edge (1440 wide with the comments open) the board meets the left panel and the bottom with no step; only the board-coloured layer reaches farther, and it cannot leave a seam because it matches the board. Every length divides by the zoom (`--as-board-scale`), so the edge stays one screen pixel at every zoom. Each palette defines the four tokens for day and night from its own tokens; the document inside is never painted over.

### Named Rules
**The Hairline Not Shadow Rule.** Panes, rows and table lines are separated by hairlines. A resting element never gets more than the one-pixel card lift.

## Shapes

Four radii. 1px rounds the ends of the Ocean rails and underlines; 4px is for chips, tags, checkboxes and the segments inside a segmented track; 6px is for every button, field, view tab, segmented track, card, panel, board card and the sheet's corners. Nothing is a pill. Top-bar areas are square full-height links whose only mark is the underline. Borders are 1px; the only 2px lines are the Ocean underline, the focus ring and the inset underline of a current view tab.

The board is the one textured surface: a dot grid with a fainter 120px line grid in a translucent neutral grey, identical in light and dark and in every palette. The sheet on it is a plain rectangle with 6px corners; the artifact inside keeps its own light or dark rule (UXR-021).

## Components

### Buttons
Quiet controls with one Baltic exception.
- **Shape:** 6px corners, 32px tall (28px in a dense row: the bottom bar, the preview footer, a row action), 13px at 500, icon and text 6px apart; an icon button is square at the same height.
- **Primary:** Baltic fill with white ink; one per screen.
- **Hover / Focus:** primary darkens to Baltic hover; ghost takes the hover fill and full ink; line buttons keep their fill and tint their rule toward Baltic. Focus is a 2px Ocean outline at 1px offset, always visible from the keyboard.
- **Ghost:** transparent, ink-soft label, no border; the toolbar default.
- **Line:** transparent with the strong rule.
- **Danger:** danger ink on the danger wash.
- **Text button:** body-colour text, normal weight, underlined (Make current in the version list); disabled reads muted with a dotted underline.

### Segmented control
A 32px track on the surface with the strong rule and 2px padding; segments are 26px with 4px corners, muted 13px labels; the chosen segment is filled with ink and set in paper.

### Chips
20px tall, 4px corners, 12px at 500, a hairline; status chips, kind tags and the version tag. Never a pill, never a decorative dot.

### Cards / Containers
- **Corner Style:** 6px.
- **Background:** surface.
- **Shadow Strategy:** the card lift by day, none by night (see Elevation).
- **Border:** 1px rule; a danger card keeps its red rule.
- **Internal Padding:** 16px. Empty states are cards with a 14.5px card title.

### Inputs / Fields
- **Style:** 32px tall at every width, 6px corners, 13px text, a 1px muted-ink border on the sunk top-bar fill. A copy field is one 32px group with its button inside. Checkboxes are 16px in Baltic.
- **Focus:** the 2px Ocean ring, drawn inside the field.
- **Error / Disabled:** danger border and message under the field; disabled at reduced opacity.

### Navigation
- **Top bar:** a band in the top-bar colour; areas are full-height links at 13.5px/500, the current one 600 in full ink with a 2px Ocean underline on the bar's bottom rule and no fill. Top-bar buttons are muted 13px with 6px corners and the ink-wash hover.
- **View tabs** (Home, Files, settings): 36px, 6px corners, 13.5px/500; the current tab has the Baltic wash and an inset 2px Ocean underline.
- **Page head:** the 22px serif title, then the page's tabs, then its controls on the right.
- **Mobile:** at 390px the top bar stays one row, the project name giving way first, with all four areas in view in 繁體中文 (a longer language scrolls the row); drawers overlay the preview; the page never scrolls sideways. On a touch pointer controls are at least 44px tall (UXR-054).
- **Phone Files:** search, sort, 資料夾 and 篩選 stay in view; the other filters open under 篩選, which counts the active ones. A row carries its date and a 檔案詳情 disclosure instead of the hidden columns (UXR-054).
- **Selection bar:** floats at the window's foot, so choosing a row never moves the table (UXR-054).

### Tables
Every application table's header is 36px, 13px at 400 in muted ink, over a 1px ink rule. Rows are separated by subtle hairlines with 11px vertical padding and take the row-hover wash. Times in table cells follow the Absolute Time Rule.

### Version rail (signature)
Every version number (in Files, the version trigger, the version list) is 13px at 600 in ink with a 2.5 by 13px Ocean rail before it.

### Reading board (signature)
The whiteboard described in Layout. Board controls follow the button and field standard (32px, 6px, 13px/500); width and zoom open the same popover menu as More, never a native select, and the width menu is named 文件寬度 (Document width) with 窄版寬度 560px, 原始寬度 780px, 寬版寬度 1280px and 自訂寬度 (480 to 1600px), as `boardDocumentWidths` in review-board.tsx defines them (UXR-051; round 3, Q23). The outline (文件大綱, never 目錄, which names the catalog) is a flat group of the left panel, under a small 12px heading in ink-2, with no card fill, frame or blur (UXR-050); its entries are 32px rows, and the current section is the board's one current-place mark: a chosen row (the hover fill, its words at 600 so the row keeps the button standard) with the 2px Ocean underline under its words, the same on the wide card, in the narrow dropped list and for the width menu's current choice; the status rows are filters, not places, and keep their own chosen look (UXR-048). At 1100px and below the outline's leading title entry steps aside and the outline scrolls itself to the current section, so its one row never repeats the title bar (UXR-044). A card's close is a borderless 24px icon. The status card's rows are buttons, 全部 first and chosen when the board opens: pressing one filters the comments panel to it (aria-pressed), pressing the chosen one again returns to 全部, and a chosen status is drawn as the palette's chosen segment (ink set in paper in the reader palette), never marked by a side stripe; 全部 at rest is quiet, a hairline with no fill, so it never outshines the title bar's dispatch. Every row reads label then count at every width and has a title saying what it holds (UXR-044). The panel has no filter row of its own in Annotate; whenever a row other than 全部 is chosen the panel's top names it, 篩選：已派工, with 清除 (UXR-043). The catalog button carries no count while ‹ n/N › stands beside it. At 1100px and below the title bar's version chip, 比較 and 資訊 move into ⋯ (UXR-042). In Annotate the comment cards stack beside the sheet and connect to their anchors with thin ink lines. The board's one accent control is the title bar's dispatch, a line in Baltic and never a fill (UXR-050): 交給 Agent when an agent is connected and something can be sent, 連接 Agent (to the MCP settings) when none is connected, and after a send, with nothing left to send while an agent holds threads, a secondary status control that shows the Dispatched comments and opens the panel, never a disabled send; it carries no count (the status card holds that) and names how far the dispatch has got, 排隊中，等待 Agent ▸ while every held dispatch is queued and 處理中 ▸ once one is claimed or delivered, and it stays while the agent is offline, its title and description then asking to connect one (UXR-045), reading 排隊中，Agent 離線 ▸ in the warning ink (--color-warn) while no agent is connected and nothing is claimed; the 已派工 view it opens then starts with one line and 連接 Agent, the title bar's link (UXR-046), the actions a row of their own under the sentence (UXR-048) (a disabled send remains only when there is nothing to send and nothing held, with its reason as title and accessible description) (UXR-044); the comments panel footer states which of the three cases holds (nothing to send, ready to send, ready but no agent) in words on the left that may wrap, with 全部標為已解決 on the right on one line, the same with or without an agent; with nothing to resolve the row drops to one column, the sentence taking the whole width and the disabled button under it, so the sentence is never squeezed into a narrow column and takes at most two lines in a 360px rail (UXR-049); and the panel's agent row never repeats 連接 Agent (UXR-043). A comment card ends at its actions row: 回覆 (Reply) is a quiet button there (no underline, the hover wash) that opens the reply field, dispatched cards included, which is not rendered until then, and the card's own send appears on hover, focus or selection without holding space before it (UXR-043). The mode toggle holds only 閱讀 and 標註; 比較 sits beside the version chip and is absent when there is one version. 全部標為已解決 resolves only the 未解決 row, shows that count (全部標為已解決（2）, an action count, the one number outside the status card) and is disabled at zero with its reason (沒有未解決的留言，已派工的留言等 Agent 處理。) as its title and accessible description, printed in the footer's words only in the held case described below (UXR-045, UXR-048); it offers 復原 for 8 seconds and reports how many failed (UXR-041, UXR-044). The reader's own comments are signed 你, never 本機, and the agent row reads 1 個 Agent 已連線. A card an agent dispatch holds offers 取消派工 while the dispatch can be called back, in every status view, 全部 included, and no 標為已解決 of its own, matching 全部標為已解決 (UXR-045). Canceling calls back the whole dispatch, so a card carried with others reads 取消派工（N 則）; a queued dispatch cancels at once and its notice (a status region) offers 復原, while a claimed dispatch asks first with the confirmation dialog (Agent 可能已開始處理), whose choices are 保留派工 and 撤回 N 則留言 (撤回留言 for one), and its notice says it was canceled and offers 重新派工, saying it queues the comments anew (UXR-046, UXR-047). The dispatch notice stops its clock while the pointer or focus is in it and while its own request runs, and after a cancel focus never falls on the page body (UXR-047): a keyboard cancel keeps it on the card while the card is listed, and a pointer cancel puts it on the comment list, so no card shows its focus-only send (UXR-048). While the rail is shown the notice is a row of it, rendered in its flow right after the comment list and before the footer, so it comes next in Tab order, covers no card and is never positioned by measurement; it falls back to the window's bottom while the rail is closed (UXR-049). N goes to it (to its action), and is listed in the keyboard shortcuts as 跳到派工通知. It closes with its 關閉通知 button or Escape inside it, and Escape elsewhere in the comments panel closes a shown notice first, leaving focus where it was; fields, menus and dialogs keep their own Escape (UXR-048, UXR-049). A second send or cancel to the same agent merges into a notice whose action still stands instead of replacing it (UXR-048); a notice that cannot merge waits its turn and the shown one reads +N, a quiet 20px chip that shows the next one, and the pointer or focus resting on the notice holds it at most 15 seconds while another waits, then it steps to the back of the queue, its action kept (UXR-049). A send's 復原 that can call back only part of the send says both counts, 已取消交給 <Agent> 的部分派工：N 則留言回到未解決，M 則已送達、無法撤回。, and offers 重新派工 for the part that came back; the queued 復原 notice names the agent, 已取消交給 <Agent> 的派工，N 則留言回到未解決。 (UXR-049). After a pointer cancel no card shows its hover-only send until the pointer moves (UXR-049). A canceled dispatch says nothing on the board's card: the card shows the comment's own state (未解決), never a red 已取消, and its meta line notes 已取消派工 in the muted ink. Queued and working dispatch chips on the board read apart, 排隊中 a dashed hairline in muted ink and 處理中 the neutral fill with a rule-step hairline, only its words in full ink (UXR-048), neither in Baltic; claimed with no agent connected the chip reads 處理中，離線 in the warning ink, as the title bar does. Claimed and then offline, the waiting control reads 處理中，Agent 離線 in the warning ink, and the 已派工 view's offline line says the agent claimed and went offline, with 連接 Agent first (never broken across lines, filled unless the title bar's own position is 連接 Agent) and 取消派工 second; when every listed card belongs to that one dispatch, 取消派工 appears there once and not on the cards (UXR-048). The agent row with none connected reads 1 個 Agent 離線. At 1100px and below the four board menus (width, zoom, sections, statuses) end in one chevron, the project's Hugeicons arrow; the sections trigger names the current section before n/N (背景 1/3), cut with an ellipsis rather than widening the row, and its dropped list marks the current section with the board's one current-place mark (UXR-047, UXR-048). A width wider than the narrow board says 大於視窗，以 Npx 顯示 under its name and in the trigger's title (UXR-048). On the board's cards a claimed or delivered dispatch reads 處理中, the title bar's word, never 已領取 or 已送達. While threads are held with nothing to send or resolve the footer has one sentence, the reason 全部標為已解決 is empty (UXR-046); otherwise, with nothing to resolve, it prints only its send sentence and the reason stays the button's title and description (UXR-048). The no-agent sentence, 未解決的留言等 Agent 連線, fits one line in a 360px rail. Each status row's explanation is its accessible description as well as its title, so keyboard focus reaches it.

### Dialogs and confirmation
**The Undo-Over-Confirm Rule.** An action that cannot be undone (delete for good, revoke an API key) asks in a centred confirmation dialog over the scrim, with the destructive choice as a danger button. An action that can be undone (archive, move to trash) runs at once without asking and shows a notice with 復原 (Undo). No inline confirmation cards next to the trigger. Canceling a dispatch follows the rule by state (UXR-047): a queued dispatch nothing has picked up yet cancels at once with 復原, because no agent has seen it and sending the same comments to the same agent with the same note leaves the reviewer where they were (it is a new dispatch, queued behind any sent in between); a dispatch an agent has claimed asks first, because the agent may already be working and nothing can put that back, and its notice offers 重新派工 (Send again), never 復原, saying the comments are queued anew. The dialog's buttons name what each keeps, 保留派工 and 撤回 N 則留言, never two kinds of 取消. The send notice's 復原 follows the same rule by the dispatch's current state: it reads where each dispatch has got first, cancels a send that is still queued at once, and asks with the same dialog (one shared component) once the agent has claimed it, offering 重新派工 after (UXR-048).

### Loading
**The One Mark Rule.** Every loading and full-page gate state uses the top bar's Artifact Server mark (the same `ArtifactMark` as in the top bar), never a lettered "A" box or a separate logo. Loading copy names what is loading without assuming which page is open.

### Round 4 critique decisions (UXR-061 to UXR-063)
- **Catalog over the board (T1/T2).** From 761px the catalog opens as an overlay, so neither the board nor the document card moves. It covers the board controls and about 55px of the card's left edge. While it is open the covered controls are `inert` and `aria-hidden` at 40% opacity, so Tab and screen readers never reach a control nobody can see; closing it restores them. The 55px is an accepted trade: clearing it would move the card whenever the catalog opens, against the rule that the card's box holds still when a drawer opens or closes.
- **Annotate has no bottom strip (S3).** The board runs to the window's bottom in Annotate and keeps the bottom bar's height as padding, so the card's place and height match Reading; the catalog and comment counts show in both modes.
- **Off-centre rest state (S15, T8).** On a wide screen the board keeps the comments drawer's width free on its right whether the drawer is open or not, so the card rests left of centre and the dot grid ends where that reserve starts. This is deliberate: opening comments never moves the card.
- **Review frame (S1, S2, S4, S6, S13, S5).** A saved comment's card is scrolled into view, outlined in Iris for 1.6s (no fade under reduced motion) and announced. The composer keeps clear of the selected line and one line above and below: below first, then above, then against the page edge. One line's markers sit side by side 4px apart; a marker's label is level with its top, never over the line above. The comment wash is capped at the light theme's Ocean lightness (oklch L ≤ 0.46), so both themes read the same on white paper. The phone's marker margin is paper white in both themes.
- **Pages (S7 to S17, T3 to T7).** A thread that needs work is 未解決 (Open threads); 需要你處理 names only the total of open threads, unread versions and failed dispatches. A zero that cannot be clicked reads as a muted dash; one that can is kept. The top bar keeps the project slot's room when there is no selector, so the areas hold one x position on every page; the single project settings page shows no selector. Every copy button in the Share dialog is one style (32px outlined, 44px on touch). Inline links get 3px padding with -3px margin to reach a 24px target without moving text; touch controls in the project menu, the new-folder dialog and settings are 44px.

## Do's and Don'ts

### Do:
- **Do** take every colour from the role tokens (`--color-accent`, `--color-focus`, `--color-rail`, `--color-paper-*`) and define the day and night value of any new token in every palette file.
- **Do** keep Baltic for links and the one primary action and Ocean for focus, the current place and the version rail.
- **Do** use only the type scale 12, 13, 13.5, 14, 14.5, 15.5, 20, 22, 24px, and move 11, 11.5 and 12.5 to the nearest step.
- **Do** draw every control in the component standard: 32px (28px dense), 6px corners, 13px/500; 20px chips; 36px table headers; 6px ruled cards.
- **Do** show absolute times in tables with the full timestamp on hover; keep relative time for the 最近活動 summary.
- **Do** confirm irreversible actions in a centred dialog and give reversible ones an Undo notice instead of a confirmation.
- **Do** keep at least 24px of board above the artifact sheet and respect each width mode's display cap.
- **Do** self-host every font and set styles through CSS files or the CSSOM; the CSP allows `style-src 'self'` and `font-src 'self'` only.
- **Do** check every screen in both light and dark.

### Don't:
- **Don't** add a second filled Baltic button to a screen, or use Ocean for an action.
- **Don't** use pill badges, accent side tabs, boxed card rows, tracked-caps labels, decorative status dots or middle-dot-joined metadata strings.
- **Don't** set measured facts in a monospace, or use the serif below the page title and readings.
- **Don't** put shadows on panes, rows or table lines, or a shadow on anything in the dark theme.
- **Don't** restyle or tint the artifact; it keeps its own colours on its sheet in both themes.
- **Don't** offer Annotate on a phone; show 請在桌機標註 instead.
- **Don't** put a comment's marker on the artifact's words. A commented passage keeps one marker, the numbered circle in the sheet's right margin (a 52px margin column on a phone), and a wash on its words only; a selected comment washes its words, never the whole element's box. Numbers and card order follow where each passage resolves on the page, top to bottom, the same in Reading, Annotate and on a phone. A number is a position, not a name: a comment added above an existing one pushes every number below it back by one, and a comment whose passage the page no longer has is listed after the placed ones without a marker. A marker's label names the comment in the interface language with its first words. A phrase the page repeats names its place, 第 2 處，共 2 處，在「Risks」, on the composer and the card, and a selection that stops inside a word grows to the whole word (round 3, Q2 to Q9, Q27, Q30).
- **Don't** show the project selector on a settings tab that has nothing to do with a project.
- **Don't** load a font from a third-party host, or ship a screen that works in only one theme.
