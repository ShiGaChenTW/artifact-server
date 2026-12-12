# Review refinements

**Status:** Accepted (November 24, 2026); implementation tracked in Backlog ARTSV-3.
**Date:** November 24, 2026
**Owner:** Artifact Server web application (fork-local; not proposed upstream)
**Source:** Interface benchmark report RPT-2026-011 (Markup, artx, Glance, SlashDocs, Vibe Kanban, Langfuse, Plannotator), section 05.

## 1. What this changes and why

The redesigned interface shares one design language, but the review loop still hides what needs the owner's attention: the dashboard leads with storage, the catalog repeats default values on every row, an agent's finished work is only visible under the Sent filter, and several frequent actions have no keyboard route. These refinements change presentation and client behavior only. They add no server state except where noted, and every existing flow and pinned copy stays.

## 2. Contract

- **Dashboard attention first (UXR-001).** The dashboard opens with a "Needs you" band of three counts, each listing its items with links (since December 1, 2026 the band is the start of the Home summary row, and each count opens its list; see section 5): threads whose agent dispatch is `addressed` and still open, versions published since the owner last opened that artifact, and failed dispatches. Storage moves into a compact overview. Consecutive activity entries with the same actor and verb collapse into one expandable row. "Last opened" is recorded per browser in local storage, guarded so unavailable storage degrades to "unknown" without failing. Since December 3, 2026 (ARTSV-34) a dispatch row in the activity trail names the artifact of the dispatch's first thread, and says "an artifact" only when no thread can be read; since December 4, 2026 (ARTSV-36) the activity event itself carries that artifact (dashboard-insights-spec.md, DSH-009), so the page no longer parses event ids or looks dispatches up in the attention data; a collapsed row opens with a drawn chevron that turns while it is open.
- **Catalog rows show differences (UXR-002).** A row omits the visibility pill when the artifact is private (the default) and omits the comment count when zero. A non-zero open-thread count is a highlighted count. The row time is relative ("12 minutes ago") with the exact timestamp in the accessible name and tooltip.
- **Awaiting confirmation (UXR-003).** The comments filters add "Awaiting you": open threads whose latest dispatch is `addressed`. Cards in the Open filter show the dispatch state chip when a dispatch exists.
- **Quieter comment cards (UXR-004).** Clicking or pressing Enter on a card selects it and reveals its anchor in the page. Resolve stays visible on every card; reply and send-to-agent appear on the selected card and on hover or focus within. Split-button triggers are never truncated. With no connected agent, the send-all control becomes a sentence with a "Connect an agent" link instead of a filled button.
- **Submit with ⌘↵ (UXR-005).** Every comment and reply composer submits with ⌘↵ / Ctrl↵, with the same validation as the button.
- **Command palette and shortcut sheet (UXR-006).** ⌘K / Ctrl K opens a palette that searches artifacts in the current project and lists commands (switch version, annotate mode, send open comments, compare versions, toggle theme). `?` opens a sheet listing every shortcut, including J/K, ← →, T, C, V, F, [ ], Esc and ⌘\. Both trap focus, close on Esc and restore focus.
- **Side-by-side versions (UXR-007).** The Compare tab adds a "Side by side" view: the two selected versions render in two sandboxed frames with optional synchronized scrolling. The file-list comparison stays the default.
- **Focus toolbar starts collapsed (UXR-008).** Entering focus mode collapses the floating toolbar to its restore button, which shows the open-thread count; the first time per browser, a one-line hint names ⌘\. Existing collapse and restore behavior stays.

Deferred: desktop notifications for finished dispatches, and element-level comment anchors (depends on Plannotator support).

## 3. Proposed ledger entries

Added to `conformance.yml` on November 24, 2026. On November 25, 2026 the UXR-004-F and UXR-006-B wording below was updated for the reader layout in section 4.

```yaml
  - id: UXR-001
    kind: behavior
    behavior: The dashboard opens with a Needs-you band counting and linking addressed-but-open threads, versions newer than the owner's last visit, and failed dispatches, with storage in a compact overview and repeated activity collapsed.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-001-B, description: "With one addressed open thread, one failed dispatch, and one artifact published after its last visit, the band shows 1/1/1 with links that open each item; three consecutive publishes by one actor show as one expandable row opened by a drawn chevron; each dispatch row in the activity trail names the artifact its thread belongs to."}
      failure: {id: UXR-001-F, description: "With storage that throws, the unseen-versions count reads as unknown and the rest of the dashboard still renders; zero counts render as zero, never as missing."}
    deployments: [local]
    status: specified
    depends_on: [DSH-001]
    evidence: []

  - id: UXR-002
    kind: behavior
    behavior: Catalog rows omit the default private pill and zero comment counts, highlight non-zero open-thread counts, and show relative times with the exact time available.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-002-B, description: "A private artifact with no comments shows neither pill nor count; a public-link artifact shows its pill; an artifact with two open threads shows a highlighted 2; the time reads relative and its accessible name carries the exact timestamp."}
      failure: {id: UXR-002-F, description: "A future or invalid timestamp never renders a negative or NaN relative time and falls back to the exact timestamp."}
    deployments: [local]
    status: specified
    depends_on: []
    evidence: []

  - id: UXR-003
    kind: behavior
    behavior: The comments panel offers an Awaiting-you filter of open threads whose latest dispatch is addressed, and Open-filter cards show their dispatch state.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-003-B, description: "After an agent marks a dispatch addressed, its open threads appear under Awaiting you with an Addressed chip, and resolving one removes it from the filter and its count."}
      failure: {id: UXR-003-F, description: "Queued, claimed, delivered, failed, or canceled dispatches and resolved threads never appear under Awaiting you."}
    deployments: [local]
    status: specified
    depends_on: [SND-001]
    evidence: []

  - id: UXR-004
    kind: behavior
    behavior: Comment cards select and reveal their anchor on activation, keep Resolve visible, reveal reply and send actions on the selected, hovered, or focused card, and replace the send-all button with a connect prompt when no agent is connected.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-004-B, description: "Activating a card by click or Enter selects it and scrolls its anchor into view; reply and send controls are reachable by keyboard on the focused card; with no agent the panel shows the connect prompt."}
      failure: {id: UXR-004-F, description: "Hidden actions are never removed from the keyboard order of the focused card, and no control label is truncated at the default comments drawer width."}
    deployments: [local]
    status: specified
    depends_on: [CMT-019]
    evidence: []

  - id: UXR-005
    kind: behavior
    behavior: Comment and reply composers submit with Command-Enter or Control-Enter under the same validation as their submit buttons.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-005-B, description: "Typing a comment and pressing Control-Enter posts it once and clears the draft; the same works in a reply composer."}
      failure: {id: UXR-005-F, description: "An empty or over-limit body does not submit, and Enter during IME composition never submits."}
    deployments: [local]
    status: specified
    depends_on: [DRF-001]
    evidence: []

  - id: UXR-006
    kind: behavior
    behavior: A command palette opened with Command-K or Control-K searches artifacts and runs review commands, and a shortcut sheet opened with ? lists every review shortcut; both trap focus and restore it on close.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-006-B, description: "Control-K, typing part of an artifact name, and Enter opens that artifact; a command entry enters annotate mode; ? opens the sheet listing J/K, the left and right arrows, T, C, V, F, [, ], Esc, Command-backslash, Command-K, and Command-Enter."}
      failure: {id: UXR-006-F, description: "Neither opens while typing in an input or composer, Escape closes and restores focus to the previous element, and an empty search shows no results without errors."}
    deployments: [local]
    status: specified
    depends_on: []
    evidence: []

  - id: UXR-007
    kind: behavior
    behavior: The Compare tab can render two selected versions side by side in separate sandboxed frames with optional synchronized scrolling, keeping the file comparison as the default view.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-007-B, description: "Comparing v1 and v2 and choosing Side by side shows both versions' entry documents in two frames labeled with their version numbers; synchronized scrolling keeps both scrolled together."}
      failure: {id: UXR-007-F, description: "Each frame keeps the opaque-origin sandbox of single-version review, and a version without an HTML entry shows a clear unavailable state instead of a blank frame."}
    deployments: [local]
    status: specified
    depends_on: [CMT-014]
    evidence: []

  - id: UXR-008
    kind: behavior
    behavior: Entering focus mode starts with the floating toolbar collapsed to its restore button showing the open-thread count, with a one-time hint naming Command-backslash.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: contract}
    acceptance:
      behavior: {id: UXR-008-B, description: "Pressing F shows only the restore button with the open count and a hint; Command-backslash or the button expands the toolbar; the hint does not appear on the second entry."}
      failure: {id: UXR-008-F, description: "With storage that throws the hint still shows and focus mode works; existing focus-mode tests for downloading and commenting still pass."}
    deployments: [local]
    status: specified
    depends_on: [PUB-013]
    evidence: []
```

## 4. Reader layout

**Added:** November 25, 2026 (Backlog ARTSV-6, design proposal `2026-11-25_proposal_reader-redesign`).

Review is content first. The preview fills the window under one shared top bar, and everything that used to sit in fixed columns beside it now lives in drawers that start closed on every visit:

- **Drawers (UXR-009).** The catalog (目錄) opens on the left; comments (留言) and version information (版本資訊) share the right side, so opening one closes the other. Version information holds the former inspector tabs: Versions, Details, Files, Activity, and Compare. Each drawer opens from an always-visible trigger that exposes `aria-expanded` and `aria-controls`, and each drawer is a labeled region. On a wide window an open drawer narrows the preview; below 760 pixels it overlays the preview instead, never resizes it, and leaves at least 56 pixels of it visible under a scrim; a tap on that dimmed strip closes the drawer (UI-41). The page never scrolls sideways. Closing a drawer returns focus to its trigger.
- **Drawer and step shortcuts (UXR-010).** T, C, and V toggle the catalog, comments, and version drawers and move focus to the opened drawer's title; `[` and `]` remain aliases for T and C. ← and → (and the existing J and K) step to the previous or next artifact. Esc closes the most recently opened drawer before it leaves annotate or focus mode. Chords with Shift, Alt, Control, or Command, keys typed in editable fields, and keys pressed inside the preview frame are never treated as shortcuts. The shortcut sheet from UXR-006 lists every one of these keys.
- **Bottom bar (UXR-011).** A bar under the preview shows previous and next controls, the position in the catalog ("2 / 7"), the selected file path, file count and size. It printed the shortcut hints on wide windows until section 34 (UXR-050) moved each key into its control's tooltip and aria-keyshortcuts. Stepping by button or key selects the next artifact's current version, so the heading, version trigger, and path always describe the same artifact. At either end of the catalog the matching control is disabled and its key does nothing.

Visual rules from the proposal apply to every page that shares the top bar: no pill badges, no accent side tabs, no boxed card rows, no tracked-caps labels, no decorative status dots, and no middle-dot-joined metadata strings. Focus is always visible, text meets WCAG AA contrast, and the blue accent is reserved for versions and dispatch states.

Ledger entries added to `conformance.yml` on November 25, 2026:

```yaml
  - id: UXR-009
    kind: behavior
    behavior: Review gives the preview the full window, with the catalog, comments, and version information in drawers that start closed, open from always-visible triggers that expose aria-expanded and aria-controls, and never cover the whole preview.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reader-layout}
    acceptance:
      behavior: {id: UXR-009-B, description: "On a 1440-pixel window every drawer trigger reports aria-expanded false and every drawer is hidden; opening the catalog narrows the preview, the comments and version drawers share the right side so opening one closes the other, and closing a drawer returns focus to its trigger."}
      failure: {id: UXR-009-F, description: "Below 760 pixels an open drawer overlays the preview without resizing it, leaves at least 56 pixels of the preview visible, closes when that dimmed strip is tapped and returns focus to its trigger, and never makes the page scroll sideways."}
    deployments: [local]
    status: implementing
    depends_on: []

  - id: UXR-010
    kind: behavior
    behavior: T, C, and V toggle the catalog, comments, and version drawers and move focus into them, left and right arrows step through artifacts, and Escape closes the most recently opened drawer, while chords with modifiers, keys typed in editable fields, and keys pressed inside the preview frame are left alone.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reader-layout}
    acceptance:
      behavior: {id: UXR-010-B, description: "T, C, and V open their drawers and focus each drawer's title, V replaces an open comments drawer, and two Escapes close the version drawer and then the catalog, each returning focus to its trigger."}
      failure: {id: UXR-010-F, description: "Shift-T, Alt-T, Alt-C, Control-Right, and Command-Right change nothing; T, C, V, the right arrow, and Escape pressed inside the focused preview frame change nothing; T, C, and V typed in catalog search stay in the field."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-009, UXR-006]

  - id: UXR-011
    kind: behavior
    behavior: The bottom bar shows the selected artifact's path, its position in the catalog, and previous and next controls, and stepping by button or arrow key keeps the heading, version, and path of one artifact together.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reader-layout}
    acceptance:
      behavior: {id: UXR-011-B, description: "Pressing the right arrow from the first of two artifacts shows the second artifact's name, current version, path, and position 2 / 2; Previous and the left arrow return to the first artifact's name, version, and path."}
      failure: {id: UXR-011-F, description: "At the first artifact Previous is disabled and the left arrow and K change nothing; at the last artifact Next is disabled and the right arrow and J leave the name, version, path, position, and address unchanged."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-009]
```

## 5. Home

<a id="home"></a>

Added December 1, 2026 (Backlog ARTSV-12). The owner asked for the dashboard and the file list to be one page, named Home (首頁), with the figures on every tab.

- **Areas (UXR-019, superseded by UXR-022).** The top bar first named two areas, Review and Home, with Home opening the Files tab. Since ARTSV-16 the top bar names four areas (section 6): Home opens Activity and Files opens the file list.
- **One head for every tab.** Files (`/review/files`), Activity (`/review/dashboard`), Overview (`/review/dashboard/overview`), Storage (`/review/dashboard/storage`), Linked folders (`/review/linked-folders`, when offered) and Trash (`/review/files/trash`) share one head component: the area's heading, one row of link tabs marked with `aria-current`, and the window control; the project is chosen in the top bar. Since ARTSV-17 the tabs are split by area (section 9, UXR-024): Home (首頁) holds Activity, Overview and Storage, and Files (檔案) holds All, Trash and Linked folders. Each tab keeps its own refresh-safe URL; the project and window ride along as `project` and `window` query parameters, and the default window stays out of the URL. Tab links inside one area keep the window; the top bar's area links carry only the project. Existing URLs keep working and open their tab.
- **Summary row on every tab (superseded by section 12).** Three attention counts (UXR-001: awaiting you, new versions, failed dispatches), then four readings: artifacts, open threads, dispatches in the window, and stored bytes. A non-zero attention count is a button that opens the list of its items with links. Readings that cannot be loaded read "Unavailable", never zero. When insights fail on Activity, the error and its retry sit in the right rail under those readings, so the page keeps its two columns (ARTSV-34). The detailed readings stay at the top of the Overview tab.
- **No duplicates.** The file list's own project choice is removed; since ARTSV-16 the head's project choice is removed too, because the top bar holds it (UXR-022); the dashboard's "Recent artifacts" list is removed because the Files tab is the list; since ARTSV-17 Overview's "Recently updated" table gives way to the project's file list (section 9). Linked folders always needs one project, so there the top bar offers no "All projects".

```yaml
  - id: UXR-019
    kind: behavior
    behavior: Every Home and Files tab (activity, overview, storage; all files, trash, linked folders) shares one head with its area's link tabs, the project (chosen in the top bar, UXR-022) and window scope carried in the URL, and a summary row of attention counts and readings.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: home}
    acceptance:
      behavior: {id: UXR-019-B, description: "Files opens the file list with no in-page project choice; a 7-day window chosen on a tab stays selected and in the URL across that area's tabs and a refresh, each tab is marked current under its area's heading, and the summary reads the same artifact count."}
      failure: {id: UXR-019-F, description: "With insights failing, the Files tab still lists files and the summary readings say Unavailable instead of zero; at 390 pixels the head and summary fit without sideways scrolling."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-001, DSH-001, FOV-004]
```

## 6. Top bar

<a id="top-bar"></a>

Added December 1, 2026 (Backlog ARTSV-16, prototype review comments 1 and 6). The owner asked for one top bar on every page with the project chosen in one place.

- **One order everywhere (UXR-022).** Review, Home, Files, Trash, Linked folders and every settings page show, left to right: the Artifact Server mark, a divider, the project selector (on settings, only where a project is the subject; see below), then the areas Home (首頁, `/review/dashboard`), Files (檔案, `/review/files`, only when the installation offers the file overview), Review (審閱) and Projects (專案). Language, palette, theme, Settings (設定) and Sign out (登出) stay on the right, in that order, on every page: the right side is identical everywhere (added December 3, 2026, ARTSV-30; Sign out used to appear only on settings pages). The current area carries `aria-current="page"`: Files on All, Trash and Linked folders; Home on Activity, Overview and Storage (section 9).
- **Project only in the top bar.** Home and Files have no in-page project choice; their content follows the top bar. Review keeps its picker (with create) in the same place. Pages that read every project at once (Home, Files, Trash) offer All projects (所有專案); Linked folders and settings list active projects only. The choice rides in the `project` query parameter, and the Home, Files and Review links carry it, so moving between them keeps the project and existing deep links keep working.
- **Projects tab.** Projects opens the projects page (`/review/projects`, ARTSV-18.5, PST-004) in the selected project and is marked current there; Settings is not marked on it. The settings list of active and archived projects (`/review/settings/projects`, ADM-002) stays one Settings tab away and belongs to Settings, which is marked current there. Settings itself opens its first tab, the settings projects list, unless Review names the selected project's settings page (revised December 3, 2026, ARTSV-18.5 PM decision; before then Projects opened the settings list and Settings opened MCP).
- **Unknown project.** A deep link to a project that does not exist keeps that value in the selector (shown as Unknown project) and shows the page's not-found state, never another project's data; choosing All projects or another project recovers.
- **Settings pages about the installation choose no project.** MCP, WebMCP, Members, API keys and Public links show no project selector; the projects list and one project's own settings page keep it (added December 3, 2026, ARTSV-34 decision 7).
- **One row on a phone.** At 760 pixels and below the bar keeps one 44-pixel row: the mark, the project selector, the four areas, and a More (更多動作) button whose menu holds the status line, language, palette, theme, Settings and Sign out in that order. The areas scroll inside the bar if a language needs more room; the page never scrolls sideways. This replaced the earlier phone layout, where the areas took a second row and the right-hand controls wrapped to a third (added December 3, 2026, ARTSV-34, audit UI-10).

```yaml
  - id: UXR-022
    kind: behavior
    behavior: Every page's top bar shows the project selector (except settings pages about the installation), then Home, Files, Review and Projects in that order with the current area marked, and ends with the same Settings and Sign out controls, which a phone keeps in a More menu so the bar stays one row; Home and Files have no in-page project choice and follow the top-bar project, which the area links carry in the URL.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: top-bar}
    acceptance:
      behavior: {id: UXR-022-B, description: "Review, Files, Home, the settings projects list and another settings page all list Home, Files, Review, Projects, after the project selector wherever one is shown (a settings page about the installation, such as MCP, shows none); choosing a project in the top bar filters Files and Home, survives moving to Home and Review, and Projects opens the projects page marked current while the settings projects list marks Settings and is where Settings opens; every one of those pages ends its top bar with Settings then Sign out, and Sign out from Home ends the session."}
      failure: {id: UXR-022-F, description: "A deep link to an unknown project shows Project not found with the unknown value kept in the selector, and choosing All projects recovers; at 390 pixels the top bar keeps one row without sideways scrolling, and on Review and Home its More menu holds Settings, the palette and Sign out, which the bar itself no longer shows."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-019, ADM-002]
```

## 7. Reading and Annotate

<a id="reading-annotate"></a>

Added December 1, 2026 (Backlog ARTSV-20, prototype review slides 2 and 7). Review had two independent toggles, a layout choice (Reading / Review board) and a frame mode (Annotate / Interact). The owner asked for one choice: 閱讀／標註 (Reading / Annotate).

- **One toggle (UXR-023).** The title bar's Review mode group (審閱模式) holds exactly two buttons, Reading (閱讀) and Annotate (標註). Full screen shows the same choice as one button. The palette command Switch to Annotate (切換到標註) selects Annotate.
- **Reading** is the board without the review layer (section 15, ARTSV-33) with the artifact live: links navigate and controls act. Nothing starts a comment, neither clicking an element nor selecting text. Existing markers still show, read-only, and clicking one opens its thread. The comment list stays available; where the new-comment composer was, it says that comments can't be started while reading and offers Switch to Annotate. Replies, edits and resolving existing threads stay available, since they don't start a comment.
- **Annotate** is the same board plus the review layer (context, the comment status card, comment cards beside the document on wide screens and their connections) with annotation armed: clicking an element or selecting text opens the composer, and links and controls in the artifact don't act. On narrow screens above phone width (601 to 760 pixels, touch included) Annotate keeps the narrow board (context, outline and status cards above the document), and the comments open in their drawer.
- **Phones (December 3, 2026, ARTSV-34 decision 4).** At 600 pixels and below Review offers Reading only: the title bar shows the note 請在桌機標註 (Annotate on a desktop) where the Review mode group was, full screen has no mode button, the palette has no Switch to Annotate, Escape does not switch, and the comments drawer says comments can't be started on a phone instead of offering Switch to Annotate. The reading board (section 15, UXR-030) is unchanged. A stored Annotate choice is kept, not overwritten, and applies again when the window is wider than 600 pixels.
- **A** toggles between Reading and Annotate only when nothing else owns it: an open dialog, popover, menu, drawer, the full-screen comments panel or an in-frame composer, or a field that takes typing. Escape never switches the mode (critique round 1, December 12, 2026: Escape is the universal dismiss); in full screen it only leaves full screen. While focus is inside the artifact, A belongs to the artifact; Command/Control+Shift+A toggles from there.
- **Remembered in the browser.** The choice is stored as `artifact-review-mode` (`reading` or `annotate`). An earlier `artifact-review-board=board` reads as Annotate and the old key is removed on the next choice. Storage that cannot be read, or a value that is unknown, starts Review in Reading. When the choice cannot be stored (a write fails or storage is blocked), the switch still works and the choice holds for that tab only; the next load starts in Reading.
- **Deep links.** A Review URL that names a thread opens the comments drawer on that thread in either mode; it does not change the stored mode. Replying needs no switch.
- The shell also refuses a comment submitted by the frame while in Reading, so a frame that misbehaves cannot start one.

```yaml
  - id: UXR-023
    kind: behavior
    behavior: Review offers one Reading/Annotate choice; Reading is the board without the review layer (UXR-030) with links and controls live and no way to start a comment, Annotate is the board layout where clicking an element or selecting text starts one and links and controls do not act; A toggles when nothing else owns it, and Escape only closes things, and the choice is kept in the browser with Reading as the fallback. A phone (600 pixels and below) offers Reading only and says to annotate on a desktop.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reading-annotate}
    acceptance:
      behavior: {id: UXR-023-B, description: "The title bar has one Review mode group with Reading and Annotate; in Reading a link inside the artifact navigates, a button acts, and clicking an element or selecting text opens no composer; in Annotate clicking an element opens the composer and links and buttons do not act; Escape closes the shortcuts dialog and never switches the mode, and A toggles it; the choice survives a reload; a thread deep link opens that thread."}
      failure: {id: UXR-023-F, description: "Storage that throws on read or holds an unknown value starts Review in Reading; with storage that throws on write or is blocked the switch still applies for the tab; a comment the frame submits while Reading is refused and creates no thread; at 390 pixels there is no Review mode group, a note says Annotate on a desktop, the reading board and a live artifact remain, Escape does not switch, the comments drawer offers no Switch to Annotate, and a stored Annotate choice applies again at 1440 pixels."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-012, UXR-022]
```

## 8. Action bar

<a id="action-bar"></a>

Added December 1, 2026 (Backlog ARTSV-19, prototype review comments 2 and 7). The owner asked for the catalog to open from the Review action bar, and for Make current to read as a link rather than a box.

- **Catalog first (UXR-025).** The catalog trigger (目錄, with its artifact count; it printed the `T` hint until section 34 moved the key into its tooltip) is the first control of the Review action bar, the second row that holds the artifact name, version, Reading/Annotate, share, comments, send and more. It sits before the name. The top bar (UXR-022) no longer carries it and keeps its project selector and area order. `T` and `[` still open and close the catalog drawer, and closing returns focus to the trigger.
- **Make current is a text button.** In the version list, Make current (設為目前版本) is plain text in the body color, normal weight and underlined, with no border or fill. It stays a real `<button>` with a visible keyboard focus ring, opens the same confirmation and calls the same restore. While the request is pending the trigger is disabled and reads muted with a dotted underline.
- On a 390-pixel screen the name shares the first row with the catalog trigger, the remaining actions wrap below, and the page does not scroll sideways.

```yaml
  - id: UXR-025
    kind: behavior
    behavior: Review's action bar opens the catalog from its far left, before the artifact name, with the catalog's label, count and T shortcut; the top bar no longer carries it. In the version list, Make current reads as an underlined text button in the body color that keeps its confirmation and behavior.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: action-bar}
    acceptance:
      behavior: {id: UXR-025-B, description: "The catalog trigger is the action bar's first control, before the artifact name, and absent from the top bar; it keeps its label, count and aria-keyshortcuts and, since UXR-050, names T in its tooltip instead of printing it, and T or a click opens and closes the catalog drawer; Make current is a real button with no border or fill, normal weight, underlined, in the drawer's body color, shows a 2px focus ring from the keyboard, and confirming it makes that version current."}
      failure: {id: UXR-025-F, description: "While a held Make current request is pending the trigger is disabled and reads muted with a dotted underline, then the version becomes current once the request completes; at 390 pixels the catalog still leads the action bar inside the viewport, T still opens it, and the page does not scroll sideways."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-022, UXR-023, ART-010]

## 9. Home and Files tabs

<a id="home-files"></a>

Added December 1, 2026 (Backlog ARTSV-17, prototype review comment 6, screens 1 and 10). The owner asked Home to show what the project holds and the trash to live with the files.

- **Two tab rows (UXR-024).** Home (首頁) shows exactly Activity (活動), Overview (概況) and Storage (儲存空間). Files (檔案) shows All (全部, with the live-file count), Trash (垃圾桶) and, when the installation offers it, Linked folders (連結的資料夾). Linked folders is a Files tab because it manages where files come from and the top bar already marks Files on it. Without the file overview there is no Files area in the top bar, so Trash and Linked folders stay reachable as extra tabs on Home's row and the top bar marks Home on them.
- **Same URLs.** `/review/files`, `/review/files/trash`, `/review/linked-folders`, `/review/dashboard`, `/review/dashboard/overview` and `/review/dashboard/storage` keep resolving to their content; only the tab row and the top-bar highlight moved.
- **The project's files on Overview.** Below the readings and the tag summary, Overview lists the top-bar project's five most recently updated live files under "<project> 的檔案" ("Files in <project>"): name, version, kind, tags, comment count, size and updated time. Since ARTSV-34 the columns read as they do on Files: tags as chips, and the updated time as the same absolute time with the full date and time on hover; relative times stay in the activity trail and the rail's recent artifacts. A tag too long for the tag chart's axis is shortened with an ellipsis and shows in full on hover. A name opens that file in Review. "查看全部 N 個檔案 →" ("View all N files →") opens Files for the same project, N being the same live-file count Files shows. The list reads the Files page's own list and facet count (newest first, limit 5), so no new endpoint is needed. Switching the top-bar project reloads the list.
- **All projects.** With All projects (所有專案) chosen, the section reads "所有專案的檔案" ("Files in all projects"), lists the five latest files across every project with a Project column, and links to the unfiltered Files page. Hiding it would leave the default Home view without the files it is meant to surface.
- **No project statistics table.** The All-projects table of per-project figures (DSH-008) leaves Home; the projects page (ARTSV-18) will hold it.
- **Failure.** A project without files says so and offers no view-all link. A failed file read shows an error with a retry, never an empty list. An unknown project shows Project not found and no file list.

```yaml
  - id: UXR-024
    kind: behavior
    behavior: Home's tab row shows Activity, Overview and Storage, Files' tab row shows All, Trash and Linked folders, and Overview lists the top-bar project's five most recently updated live files with a link to all of them on Files, while the old Home and Files URLs keep opening their views.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: home-files}
    acceptance:
      behavior: {id: UXR-024-B, description: "Home lists exactly Activity, Overview, Storage and Files lists All with its count and Trash; Overview shows the project's five latest files newest first with name, version, kind, tags as chips, comments, size and the absolute updated time (the full time on hover) and no project statistics table; switching the top-bar project or choosing All projects updates the list; View all opens Files for that project, a name opens Review, and the old Files, Trash, Activity, Overview and Storage URLs open their views with the right area marked."}
      failure: {id: UXR-024-F, description: "A project without files shows its empty state and no view-all link, a failed file read shows a retry that recovers instead of an empty list, an unknown project shows Project not found with no file list, and at 390 pixels in Traditional Chinese the list and tab rows fit without sideways scrolling; at 1440, 1024 and 390 pixels Storage's largest artifacts keep a long name inside the card with its size in view."}
    deployments: [local]
    status: verified
    depends_on: [UXR-019, UXR-022, FOV-004]
```

## 10. Resizable panels

<a id="resizable-panels"></a>

Added December 2, 2026 (Backlog ARTSV-23). The owner asked for the width of two Review panels to be adjustable: the Annotate board's cards column (文件目錄 and 留言狀態) and the comments drawer.

- **Two handles (UXR-026).** A vertical separator sits on the cards column's end edge (the column holds the outline card in Reading, and the outline and status cards in Annotate) and on the comments drawer's start edge. Dragging away from the panel widens it. Each handle is a `role="separator"` with `aria-orientation="vertical"`, its bounds in `aria-valuemin` and `aria-valuemax`, and the current width in `aria-valuenow`. It is labelled "Resize board cards" (調整卡片欄寬度) or "Resize comments panel" (調整留言面板寬度).
- **Bounds.** The cards column is 300 pixels wide by default (1.5 times the original 200, ARTSV-27), between 160 and 480. The comments drawer is 360 pixels wide by default, between 280 and 720. A drag past a bound stops at it.
- **Keyboard.** With the handle focused, the arrow keys move the edge 16 pixels, or 64 with Shift. Home and End jump to the narrowest and widest width, and Enter restores the default. Double-clicking the handle also restores the default.
- **Kept per browser.** The chosen widths are kept in this browser's local storage and survive a reload. A stored value that is not a number inside the bounds is ignored and the default applies. When the browser refuses storage, the widths still change for the open tab.
- **Frosted cards (ARTSV-27, superseded by section 34).** Section 34 (UXR-050) makes the cards groups of a flat side panel with no fill, frame or blur. Before it, the cards (Document outline, Comment status) floated over the stage as frosted glass: the surface colour at 72% opacity with a 10-pixel backdrop blur, so the dark stage and a document dragged beneath them show through.
- **Whiteboard surface (ARTSV-26).** In both Reading and Annotate (since ARTSV-33, section 15), the board surface behind the document is a quiet whiteboard grid rather than a flat colour: a dot every 24 pixels and a line every 120 pixels in a translucent neutral grey (22% and 7%), scrolling with the board.
- **Narrow screens.** At 760 pixels and below, the cards become a row and the comments drawer becomes an overlay of fixed width, so neither handle is shown and the page does not scroll sideways.

```yaml
  - id: UXR-026
    kind: behavior
    behavior: In Review, the viewer resizes the Annotate board's cards column and the comments drawer by dragging or with the keyboard, within fixed bounds, and the widths are kept in the browser.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: resizable-panels}
    acceptance:
      behavior: {id: UXR-026-B, description: "The cards column starts at 300 pixels, its cards lie flat with no fill, frame or blur (UXR-050, before it translucent over a blur) beside a whiteboard grid, and the comments drawer starts at 360; dragging the cards handle right by 80 and pressing ArrowRight makes the column 396 pixels, dragging the comments handle left by 100 and pressing ArrowLeft makes the drawer 476 pixels, both widths survive a reload, and a double-click or Enter restores each default."}
      failure: {id: UXR-026-F, description: "Home, End, ArrowLeft at the minimum and drags past either bound stop at 160 and 480 for the cards and 280 and 720 for the drawer; a stored width that is not a number or is out of bounds falls back to the default; with local storage refused the Traditional Chinese handle still resizes the drawer; and at 390 pixels neither handle is shown and the page does not scroll sideways."}
    deployments: [local]
    status: verified
    depends_on: [UXR-012, UXR-015]
```

## 11. Reader palette replica

<a id="reader-replica"></a>

Added December 2, 2026 (Backlog ARTSV-25). The owner asked for the reader direction's dashboard comp (方向一：內容先行閱讀器, November 25, 2026) to be reproduced in full: its type, leading, spacing and colour. The comp is the source of truth for the Reader palette; the other palettes are unchanged.

- **Type.** Text is Source Sans 3 with Noto Sans TC for Han text, 14 pixels at 1.45 line height, antialiased, with tabular figures. The page title is Noticia Text with Noto Serif TC, 22 pixels, bold, tracked -0.01em; section headings are the text face at 600. Measured facts (times, counts, versions) are set in the text face, not a monospace; code, keys and shortcuts stay monospace. Every face is self-hosted through Fontsource (the CSP allows fonts from this origin only), and the Han faces load one unicode-range slice at a time.
- **Colour.** Ink `#0A2239` on paper `#F1F6F9`, surface `#F8FBFD`, top bar `#EDF3F7`; hairline rules at 12% and 7.5% ink; Baltic `#176087` for links and the one primary action; Ocean `#1D84B5` for the focus ring, the current-area underline and the version rail; danger `#9E2A2B`. The comp's translucent values are resolved to solid colours over the paper. The night palette keeps the same roles on `#0D1923`. The Review stage under the artifact follows the theme (ARTSV-29): by day a sunk paper `#E1E9EF`, by night the dark ground; it is no longer dark in the light theme.
- **Components.** The top bar is a 48-pixel band whose areas are full-height links; the current one carries a 2-pixel Ocean underline and no fill. View tabs (Home, Files, settings) are 36 pixels with 6-pixel corners; the current tab has a faint blue wash and an inset 2-pixel Ocean underline. The chosen segment of a segmented control is filled with ink. Tables put a 1-pixel ink rule under the header and 7.5% hairlines between rows, with a faint blue wash on hover. Readings are set in the display face at 20 pixels. Every version number carries a short Ocean rail (2.5 by 13 pixels).
- **Accessibility.** Text tokens meet 4.5:1 and the focus ring 3:1 on every surface in both themes. The comp's hairline rules separate rows and do not identify controls, so they are exempt from the 3:1 boundary bar that UXR-018 applies to Borderloop.

```yaml
  - id: UXR-027
    kind: behavior
    behavior: The Reader palette reproduces the reader direction's dashboard comp, with its self-hosted faces, type sizes, colours, current-area underline, view tabs, ink-filled segments and version rail, while text keeps AA contrast.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reader-replica}
    acceptance:
      behavior: {id: UXR-027-B, description: "In light and dark, Reader text tokens meet 4.5:1 and the focus ring 3:1 on every surface; the body is Source Sans 3 with Noto Sans TC at 14 pixels, the page title Noticia Text with Noto Serif TC at 22 pixels bold; the current top-bar area has a 2-pixel underline in the rail colour and no fill; and the chosen time window is ink-filled."}
      failure: {id: UXR-027-F, description: "Every font request goes to this origin, the Latin, Han, display and Han display faces all load for mixed text, and code stays monospace."}
    deployments: [local]
    status: verified
    depends_on: [UXR-018, UXR-022]
```

## 12. Home and Files layout replica

<a id="home-files-replica"></a>

Added December 2, 2026 (Backlog ARTSV-27 and ARTSV-28). After the Reader palette (section 11), the owner asked for Home and Files to follow the same comp's layout as well. Home follows the comp as drawn ("照原稿"); Files follows a mockup in the comp's language that the owner approved the same day.

- **No summary row.** The seven-figure row under the head (section 5) is removed from every tab. Its attention counts become Home's attention list and its readings move to the activity tab's rail, so nothing is shown twice.
- **Activity tab.** A main column and a 432-pixel rail. The main column starts with "需要你處理" ("Needs you"): a heading on an ink rule with the total, then one group per kind that has items (Awaiting you, New versions, Failed dispatches), each with a coloured dot, its count, and every item as a row that opens it in Review; the whole row is the link. A group whose count is unknown (no remembered visits) says so; with nothing at all the list says the scope has nothing to do. Activity follows. The rail holds a two-by-two readings card (artifacts with their version count, open threads with those resolved in the window, dispatches in the window with the failed count, stored bytes with the total across versions), then review progress with the six dispatch states as small tiles (failed tinted when non-zero), then the latest artifacts with a link to Overview.
- **Overview tab.** The project's files (section 9) and the artifacts with the most open threads on the left; the tag distribution as a card on the right. The comp's per-project table stays off Home, as decided in ARTSV-17.
- **Storage tab.** A strip of four readings (stored, across versions, saved by deduplication with its share, files with their unique contents), then the growth chart in a card beside the largest artifacts and the Git-history budget.
- **Files.** The head holds the search and the sort instead of the time window, which Files never used. One filter row (kind, linked state, tag, updated from and before) ends in a "Clear filters" link. The folders sit in a quiet panel; selecting files raises a tinted action bar above the table; the table has a title ("<project> 的檔案" or "所有專案的檔案") with its count and sort, tags as small chips, and comment counts in bold when non-zero. The Project column shows only with All projects chosen, because the top bar already names the project otherwise.
- **Readings in figures.** In the Reader palette the readings are set in the display face (20 pixels on the rail, 24 on the storage strip); other palettes use their own figure face.
- **Narrow screens.** Below 1,100 pixels the rail and the storage side panels stack under the main column; at 390 pixels nothing scrolls sideways.

```yaml
  - id: UXR-019
    kind: behavior
    behavior: Every Home and Files tab (activity, overview, storage; all files, trash, linked folders) shares one head with its area's link tabs and the project (chosen in the top bar, UXR-022) carried in the URL; Home's tabs also carry the time window, and the Files head holds the search and sort instead.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: home}
    acceptance:
      behavior: {id: UXR-019-B, description: "Files opens the file list with no in-page project choice and no window, its head holding the search and sort; a 7-day window chosen on Home stays selected and in the URL across Home's tabs and a refresh; each tab is marked current under its area's heading; and the activity tab's artifact reading agrees with Files' All count."}
      failure: {id: UXR-019-F, description: "With insights failing, Files still lists files, Home still lists what needs the reader, and the readings say Unavailable instead of zero, with the retry in the right rail beside the activity column rather than across the page; at 390 pixels the head and readings fit without sideways scrolling."}
    deployments: [local]
    status: verified
    depends_on: [UXR-001, DSH-001, FOV-004]
```

## 13. One page head

<a id="page-head"></a>

Added December 3, 2026 (Backlog ARTSV-31). After the top bar was made identical on every page (ARTSV-30), the owner pointed out that the row under it still differed: Home and Files had a title-and-tabs head on a 24-pixel gutter, Settings centred its content with the tabs on one row and a large title block below, and Review had a compact 16-pixel tool bar. The owner asked for every page to use one head design unless a page's function differs.

- **One head (UXR-028).** Under the top bar every page has one page head: the same height (57 pixels in the Reader palette), the same 24-pixel gutter (12 pixels below 760 pixels), one rule inset to that gutter, and the page's only h1 in the page-title face (section 11). The head holds, left to right, the title, the page's navigation, then its controls on the right.
- **What each page puts in it.** Home and Files: the area title, their link tabs, then the time window or the search and sort (section 12). Settings: Projects on the projects list (it is the Projects area, section 6) and Settings elsewhere, then the settings tabs (Projects, MCP, WebMCP, Members, API keys, Public links). Each settings screen's own title becomes a section heading (h2) with its description and actions under the head; the projects list's section is All projects (所有專案), so the page does not repeat Projects. Review: the catalog trigger, the artifact name as the title, the version and description triggers, then Reading/Annotate, share, comments, send to agent and more. Review has no tabs because it has no sub-views; that is its functional difference.
- **Review's head stays one row above phone width.** When the artifact name is long, the name gives way (one line, ellipsis) and the controls keep their size, so the head stays at the shared height down to 761 pixels; the head prints no shortcut hints since section 34 (UXR-050), whose keys live in each control's tooltip. On a phone the head is two rows: the catalog (icon and count), the name in at most two lines of the section face (15.5 pixels), the version number and Info; then Reading/Annotate, share (icon), comments (icon and count), Send to Agent and More. Every icon-only button keeps its words as its accessible name (added December 3, 2026, ARTSV-34, audit UI-09 and UI-11).
- **Settings frame.** Settings content no longer sits in a centred 72rem column; it shares Home and Files' frame (a 1440-pixel maximum on the same gutter), so the head and the content line up with every other page.

```yaml
  - id: UXR-028
    kind: behavior
    behavior: Every page's second row is one page head under the top bar, with the same height, 24-pixel gutter, inset rule and title face, holding the page's only h1; Home and Files put their area tabs and controls in it, Settings its section tabs, and Review its catalog, version and review actions.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: page-head}
    acceptance:
      behavior: {id: UXR-028-B, description: "At 1440 pixels Review, Home, Files, the settings projects list and the MCP settings page each show one page head starting at the top bar's bottom edge, its first item 24 pixels from the left, at Home's head height, with the page's only h1 in Home's title face, and at 1024 pixels Review with a long artifact name keeps that height with Send to Agent in view; the settings tabs sit in that head with the current one marked, and each settings screen's own title is an h2 under it (All projects on the projects list)."}
      failure: {id: UXR-028-F, description: "At 390 pixels Review, Home, Files, the projects list and a settings page keep the head right under the top bar with its one h1 in view, the top bar stays one row no taller than 48 pixels, Review's head with a long name is at most 110 pixels, and the page never scrolls sideways."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-019, UXR-022, UXR-027]
```


## 14. Component standard

<a id="component-standard"></a>

Added December 3, 2026 (Backlog ARTSV-32). With the top bar (ARTSV-30) and the page head (ARTSV-31) shared, the owner asked for every page's components to follow one standard too. An audit of 13 pages at 1440 pixels found 11 button variants (heights 24 to 40 pixels, pill and square corners), toggle segments at 24 and 26 pixels, checkboxes at 13 and 15 pixels, chips at 20 and 23 pixels, table headers at 37, 39 and 44 pixels in two weights, cards with translucent and solid fills, and section titles at four sizes. Two component families drew them: the as-* controls of Home, Files and Review, and the components/ui primitives of Settings.

One measured standard now applies to both families on every page, in both themes and at every width. The top bar keeps its own compact controls (section 6) and the page head its title face (section 13).

| Component | Standard |
|---|---|
| Button | 32 pixels tall, or 28 pixels in a dense row (the reading bar, the preview footer, a row action); 6-pixel corners; 13 pixels at weight 500; text and icon 6 pixels apart. Four looks: ghost, line (transparent with the strong rule), accent fill, and danger. An icon button is square at the same height. |
| Field | Inputs, selects and text areas are 32 pixels tall with 6-pixel corners and 13-pixel text at every width. A copy field is one 32-pixel group with its button inside. |
| Segmented control | A 32-pixel track with the strong rule; each segment is 26 pixels with 4-pixel corners. |
| Checkbox | 16 pixels in the accent colour. |
| Chip | Status chips, kind tags and the version tag are 20 pixels with 4-pixel corners, 12 pixels at weight 500. |
| Table header | 36 pixels, 13 pixels at weight 400 in the muted ink, over one ink rule. |
| Card | The paper-2 fill, a 1-pixel rule and 6-pixel corners, with a faint drop shadow in the light theme and none in the dark. A danger card keeps its red rule. Empty states are cards. |
| Heading | Under the page head, a section title is 15.5 pixels and a card or empty-state title 14.5 pixels, both in the text face at weight 600. |

```yaml
  - id: UXR-029
    kind: behavior
    behavior: Every page draws each component kind in one standard size and shape whichever component family renders it — buttons at 32 or 28 pixels with 6-pixel corners and 13/500 text, 32-pixel fields, 26-pixel segments, 16-pixel checkboxes, 20-pixel chips, 36-pixel table headers, 6-pixel ruled cards and 15.5 or 14.5-pixel headings — in both themes and at every width.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: component-standard}
    acceptance:
      behavior: {id: UXR-029-B, description: "At 1440 pixels in the light theme Review, Home, its overview and storage views, Files, Trash and every settings screen show buttons, fields, segments, checkboxes, chips, table headers, cards and headings only in the standard sizes, corners and type, and every one of those kinds appears."}
      failure: {id: UXR-029-F, description: "At 390 pixels in the dark theme the same pages keep every component in the same standard; no field, button or heading changes size with the theme or the narrow screen."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-022, UXR-027, UXR-028]
```

## 15. Reading on the board

<a id="reading-board"></a>

Added December 3, 2026 (Backlog ARTSV-33). Reading used to be a dark stage with the artifact stretched across the whole preview. The owner asked for Reading to sit on the same whiteboard as Annotate, so the two modes look the same and differ only by the review layer.

- **One board, one implementation (UXR-030).** Reading and Annotate render the same `ReviewBoard`: the whiteboard grid, the document sheet centred on it, the width choice (Narrow, Original, Wide), Centered and Free view, zoom by the − and + buttons or Command/Control with the wheel (over the board or over the artifact), Fit width, Reset position, and the outline card (文件目錄, 文件大綱 since section 26) that lists the artifact's headings, marks the current one and scrolls to the one chosen. Switching modes keeps the same sheet, frame, width, zoom and position.
- **What only Annotate adds.** The context bar, the comment status card, the comment cards beside the document and the lines that connect them to their anchors. Reading shows none of them; its comments stay in the right drawer (C), where they were.
- **What stays.** The catalog drawer and T (the catalog lists artifacts; the outline card lists the open artifact's headings, so neither replaces the other), the comments and version drawers and C and V, every other shortcut, the Reading/Annotate choice, the Rendered/Source switch of a Markdown artifact (drawn on the sheet), and full screen (F), which still gives the whole stage to the artifact without the board.
- **Top spacing.** The top of the sheet keeps at least 24 pixels of visible board below the board controls (and below the context bar in Annotate, expanded or not); since section 26 the controls sit beside the sheet above 760 pixels, and the gap is then kept below the title bar (UXR-042). This holds after Centered, Fit width, zooming in and out, a free-view move upward (the move stops at the top edge), at 1440, 1920 and 2560 pixels and at 390 pixels.
- **Maximum display width.** Each width mode has a layout width (what the artifact lays out at) and a display cap (the widest the sheet looks after zoom). Zoom stops at the cap, Fit width returns to 100%, and past the cap the sheet stays centred while only the board around it grows. Neither the width choice nor Fit width can exceed a cap.

| Mode | Layout width | Zoom limit | Display cap | Reason |
|---|---|---|---|---|
| Narrow | 560 px | 150% | 840 px | A prose measure: about 65 to 75 characters of 14 to 16 pixel body text. Beyond 150% the type grows past 24 pixels, larger than desk reading needs, while the line length stays the same; a reader who wants a wider page chooses Original, which reflows rather than enlarges. 840 stays below Original's cap so the modes keep their order. |
| Original | 780 px | 133% | 1040 px | Report-sized artifacts (the plans, proposals and reports agents publish) without forcing paper dimensions on them; magnification is allowed up to the shared desktop cap. |
| Wide | 1040 px | 100% | 1040 px | Tables, code and dashboards laid out for a desktop. 1040 pixels is the widest sheet that stays inside the central field of view at desk distance on a large display (ARTSV-7.3); enlarging a wide layout only pushes its edges out of sight. Superseded by section 35 (UXR-051): Wide lays out at 1280 px with a 1280 px cap, and a custom width from 480 to 1600 px is its own cap. |

  On a window narrower than a mode's layout width, the sheet lays out at the available width less 48 pixels of board, and zoom may reach 200% there, since the display cap is not reached.
- **Narrow screens.** At 760 pixels and below the board controls wrap onto as many rows as they need, every control in view (section 20; until ARTSV-40 they were one row that scrolled sideways and cut off the last +), the outline card sits in a row above the sheet, and the page itself never scrolls sideways.
- **Colour.** The grid is the same translucent grey in light and dark and in every palette; the artifact's own colours are never changed, and the review frame keeps its light or dark sheet rule (UXR-021).

```yaml
  - id: UXR-030
    kind: behavior
    behavior: Reading sits on the same whiteboard board as Annotate, through one shared implementation, with the grid, a centred document sheet, width modes with per-mode display caps, zoom, pan, Fit width and the outline card, but without the review layer; the sheet keeps at least 24 pixels of board below the controls (below the title bar where the controls sit beside it, UXR-042), and drawers, shortcuts, full screen, the Markdown Rendered/Source switch and the Reading/Annotate choice are unchanged.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reading-board}
    acceptance:
      behavior: {id: UXR-030-B, description: "In Reading at 1440 pixels the board shows the grid, its controls and the outline card, which tracks and scrolls to sections, and no context, status card, comment cards or connections; links in the artifact act; at 1440, 1920 and 2560 pixels each width mode zoomed to its limit is 840, 1040 or 1280 pixels wide, centred, and at least 24 pixels below the controls, and Fit width returns it to 100%; zooming out, a free-view move, Control with the wheel and an expanded context in Annotate keep the gap; switching to Annotate keeps the frame, width and zoom and adds the context and status card, and switching back removes them; light, dark, Reader and Borderloop keep the grid."}
      failure: {id: UXR-030-F, description: "A 40-section document scrolls inside a sheet that stays within the board and its outline lists the last section; T, C and Escape still open and close the catalog and comments drawers; a Markdown artifact keeps its Rendered/Source switch on the sheet; full screen drops the board and returns to it; at 390 pixels the page does not scroll sideways, the sheet keeps its 24-pixel gap at Fit width and at the zoom limit, and Annotate is not offered (UXR-023), while at 700 pixels Annotate and back restores the reading board."}
    deployments: [local]
    status: verified
    depends_on: [UXR-012, UXR-014, UXR-015, UXR-023]
```

## 16. Review states

<a id="review-states"></a>

Added December 3, 2026 (Backlog ARTSV-34.2, web UI consistency audit items UI-01, UI-03, UI-08, UI-24, UI-25, UI-29 and UI-39). Review's states must say what is true; a state that names the wrong cause sends the owner to fix the wrong thing.

- **Whole-version comments are never lost (UXR-031).** Only a comment written on a passage can lose its place. A comment with no passage (Whole version, 整個版本, written from the panel or over the API with the page anchor) never shows "Location unavailable in this version" (這個版本裡找不到留言的位置); a passage comment whose text is not in the version still does.
- **An error is an error (UXR-031).** When reading the artifact or its version fails, the preview says Could not load this artifact (無法載入這個 Artifact), explains that the server returned an error, shows the server's message under it, and offers Try again (再試一次), which repeats the same read. Only a read the server answers with not found shows Review target unavailable. The error is shown once: no banner repeats the card.
- **Loading is not empty.** While the catalog loads, the catalog trigger shows no count and the bottom bar's position reads – instead of 0 / 0. The page title reads Loading… (載入中…) while an artifact's name is on its way and Review (審閱) when no artifact is open, never the product name. Loading shows the product mark from the top bar, the one loading sign the app uses (ARTSV-34 decision 9); the full-screen gate uses the same mark, names no particular page, and keeps the server's technical message apart from its explanation, with Try again as an outlined button.
- **Counts mean lists.** In version information only list sections (tags, files, versions, activity, changed files) show a count; fixed sets of fields (Artifact, Version, Linked source, Danger zone, Compare, a comparison) show none.
- **No expected failures on arrival.** On a local installation a browser with no session signs in before asking for one, so a first visit reads no 401; the CSRF cookie, issued and cleared with the session, tells the two cases apart. A browser that has a session asks for it as before.
- **Names over ids.** Version activity names the signed-in person (You, 你) and connected agents by name; anyone else keeps the exact id.
- **One filter order.** The comments filters read Open, Awaiting you, All, Resolved in both modes (Reading adds Sent), both open on Open, and switching modes keeps the chosen filter.

```yaml
  - id: UXR-031
    kind: behavior
    behavior: Review's states say what is true — a whole-version comment is never reported as lost while a passage comment whose text is gone is, a failed artifact or version read shows one error card with the server's message and a Try again that repeats the read, and only a not-found read says the review target is unavailable.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: review-states}
    acceptance:
      behavior: {id: UXR-031-B, description: "An API page-anchored comment and a whole-version comment written from the panel both read Whole version and never Location unavailable in this version, while a comment anchored to a passage the version lacks does."}
      failure: {id: UXR-031-F, description: "With the artifact read failing with HTTP 500 the preview shows Could not load this artifact as the only alert and no Review target unavailable; Try again after the failure clears opens the artifact; a missing version still shows Review target unavailable; a first local visit signs in without any response answering 401, and a reload reuses the session."}
    deployments: [local]
    status: implementing
    depends_on: [UXR-016, UXR-023]
```

## 17. Screen states

<a id="screen-states"></a>

Added December 3, 2026 (Backlog ARTSV-34.5, web UI consistency audit UI-02, UI-15 to UI-21). The audit found loading, empty, error and confirmation each drawn two to four ways, and the API keys screen showing a failed load and "No managed API keys" at once. Settings now use one set of state components (`apps/web/src/components/product.tsx`); Files, Trash and Review adopt it next.

- **One card per state.** Loading, empty, error and forbidden are the same left-aligned card from the component standard (section 14): a 14.5-pixel title, one sentence, an optional action. Loading carries the top bar's Artifact Server mark, not a letter tile (ARTSV-34 decision 9). The card announces itself: loading as a busy status, an error as an alert.
- **Exactly one state.** A screen shows one of loading, error, empty or its data. A failed load is an error with Try again (再試一次), never an empty list and never next to one; loading shows only before the first answer. A 403 reads as a permission state, not as a failure or as empty data.
- **Confirm only what cannot be undone.** Rotating or revoking an API key (rotation ends the old key at once), deactivating a member and making public links private ask in a centered dialog with Cancel (取消) and the action on the right, the action in the danger look when it removes access. Archiving and unarchiving a project act at once and show a notice at the bottom with Undo (復原), which reverses them (ARTSV-34 decision 5).
- **Form dialogs** (new project, issue API key, admit member) end with Cancel and the primary action on the right; a failed submission keeps the dialog open with what was entered and the error above the fields.
- **One list shape.** Projects, members and API keys are tables with the same header and rows (ARTSV-34 decision 6). Row actions are 28-pixel line buttons; one that removes access uses the danger text colour.
- **One primary per screen.** A bulk action such as Make N private appears only while something is selected, never as a standing disabled primary.
- **No eyebrows.** Section titles carry no label above or below them; what such a label said now lives in the description or is gone.

```yaml
  - id: UXR-032
    kind: behavior
    behavior: Settings screens draw loading, empty, error and forbidden as one shared card and show exactly one of them, a failed load never appearing as or beside an empty list; actions that cannot be undone confirm in a centered dialog with Cancel, reversible ones act at once with an Undo notice, and form dialogs keep Cancel and the entered values on failure.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: screen-states}
    acceptance:
      behavior: {id: UXR-032-B, description: "With the API key list failing, API keys shows one error card with Try again and no empty state, and Try again after the failure clears shows the keys as a table; rotating and revoking each ask in a centered dialog whose Cancel leaves the key active and unrotated, while confirming rotation shows the new secret and marks the old key Revoked and confirming revocation marks the key Revoked; archiving a project asks nothing and its Undo notice unarchives it."}
      failure: {id: UXR-032-F, description: "With members and public links failing to load, each screen shows only its error card, never an empty table or No public links; a refused member admission keeps the dialog open with the entered name and shows the error; Make N private is absent until a public link is selected."}
    deployments: [local]
    status: verified
    depends_on: [UXR-029, ADM-002, ADM-003, ADM-004, ADM-005, ADM-006]
```

## 18. Files, Trash and Linked folders

<a id="files-trash-linked"></a>

Added December 3, 2026 (Backlog ARTSV-34.3, web UI consistency audit batch B2: UI-04, UI-08, UI-14, UI-15, UI-19, UI-20, UI-28, UI-35, UI-36, UI-38, UI-43). Files, Trash, Linked folders and the projects page adopt the screen states of section 17, and their lists follow the same quiet rules as the settings tables.

- **An empty project is not a filter miss (UI-04).** Choosing a project scopes the list; it is not a filter. A project with no files reads 還沒有檔案 (No files yet) and offers no Clear filters. Clear filters (清除篩選) appears only while a folder, kind, tag, linked state, date, search or Archived only narrows the list, and clearing keeps the project, the sort and whether archived files show.
- **Loading shows no numbers (UI-08).** While the file list loads, the All tab shows no count, so nothing reads as zero files.
- **One state at a time (UI-19, UI-20).** Files, Trash, Linked folders (its list of folders and the chosen folder's file list) and the projects page draw loading, empty and error as the shared cards of section 17. A failed read is one error card with Try again (再試一次), never an empty state beside it; a refresh that fails after a linked folder's file list is shown keeps the list and says why.
- **The sort names its direction (UI-35).** The sort menu lists each order both ways, for example 最近更新：新到舊 (Last updated, newest first) or 名稱：A 到 Z (Name, A to Z). There is no separate Ascending or Descending button.
- **Dates in the interface language (UI-36).** The two date filters are typed as YYYY-MM-DD with the placeholder 年-月-日 (YYYY-MM-DD in English) beside a calendar button that opens the browser's picker. The browser's own date field, which formats by the browser's locale (mm/dd/yyyy in an English browser), is never shown.
- **Quiet rows (UI-43).** A file that is not linked shows a dash in the Linked column, named Not linked (沒有連結) for assistive technology, instead of repeating the words on every row. File names underline only on hover or focus. Table times are absolute and show the full date and time on hover (ARTSV-34 decision 3), in Files and in Trash.
- **Who trashed it (UI-28).** Trash's Trashed by (操作者) column shows the display name the trash list returns with each item (`trashedByName`, UXR-037), so every reader, administrator or not, sees the same name. A principal the server cannot name reads 未知成員 (Unknown member); a raw principal ID is never shown. Until December 3, 2026 (ARTSV-41) the page looked names up itself and a member who was not an administrator saw other members as Unknown member.
- **Purge looks dangerous.** Purge (永久刪除) cannot be undone, so its typed confirmation ends with the danger button.
- **Linked folders uses the shared controls (UI-14, UI-15).** The Pending / All / Skipped choice is the shared segmented control (section 14). Link a folder (連結資料夾) is the page's one filled button; Capture all pending is a line button and Capture N selected appears only once something is selected.
- **Location reads like its neighbours (UI-38).** In version info's Details, the Location section has the same header and inset as Artifact, Version and the other sections.

```yaml
  - id: UXR-034
    kind: behavior
    behavior: Files, Trash and Linked folders show one shared loading, empty or error card at a time, an empty project reads as no files rather than a filter miss, loading shows no counts, the sort names its direction, date filters read in the interface language, rows stay quiet, Trash names who trashed an item, Linked folders uses the shared segmented control and one filled button, and the Details Location section keeps the section inset.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: files-trash-linked}
    acceptance:
      behavior: {id: UXR-034-B, description: "In Traditional Chinese an empty project's Files reads 還沒有檔案 with no Clear filters; while the list loads the All tab shows no count; the sort menu offers 最近更新：新到舊 and 名稱：A 到 Z / Z 到 A with no Descending button; the date filter shows 年-月-日 and no browser date field; an unlinked row shows a dash named 沒有連結, the name underlines only on hover and the time names the full instant on hover; Trash shows the reader's display name for an item they trashed and 未知成員 for an unknown principal, never the ID; Purge confirms with the danger button; Linked folders' filter is the shared segmented control, Link a folder is the only filled button and Capture N selected appears only after a selection; the Location section's heading has the same inset as the Artifact section's."}
      failure: {id: UXR-034-F, description: "With the file list, the trash list, the linked folder list and one linked folder's file list each failing, the screen shows exactly one error card with Try again and no empty state, the All tab shows no count, and Try again after the failure clears shows the data or the empty state; at 390 pixels Files, Trash and Linked folders do not scroll sideways in either theme."}
    deployments: [local]
    status: verified
    depends_on: [UXR-029, UXR-032, FOV-004, LFD-004]
```

**Trash names its actor (UXR-037).** Added December 3, 2026 (Backlog ARTSV-41). Every trash item carries `trashedByName` beside `trashedBy`, the same over HTTP, MCP (`trash_list`) and the CLI (`trash ls` prints the HTTP response). The server resolves it once per page from the installation's own directory:

- a member, including a member acting through an API key bound to them, by the member's display name;
- a service API key by the key's name, and never by its token, prefix or any other part of its secret;
- a principal the deployment defines itself by that principal's fixed name (the local API token reads `Local`, as it does in the dashboard activity trail);
- anything else, or an item with no recorded actor, as `null`.

```yaml
  - id: UXR-037
    kind: behavior
    behavior: Every trash item returns the display name of the principal that trashed it to every reader that may list the trash, over HTTP, MCP and CLI, naming a member by display name and a service API key by its name without any part of its secret, and the web Trash page shows that name or Unknown member.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: files-trash-linked}
    acceptance:
      behavior: {id: UXR-037-B, description: "A member who is not an administrator lists the trash and sees another member's display name for that member's item, a service key's name for its artifact and folder, Local for the local token and the administrator's name for the administrator's item; trash_list and trash ls return the same page."}
      failure: {id: UXR-037-F, description: "An item whose actor matches no member, key or deployment principal returns trashedByName null with its principal ID unchanged; neither the HTTP nor the MCP trash list contains the key's token, its prefix, its secret or the as_key_ marker."}
    deployments: [local]
    status: verified
    depends_on: [TRS-004, UXR-034]
```

## 19. Artifact unavailable page

<a id="unavailable-page"></a>

Added December 3, 2026 (Backlog ARTSV-34.7, audit UI-06). A browser that opened an artifact's stable link (`/artifacts/<id>`) without public access was shown the raw JSON error (`CONTENT_NOT_PUBLIC`). The owner asked for a page instead, with the English copy recorded here alongside the Chinese.

- **Who gets the page (UXR-033).** Only a top-level browser navigation: the request accepts `text/html` and, when the browser sends Fetch Metadata, `Sec-Fetch-Dest` is `document` and `Sec-Fetch-Mode` is `navigate`. Fetch, frame, API, CLI and MCP clients keep the JSON error and its code. The status does not change: 401 for a private artifact, 404 for an unknown one (the stable link has always told these apart by status; the page does not narrow that, and it adds nothing to it).
- **One page for both.** A private and an unknown artifact receive the same document, byte for byte apart from the requested ID in the Sign in and open link. The page never names the artifact, its project, version or content token, and carries no credential.
- **Self-contained.** The server renders static HTML with inline CSS and no script, font, image or other request; its Content-Security-Policy allows only inline styles. It is `private, no-store` and `noindex`.
- **Look.** The Reader palette (paper, sheet card with a 1-pixel rule and 6-pixel corners, Baltic accent), the page-title face at 22 pixels, body text at 14.5 and a 32-pixel primary button; dark colours follow `prefers-color-scheme`. At 390 pixels it does not scroll sideways.
- **Language.** The highest-ranked Chinese (`zh-*`) or English range in `Accept-Language` chooses the copy; anything else is English.
- **Actions.** Sign in and open (登入並開啟) opens the artifact's Review (`/review?artifact=<id>`): in private-team mode through the existing login with that Review as the return path; in local-owner mode Review establishes the owner session itself. Go to home opens `/`.

| | 中文 | English |
|---|---|---|
| Title | 這個 Artifact 不公開 | This artifact isn't public |
| Body | 只有專案成員可以開啟。登入後會帶你到它的審閱頁；如果還是看不到，請向擁有者要求存取權。 | Only project members can open it. Sign in to open it in Review. If you still can't see it, ask the owner for access. |
| Primary | 登入並開啟 | Sign in and open |
| Secondary | 回到首頁 | Go to home |

The copy sends people to Review rather than asking them to reopen the link (copy revised in PR review, December 3, 2026). Since December 3, 2026 (ARTSV-39) a browser that carries a valid application session for a reader of the artifact never sees this page: the stable link sends it straight to Review (section 21, UXR-036).

```yaml
  - id: UXR-033
    kind: behavior
    behavior: A browser navigation to an artifact's stable link that it cannot read gets a self-contained Reader-styled page in Chinese or English, with the original status and with Sign in and open and Go to home actions, while API clients keep the JSON error; a private and an unknown artifact get the same page.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: unavailable-page}
    acceptance:
      behavior: {id: UXR-033-B, description: "A document navigation to a private artifact's stable link returns 401 text/html in Chinese for zh-TW and English for en-US, ranked by quality, English otherwise; Sign in and open goes to the artifact's Review, through /auth/login with that return path in private-team mode; a public artifact still redirects."}
      failure: {id: UXR-033-F, description: "No Accept header, JSON, any, fetch-mode, iframe and text/html;q=0 requests keep the 401 CONTENT_NOT_PUBLIC JSON and an unknown ID keeps 404 ARTIFACT_NOT_FOUND; the page holds no artifact name, version, content token, project or credential and loads nothing; an unknown ID returns 404 with the same page; a hostile ID is escaped."}
    deployments: [local]
    status: verified
    depends_on: [AUTH-003, UXR-029]
```

## 20. Consistency cleanup

<a id="consistency-cleanup"></a>

Added December 4, 2026 (Backlog ARTSV-40, web UI consistency audit UI-44 and UI-45, and items left after ARTSV-34).

- **The standard belongs to no palette (UXR-035, UI-44).** The component standard of section 14 used to live in the Reader palette's file under `:root.theme-reader`, so Borderloop drew buttons, fields and checkboxes in its own sizes. It now lives with the components (`apps/web/src/review/styles/component-standard.css`) and applies in every palette, including icon buttons and fields, which take 6-pixel corners whatever a palette's radius token says; a palette file holds colours and faces only. Reader renders exactly as before, and Borderloop's board keeps the Reader board's geometry: the same control heights, rows, corners and type, the same sheet and the same grid (only text widths differ, by face).
- **Styles by page (UI-45).** `review.css` is split into the shared shell and one file per page (Review, Files, Home, Projects, Settings), loaded in that order before the standard; every computed style on every page stays the same.
- **Board controls on a phone (UXR-035).** At 760 pixels and below the board controls wrap onto a second row instead of scrolling sideways, so the last controls (+, Fit width, Reset position) are never cut off; on a touch screen, where controls are 44 pixels, the wrapped controls still leave the document at least half of the board's height.
- **One set of state cards everywhere.** Home's Activity, Overview, Storage and the project file list draw loading, empty and error with the shared state cards of section 17; the older aliases for those cards are gone.
- **Archived files on the projects page.** The projects page's file list has 「顯示已歸檔」 and, while it is on, 「只看已歸檔」, kept in the address as `archived=include` or `archived=only`; archived rows carry the 「已歸檔」 mark and the selection bar offers 解除歸檔 when every selected row is archived (archive-spec section 10, ARV-008).

```yaml
  - id: UXR-035
    kind: behavior
    behavior: The component standard applies in every palette rather than only in Reader, so Borderloop draws the same control sizes while its board keeps the Reader board's geometry, and on narrow screens the board controls wrap so every control stays in view without a sideways scroll.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: consistency-cleanup}
    acceptance:
      behavior: {id: UXR-035-B, description: "At 390 pixels in Reading every board control, the last + included, lies inside the controls row and the window, the row does not scroll sideways and + zooms; Borderloop's board has the same control heights, rows, corners and type, sheet and grid as Reader's at 390 and 1440 pixels; and Borderloop's Files draws its buttons, fields and checkboxes in the same standard sizes and corners as Reader's."}
      failure: {id: UXR-035-F, description: "On a 360-pixel touch screen in Chinese, with 44-pixel controls, the board controls wrap onto more than one row with none cut off or hidden behind a scroll, the page does not scroll sideways, the document keeps at least half of the board's height, and 縮放 + zooms."}
    deployments: [local]
    status: verified
    depends_on: [UXR-029, UXR-030]
```

## 21. Signed-in stable links open Review

<a id="stable-link-review"></a>

Added December 3, 2026 (Backlog ARTSV-39, from ARTSV-34.7). A signed-in member who opened a private artifact's stable link (`/artifacts/<id>`) was shown the unavailable page of section 19 and had to press Sign in and open even though they were already signed in.

- **Who is sent to Review (UXR-036).** Only the requests that would otherwise get the unavailable page: a top-level browser navigation, decided exactly as in section 19, to a stable link that is not public. If that request carries a valid application session cookie whose reader may open the artifact, the answer is `302` to `/review?artifact=<id>`, `private, no-store`, varying on `Cookie`.
- **The session is the only identity.** The reader comes from the application session cookie alone. A bearer header, a query parameter, the path or the hostname never names a reader here. A missing, malformed, unknown, expired or revoked session, a session under another cookie name, and a reader the artifact refuses all fall back to section 19 unchanged.
- **Nothing new is disclosed.** A signed-in reader opening an unknown or trashed artifact gets the same 404 page a signed-out browser gets; the redirect happens only for an artifact the reader could already open in Review.
- **Everything else is unchanged.** Fetch, frame, JSON, any and no-Accept requests keep the JSON error and its status even when they carry a valid session, and a public artifact still redirects to its immutable version.

```yaml
  - id: UXR-036
    kind: behavior
    behavior: A browser navigation to a non-public artifact's stable link that carries a valid application session for a reader of the artifact is redirected to the artifact's Review, while every other request keeps the unavailable page or JSON error and its status.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: stable-link-review}
    acceptance:
      behavior: {id: UXR-036-B, description: "A document navigation with a valid session to a private artifact's stable link answers 302 to /review?artifact=<id>, private and no-store, varying on Cookie, also without Fetch Metadata; the same link without the session keeps the 401 page; a public artifact still redirects to its version."}
      failure: {id: UXR-036-F, description: "A forged, short, renamed or revoked session cookie, a bearer token and query parameters keep the 401 page byte for byte; a signed-in reader gets the signed-out 404 page for an unknown and a trashed artifact; fetch, iframe, JSON, any and no-Accept requests with a valid session keep the 401 CONTENT_NOT_PUBLIC JSON."}
    deployments: [local]
    status: verified
    depends_on: [UXR-033, AUTH-003]
```

## 23. Folder archive on the Files page

<a id="folder-archive-files"></a>

Added December 4, 2026 (Backlog ARTSV-42, from ARTSV-18.6). The owner decided on December 2, 2026 that files and folders can both be archived, but a whole folder could only be archived over HTTP, MCP and the CLI. Files now offers it in the folder tree. This is a web entry point to the existing folder archive and unarchive operations (archive-spec.md §4.2, ARV-003); it adds no server behavior.

- **Where (UXR-039).** Each folder row in Files' folder tree ends in a folder menu (資料夾「名稱」的操作, Actions for folder name). An active folder's menu offers 歸檔資料夾 (Archive folder); an archived folder's offers 解除歸檔 (Unarchive folder). Archived folders are listed in the tree only while 顯示已歸檔 is on, and then carry the 已歸檔 mark, as archived rows do.
- **Who sees it.** Only a reader who may manage artifacts (a direct human member, or a key holding the manage-any-artifact capability; archive-spec.md §7), on a deployment whose session reports the archive capability, in a project that is not archived. Anyone else sees the tree without folder menus.
- **Acts at once, with Undo.** Archive and unarchive need no confirmation, because each is undone by the other (section 17). The bottom notice names the folder and offers 復原 (Undo), which runs the reverse operation; the list and the tree read again after each.
- **Refusals in plain words.** A refused operation changes nothing, offers no Undo, and the bottom notice says why, chosen by the server's error code:

| Code | 中文 | English |
|---|---|---|
| `DISPATCH_HELD` | 這個資料夾裡有檔案的留言正在派工給 Agent。等派工完成或標為失敗後再歸檔。 | An agent is working on comments in this folder. Archive it once the dispatch finishes or is marked failed. |
| `ARCHIVE_TOO_LARGE` | 這個資料夾裡超過 10,000 個檔案，無法一次歸檔。請改為逐一歸檔它的子資料夾。 | This folder holds more than 10,000 files, too many to archive at once. Archive its subfolders one at a time. |
| `FOLDER_ARCHIVED` | 上層資料夾已歸檔，請改為解除上層資料夾的歸檔。 | A folder above this one is archived. Unarchive that folder instead. |
| `PROJECT_ARCHIVED` | 這個專案已歸檔，請先解除專案的歸檔。 | Its project is archived. Unarchive the project first. |
| `FOLDER_REVISION_CONFLICT` | 資料夾剛剛有變更，請重新載入後再試一次。 | The folder changed a moment ago. Reload and try again. |
| `FOLDER_NOT_FOUND` | 這個資料夾已不存在。 | This folder no longer exists. |

Any other failure uses the shared server error text.

```yaml
  - id: UXR-039
    kind: behavior
    behavior: Files' folder tree lets a reader who may manage artifacts archive or unarchive a folder with its contents from the folder's menu, acting at once with an Undo notice that runs the reverse, explaining each refusal in plain Chinese or English, and offering no folder menu without management or without the archive capability.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: folder-archive-files}
    acceptance:
      behavior: {id: UXR-039-B, description: "Archive folder removes the folder and its files from the default lists and the server marks it archived; the notice's Undo unarchives it; with Show archived the folder is listed marked Archived and Unarchive folder clears the mark, its Undo archiving it again; in Traditional Chinese the menu reads 歸檔資料夾 and 解除歸檔 and the notice offers 復原, at 1440 and 390 pixels without a sideways scroll."}
      failure: {id: UXR-039-F, description: "Archiving a folder with a dispatch-held file and a folder of more than 10,000 files, and unarchiving a folder below an archived folder, each show their plain-language reason in English and Chinese with no Undo and leave the folder unchanged on the server; a reader without artifact management and a deployment without the archive capability see no folder menu; at 390 pixels nothing scrolls sideways."}
    deployments: [local]
    status: verified
    depends_on: [ARV-003, ARV-008, UXR-032, UXR-034]
```

## 24. One of each on the board

<a id="board-dedupe"></a>

Added December 4, 2026 (Backlog ARTSV-11.6). In Annotate the same facts appeared two or three times: the file name above the document and again in the bottom bar, Send to agent in the title bar and again under the comments, and the open-comment count on the Comments button, in the status card and again under the comments. The owner kept the board's four areas where they are (the board controls, the outline card, the comment status card and the comments panel on the right) and asked on November 30, 2026 for each remaining thing to appear once. This changes Annotate only; Reading, full screen and the phone layout are as before, and the site top bar is outside it (ARTSV-11.2). The board keeps the reader's palette.

- **Two bars above the document (UXR-040).** In Annotate the document has exactly two bars above it: the title bar (catalog, name, version, Info, the Reading/Annotate/Compare choice, Share, Comments, Send to agent, More) and the board controls. The separate context bar is gone: its toggle is the first board control, shown as ▸ 脈絡 (▸ Context) and named 展開脈絡 / 收合脈絡 (Expand context / Collapse context) for assistive technology. The file name is not shown until the context is expanded (it also stays in the version drawer's Files tab). Expanded, the file and its facts, the publisher and reviewers, and the version history appear between the board controls and the board, and at 760 pixels and below they take the cards' place as before (UXR-013). Top spacing (section 15) is measured from the board controls, or from the expanded context. Section 26 makes the board controls the first card of the left column above 760 pixels, so on a wide screen only the title bar is above the document (UXR-042).
- **No bottom bar in Annotate.** The bar with Previous, Next, the position, the file name and size (and, before section 34, the shortcut hints) is not shown in Annotate, and the page gives its row to the board. The ← → (K J) shortcuts still step through the catalog, and Reload moves into More (⋯) as 重新載入 (Reload). Reading keeps the bottom bar.
- **One Send to agent.** In Annotate the only visible Send to agent is the title bar's. It is the comments panel's dispatch control (main button and the menu for another agent or a note), shown in the title bar, so it sends exactly what the panel would: every open comment not already dispatched. Under the comments the panel keeps one row: 沒有可交給 Agent 的留言 (No comments to send to an agent) or 有未解決的留言可以交給 Agent (Open comments are ready to send to an agent), and 全部標為已解決 (Resolve all open threads). Section 25 replaces the disabled send with Connect agent when no agent is connected and adds a third footer state (UXR-041). Where no title bar is shown (full screen), the control stays in that row. A reader who cannot comment sees no Send to agent in Annotate.
- **Counted once.** In Annotate the comment counts appear only in the comment status card while it is visible (section 25 restores the Comments button's count when it is not) (未解決, 待你確認, 已派工, 已解決). The Comments button keeps its label and C shortcut without a number, the 待你確認 filter has no count, and the "N ready to send · N open · N awaiting you" line is gone. Reading keeps its counts. One number is an exception by design: 全部標為已解決（N） (Resolve all open threads (N), section 28) is an action count, how many threads that press will change, not a status count, so it stays on the button (section 29). The send position's waiting control carries no count (UXR-045).
- **Mode choice.** In Annotate the title bar's mode group offered 閱讀 / 標註 / 比較 (Reading / Annotate / Compare); section 25 moves Compare beside the version chip (UXR-041). Compare opens the version drawer on its Compare tab, or on Versions when no comparison has been chosen yet, and is unavailable while the artifact has one version. Annotate is the board in this application (UXR-023), so there is no separate annotate or interact toggle to move into More; Escape still toggles Reading and Annotate.
- **One-line agent row.** At the top of the comments panel the agent presence is one line: the presence summary (section 25 removed the dot that led it) (for example 沒有已連線的 Agent), and, when no agent is connected and the reader can comment, 連接 Agent (Connect agent) at its end.
- **What does not change.** The outline card, the status card, the comments panel and the board controls keep their places; the narrow-screen drawers and scrim, the anchor connections, zoom and the 1040-pixel display cap (section 15) are unchanged.

```yaml
  - id: UXR-040
    kind: behavior
    behavior: In Annotate the document has only the title bar and the board controls above it (only the title bar on wide screens, where the controls lead the cards column, UXR-042) and no bottom bar; the context toggle is a board control and the file name shows only with the context expanded; Send to agent is visible once, in the title bar, sending the comments panel's open undispatched comments, while the panel's footer reads whether anything can be sent and offers Resolve all; comment counts appear only in the status card while it is visible; the mode group offers Reading and Annotate, with Compare beside the version chip (UXR-041); and the agent presence and Connect agent share one line, with Reading, the four board areas, narrow drawers, connections, zoom and width caps unchanged.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-dedupe}
    acceptance:
      behavior: {id: UXR-040-B, description: "In Annotate at 1440 pixels the only bar above the sheet is the title bar, the board controls leading the cards column beside it (UXR-042), and there is no bottom bar; the file name is not visible until ▸ Context expands it and is hidden again on collapse; exactly one visible Send to agent exists, in the title bar, and it dispatches the open comments to a connected agent; the comments footer reads that comments can be sent and then, after sending, that none can; the open count appears once, in the status card, with no number on the Comments button or the Awaiting you filter; the mode group shows Reading and Annotate; the agent row is one line with Connect agent when none is connected; in Traditional Chinese the toggle reads 脈絡 and the footer 沒有可交給 Agent 的留言 and 全部標為已解決."}
      failure: {id: UXR-040-F, description: "Switching back to Reading restores the bottom bar, the counted Comments button and the title bar's own Send to agent, with no Compare in the mode group; at 700 pixels in Annotate the comments drawer still opens over the scrim from the Comments button and closes from the scrim, the controls wrap with Context first, an expanded context replaces the cards, and the page does not scroll sideways; with no agent connected the title bar offers Connect agent and no send control appears in the title bar or the panel (UXR-041); a single version offers no Compare."}
    deployments: [local]
    status: verified
    depends_on: [UXR-012, UXR-013, UXR-023, UXR-030]
```

## 25. Board critique fixes

<a id="board-critique"></a>

Added December 4, 2026 (Backlog ARTSV-43). A design critique of the board after section 24 scored it 24 of 40: with no agent connected the one Send to agent was disabled with its reason hidden while the footer still said comments were ready; at 760 pixels and below the status card cut off two of its four counts, and an expanded context hid the only count; Compare sat in the mode group although it opens a drawer; leaving the bottom bar took the catalog position and its step buttons with it; and several board controls were drawn off the component standard. The owner decided on December 4, 2026 that with no agent connected the title bar offers 連接 Agent instead. This section changes Annotate only; Reading keeps its bottom bar, counts and Send to agent.

- **Connect agent in the send position (UXR-041).** In Annotate, when the agent list has loaded and no agent is connected, the title bar's send position shows 連接 Agent (Connect agent), which opens the same agent connection settings as the agent row's 連接 Agent link. Once an agent is connected the position is Send to agent again. Where no title bar is shown (full screen) the same choice sits in the comments footer. Section 37 narrows this to no agent registered: a registered agent that is offline still takes a send through its inbox (UXR-053).
- **Three footer states.** The comments footer reads 沒有可交給 Agent 的留言 (No comments to send to an agent) when nothing open is left to send, 有未解決的留言可以交給 Agent (Open comments are ready to send to an agent) when something can be sent to a connected agent, and 有未解決的留言，但沒有已連線的 Agent (Open comments are waiting, but no agent is connected) when something could be sent but no agent is connected.
- **Disabled sends say why.** Every disabled send control, including the menu beside it, carries its reason as a hover title and as its accessible description, whether or not the reason is also printed beside it.
- **Four counts on narrow screens.** At 760 pixels and below the status card lays its counts out as one row of four, number first, so 未解決, 待你確認, 已派工 and 已解決 are all visible without scrolling. Whenever the status card is not visible (closed, or replaced by an expanded context on a narrow screen) the Comments button shows the open count again.
- **Compare by the version.** Compare is no longer in the mode group, which offers only 閱讀 / 標註 and marks only the mode as pressed. In Annotate a 比較 (Compare) button follows the version chip and opens the version drawer on Compare, or on Versions before a comparison is chosen; with a single version it is not shown at all.
- **Catalog stepping in the title bar.** In Annotate, after the catalog button, ‹ n/N › steps to the previous or next artifact in the catalog exactly as ← → and K J do; the buttons' titles name those keys (上一個 Artifact（← 或 K）). Reading keeps the bottom bar's Previous, position and Next and shows no second set.
- **Board controls on the standard.** 置中 / 自由視角 (Centered / Free view) is one segmented control named 文件位置 (Document position). The width menu reads 窄版寬度 560px, 原始寬度 780px and 寬版寬度 1040px (Narrow 560px, Original 780px, Wide 1040px; 1280px since section 35), without a middle dot. The agent row has no decorative dot. A comment card's own actions start at the card's start edge with 標為已解決 first, like the composer's 送出留言, and the hover-only send follows it.
- **Local author in the reader's language.** Comments written with the installation's local token show 本機 as their author in Traditional Chinese and Local in English, in the card, the replies and the context's reviewers.
- **Resolve all can be undone.** 全部標為已解決 tries every thread in the status card's Open row (section 28 narrowed it from every open thread, so threads an agent holds or that await confirmation are left alone, UXR-044), then shows a notice that counts what it resolved with 復原 (Undo) for eight seconds; Undo reopens exactly those threads. If some could not be resolved the notice says how many (已將 1 則標為已解決，1 則沒有成功，請再試一次。) and they stay open; if none could, it says that instead.

```yaml
  - id: UXR-041
    kind: behavior
    behavior: In Annotate, with no agent connected (no agent registered, since UXR-053) the title bar's send position is Connect agent and the comments footer distinguishes nothing to send, ready to send, and waiting without a connected agent; every disabled send explains itself by title and accessible description; at 760 pixels and below the status card shows all four counts without scrolling and the Comments button counts whenever the status card is not visible; Compare sits beside the version chip and is absent with one version, leaving the mode group to Reading and Annotate; the title bar steps through the catalog with ‹ n/N › named with its keys; the board view choice is segmented, widths read without a middle dot, the agent row has no dot, card actions align, the local token's author reads 本機 in Traditional Chinese; and Resolve all offers Undo and reports how many threads it could not resolve.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique}
    acceptance:
      behavior: {id: UXR-041-B, description: "In Annotate with no agent the title bar shows Connect agent linking to the agent settings and no send button, and the footer reads Open comments are waiting, but no agent is connected; after an agent connects the title bar shows Send to that agent and the footer reads Open comments are ready to send to an agent; the mode group is Reading and Annotate with pressed only on Annotate and a single version shows no Compare; ‹ 1/2 › steps to the next artifact and back with K, its titles naming ← or K and → or J; the view control is segmented and the width options read Original 780px; the comment author reads Local; Resolve all resolves both threads with an Undo that reopens both; in Traditional Chinese the footer, 本機, 置中 / 自由視角, 原始寬度 780px and the step title read as specified."}
      failure: {id: UXR-041-F, description: "At 700 by 900 pixels all four status counts lie inside the card with nothing to scroll and no sideways page scroll; the Comments button shows the open count when the context is expanded or the status card is closed and drops it when the card returns; when one thread's update fails Resolve all resolves the other and reports Resolved 1; 1 could not be resolved, leaving one open; with nothing left to send the disabled Send to agent and its menu carry Nothing open to send. as title and accessible description; with two versions Compare follows the version chip and opens the version drawer; Reading shows its bottom bar and no title-bar stepper or Compare."}
    deployments: [local]
    status: verified
    depends_on: [UXR-016, UXR-040]
```

## 26. Board critique, second round

<a id="board-critique-round2"></a>

Added December 4, 2026 (Backlog ARTSV-44). A second design critique after section 25 scored the board 26 of 40. With one or two comments the comments column stretched each card to fill its height; the board had two things called 目錄 (the catalog drawer and the outline card) and the catalog was counted twice beside ‹ 1/2 ›; the status card's counts were a list that took a Tab stop but did nothing, while the comments panel had its own filter row with no Dispatched filter; the board's frame above the sheet was about 184 pixels tall on a wide screen; card close buttons were 32-pixel bordered boxes; and the width choice was a native select whose accessible name always read 原始 (Original). The owner decided on December 4, 2026 to fix the two P1 and three P2 findings and to make the status card the comments' filter. This section changes Annotate's board; Reading keeps its comments filter row and counts.

- **Cards keep their height (UXR-042).** The comments column lays its cards out from the top: a card is as tall as its content, and any spare height stays below the last card.
- **Outline, not a second catalog.** The headings card is 文件大綱 (Outline), in its heading, its navigation name and its close and reopen buttons; 目錄 names only the catalog. In Annotate, where ‹ n/N › already gives the catalog's position and size, the catalog button shows no count; Reading keeps the count on its catalog button.
- **The status card filters the comments.** Its four rows, 未解決, 待你確認, 已派工 and 已解決 (Open, Awaiting confirmation, Dispatched, Resolved), are buttons marked pressed when chosen. Choosing one shows only those threads in the comments panel (Dispatched shows the threads an agent dispatch currently holds), and choosing the pressed one again shows every thread. The board opens on Open, as the panel's filter row did, or on every thread for a linked thread. The comments panel in Annotate has no filter row of its own. Where the card cannot be seen (closed, out of view behind an expanded context on a narrow screen, or covered by the comments drawer at 760 pixels and below) the panel's top reads 篩選：未解決 (Showing: Open) with 清除 (Clear). On a narrow screen choosing a status also opens the comments drawer.
- **A lower frame.** Zoom −, the percentage and +, 符合寬度 (Fit width) and 重設位置 (Reset position) move into one 縮放 (Zoom) menu whose button shows the percentage. Above 760 pixels the board controls are the first card of the left column instead of a full-width row, so only the title bar sits above the sheet and the sheet's top moves up by at least 32 pixels (from about 84 to about 34 pixels under the title bar at 1600 by 1000) while keeping the 24-pixel board rule; an expanded context sits above the sheet in its column. At 760 pixels and below the controls are a wrapping row above the cards, as before. A card's close is a 24-pixel icon without a border. At 760 pixels and below the title bar's version chip, 比較 (Compare) and 資訊 (Info) move into More (⋯) as 版本 2（目前版本）, 比較 and 資訊.
- **Document width.** The width choice is a menu on the shared popover, named 文件寬度 (Document width), whose button shows the current choice (also its accessible description) and whose options read 窄版寬度 560px, 原始寬度 780px and 寬版寬度 1040px (Narrow 560px, Original 780px, Wide 1040px; Wide is 1280px and a custom width slider follows them since section 35).

```yaml
  - id: UXR-042
    kind: behavior
    behavior: In Annotate the comment cards keep their own height at the top of the comments column; the headings card is the Outline (文件大綱) and the catalog button shows no count beside ‹ n/N ›; the status card's four counts are buttons that filter the comments panel, pressed again to show every thread, the panel has no filter row of its own, and where the card is closed or out of view the panel names the filter with Clear; zoom, Fit width and Reset position share one zoom menu and the width choice is a menu named Document width (文件寬度), both on the shared popover; a card's close is a borderless 24px icon; above 760 pixels the board controls lead the cards column so the sheet starts under the title bar within the 24-pixel board rule; and at 760 pixels and below the version chip, Compare and Info move into More, with Reading keeping its filter row and counts.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round2}
    acceptance:
      behavior: {id: UXR-042-B, description: "At 1600 by 1000 pixels with one comment its card is less than half the comments column's height; the headings card reads Outline and no Document outline remains, and with ‹ 1/2 › the catalog button has no number while Reading shows 2; the card close is 24 by 24 pixels with no border; the status card has four buttons with Open pressed and the panel has no filter row; after Send to agent and a new comment, Dispatched shows only the sent thread, Resolved only the resolved one, and pressing Resolved again shows both with nothing pressed; the zoom menu's + reads 110%, the trigger is named Zoom 110%, and Fit width returns 100%; the board view has no combobox, Document width describes Original 780px, offers Narrow 560px, Original 780px and Wide 1280px, and Wide widens the sheet; no control row sits above the sheet, which starts 24 to 52 pixels under the title bar (84 before) and keeps 24 after zooming out; in Traditional Chinese the outline is 文件大綱, the width menu 文件寬度 describing 原始寬度 780px, the statuses 未解決, 待你確認, 已派工 and 已解決, and the zoom trigger 縮放 with its percentage."}
      failure: {id: UXR-042-F, description: "With the status card closed on a wide screen the comments read Showing: Open and Clear shows every thread; at 700 by 900 pixels pressing Open on the card opens the comments drawer naming the filter, Clear removes it, and with the context expanded and the cards hidden the drawer still names the filter; the title bar's version chip, Compare and Info are hidden and More offers Version 2 (Current version), Compare, which opens the version drawer, and Info; the zoom menu's + is in view and the page does not scroll sideways; back at 1600 pixels More drops those entries and the title bar shows them; Reading keeps the comments panel's own filter row and shows no status-card filters."}
    deployments: [local]
    status: verified
    depends_on: [UXR-030, UXR-040, UXR-041]
```

## 27. Board critique, third round

<a id="board-critique-round3"></a>

Added December 4, 2026 (Backlog ARTSV-45). A third design critique after section 26 scored the board 27 of 40. The status card's rows looked exclusive but were not: 已派工 (Dispatched) threads were also counted under 未解決 (Open), so two sent comments read 2, 0, 2, 0 for two threads, and the only way back to every thread was to press the chosen row again. The chosen row was marked by a 2-pixel accent stripe on its left edge, which DESIGN.md forbids. Every comment card kept about 50 pixels of hidden space for its reply button and its hover-only send. At 760 pixels and below the outline card cut its second heading in half and the frame above the sheet took about a third of the window. With no agent connected the comments panel repeated the title bar's 連接 Agent (Connect agent), and the panel footer let 全部標為已解決 (Resolve all open threads) drop to a second line. The owner decided on December 4, 2026 to fix all five issues and to make the status rows exclusive with an All row. This section changes Annotate's board and the comment cards in both modes; it supersedes section 26's Open default and its rule that the filter is named only where the card cannot be seen.

- **Exclusive status rows and All (UXR-043).** The status card's rows are 全部, 未解決, 待你確認, 已派工 and 已解決 (All, Open, Awaiting confirmation, Dispatched, Resolved). The last four partition the version's threads: Dispatched is an open thread that a queued, claimed or delivered dispatch currently holds; Awaiting confirmation is an open thread whose latest dispatch was addressed and that no dispatch holds; Open is every other open thread; Resolved is every resolved thread. Each thread counts once, so the four figures add up to All. Sending two open comments therefore reads 0, 0, 2, 0 with All 2. The card opens on All, pressed; pressing another row filters the comments panel to it, and pressing the chosen row again returns to All. Whenever a row other than All is chosen the comments panel's top reads 篩選：已派工 (Showing: Dispatched) with 清除 (Clear), whether or not the card is visible; Clear returns to All. The counts come from the comment and dispatch reads the panel already makes; the server is unchanged.
- **Chosen like a segment.** The chosen status row is filled with ink and set in paper, the chosen segment of a segmented control (DESIGN.md), at every width; no row has a side stripe. The rows stay buttons with aria-pressed. Section 28 makes the fill follow the palette's chosen segment and leaves All quiet (UXR-044).
- **Comment cards without dead space.** A card's actions row ends with 回覆 (Reply), a text button that opens the reply field under the card and moves focus into it; until then the reply field is not rendered. A card's own send to an agent still appears only on hover, focus or selection, and takes no room until it does. Reply is a button in the card's Tab order, so the keyboard reaches and opens it. Reading's comments panel uses the same card and behaves the same. A restored reply draft opens its field on its own.
- **A shorter narrow frame.** At 760 pixels and below the board controls and the cards row use half their padding, and each card is its title over one 28-pixel row (44 pixels on touch screens). The outline scrolls inside its card and fades at its bottom edge, a CSS mask, so no line of a heading is cut in half without a fade and the rest stay reachable by scrolling. At 700 by 900 pixels the sheet starts at least 40 pixels higher than before (274 instead of 318 pixels from the top of the window), and the 24-pixel board rule still holds below the cards.
- **One Connect agent, a fixed footer.** With no agent connected the comments panel's agent row states the presence only; 連接 Agent stays in the title bar. The panel footer is two fixed columns: the words on the left, which may wrap, and 全部標為已解決 on the right, which never wraps, the same with or without an agent.

```yaml
  - id: UXR-043
    kind: behavior
    behavior: In Annotate the status card's rows are All followed by Open, Awaiting confirmation, Dispatched and Resolved, whose counts partition the version's threads and add up to All; All is pressed when the board opens, pressing the chosen row returns to All, and whenever another row is chosen the comments panel names it with Clear; the chosen row is ink-filled like a chosen segment with no side stripe; comment cards keep no hidden reply or send space and open the reply field from a Reply text button reachable by keyboard, in Reading as in Annotate; at 760 pixels and below the outline scrolls and fades instead of cutting a heading and the sheet starts at least 40 pixels higher at 700 by 900 within the 24-pixel board rule; and with no agent connected the panel has no Connect agent link while its footer keeps its words and Resolve all on one line.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round3}
    acceptance:
      behavior: {id: UXR-043-B, description: "At 1600 by 1000 pixels with two open comments and a connected agent the status card's five rows read All 2, Open 2, Awaiting confirmation 0, Dispatched 0 and Resolved 0 with All pressed and no filter named in the panel; after Send to agent they read 0, 0, 2, 0 and add up to All; pressing Dispatched names Showing: Dispatched in the panel while the card is visible, Clear returns to All, and pressing the chosen row again also returns to All; the chosen row has the ink fill, paper text and no inset box shadow; a single resting comment card is less than 160 pixels tall and has no reply field until Reply is pressed, and Reply reached by Tab and pressed with Enter opens the reply field with focus in it; in Traditional Chinese the rows read 全部, 未解決, 待你確認, 已派工 and 已解決 and the filter note 篩選：已派工 with 清除."}
      failure: {id: UXR-043-F, description: "With no agent connected the comments panel has no Connect agent link while the title bar keeps one, and the footer's words sit left of Resolve all open threads on one line, the button on a single line, with no agent as with one; at 700 by 900 pixels the outline either fits or scrolls with a bottom fade, the sheet's top is at most 278 pixels from the top of the window and at least 24 pixels below the cards, the chosen status row has no inset box shadow, and the page does not scroll sideways; in Reading a comment card's Reply opens the reply field the same way."}
    deployments: [local]
    status: verified
    depends_on: [UXR-040, UXR-041, UXR-042]
    evidence:
      - deployment: local
        tests: [UXR-043-B, UXR-043-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-04T11:45:04.216Z"
```

## 28. Board critique, fourth round

<a id="board-critique-round4"></a>

Added December 4, 2026 (Backlog ARTSV-46). A fourth design critique after section 27 scored the board 28 of 40. After a send the title bar's one filled control went dim and explained nothing where the reader looks, against DESIGN.md's never a disabled send; 全部標為已解決 (Resolve all open threads) still resolved the threads an agent held although the status card counted them under 已派工 (Dispatched), not 未解決 (Open); the resting 全部 (All) row's ink fill was the loudest thing on the board and ignored the palette; at 760 pixels and below the outline card's one row was the document's title, the same words as the title bar; and the status rows, Reply, the author and the agent row read inconsistently. The owner decided on December 4, 2026 to fix all five, to scope Resolve all to Open, and to make the send position report the wait after a send. This section changes Annotate's board and the comment cards in both modes; it supersedes section 25's every open thread for Resolve all and section 27's ink fill for every chosen row.

- **The send position after a send (UXR-044).** With an agent connected, when nothing open is left to send and an agent holds at least one thread, the title bar's send position is a status control reading 已派工 N · 等待 Agent (Dispatched N · Waiting for agent), N being the Dispatched count. It is drawn as a secondary bar button, not filled with the accent. Pressing it chooses the Dispatched status, so the comments panel reads 篩選：已派工, and opens the comments panel if it is closed, or the comments drawer at 760 pixels and below. Its title says what it shows. While anything can be sent the position stays 交給 <Agent> (Send to <agent>) with its menu for another agent or a note; with no agent connected it stays 連接 Agent; with nothing to send and nothing held it stays the disabled send, whose reason is its title and accessible description (section 25). Full screen, which has no title bar or status card, keeps the disabled send.
- **Resolve all takes Open only.** 全部標為已解決 resolves exactly the threads in the status card's 未解決 row: open, not held by a dispatch and not awaiting confirmation, the same partition as section 27. Its label carries that count, 全部標為已解決（2） (Resolve all open threads (2)). At zero it is disabled, and its title and accessible description say 沒有未解決的留言可以標為已解決；已派工和待你確認的留言不受影響。 (No open comments to resolve. Dispatched and awaiting comments are left as they are.) Undo, the partial-failure report and the eight-second notice are unchanged. Reading has no Resolve all.
- **A quiet All.** A chosen status row is drawn as the palette's chosen segment: ink set in paper in the reader palette, and the hover wash with the strong hairline and 600 weight elsewhere. All, chosen when the board opens, has only the hairline and no fill, so in the dark scheme it never outshines the title bar's one filled control. No row has a side stripe, at any width.
- **A narrow outline names a section.** At 760 pixels and below the outline hides its leading title entry (a level-1 heading first in an outline of more than one entry), so its one visible row is a section, and when the current section changes the outline scrolls itself, never the page, to keep that entry in view. The other entries stay reachable by scrolling, and the outline keeps its navigation landmark and keyboard scrolling. The sheet starts no lower than before (274 pixels at 700 by 900) within the 24-pixel board rule.
- **One vocabulary.** The status rows read label then count at every width. Each status row, All included, has a title saying what it holds. 回覆 (Reply) is a quiet button with no underline that takes the hover wash, and the wash stays while its field is open. A dispatched card offers Reply too: the server takes replies on a thread a dispatch holds, and the reply rereads the dispatched conversation. Comments and replies the reader wrote read 你 (You), as the rest of the site addresses the reader (GLOSSARY); other local-token comments keep 本機 (Local). The agent row reads 1 個 Agent 已連線 (1 agent connected), and 1 個 Agent 已連線，1 個離線 (1 agent connected, 1 offline) when some are offline.

```yaml
  - id: UXR-044
    kind: behavior
    behavior: In Annotate, when an agent is connected and nothing is left to send while an agent holds threads, the title bar's send position is a secondary status control (reading Dispatched N · Waiting for agent until UXR-045 made it Queued or Agent working, without a count) that chooses the Dispatched status and opens the comments panel or drawer, while ready comments keep Send to that agent, no agent keeps Connect agent, and nothing at all keeps a disabled send that explains itself; Resolve all takes only the status card's Open row, shows that count and is disabled with its reason as title and accessible description when it is zero; a chosen status row takes the palette's chosen segment while All, chosen at rest, is quiet and unfilled; at 760 pixels and below the outline's row shows a section rather than the repeated title within the 24-pixel board rule; and status rows read label before count at every width with a title each, Reply is a quiet button, dispatched cards take replies, the reader's own comments read You (你) and the agent row names its agents.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round4}
    acceptance:
      behavior: {id: UXR-044-B, description: "At 1600 by 1000 pixels in the dark scheme with two open comments and a connected agent every status row has a title and the agent row reads 1 agent connected; All, pressed, has no fill; Resolve all reads Resolve all open threads (2) and Reply has no underline; after Send to agent the title bar shows the waiting control (Queued · Waiting for agent since UXR-045), enabled and not accent-filled, with no disabled send; Resolve all reads (0), is disabled and carries No open comments to resolve as title and accessible description; with the comments closed the status control opens them with Dispatched pressed and Showing: Dispatched, and the Dispatched row matches the palette's chosen segment; a dispatched card takes a reply authored You; a new comment reads You, brings back Send to that agent, and Resolve all (1) resolves only it, leaving 3, 0, 0, 2, 1; in Traditional Chinese the control reads 排隊中，等待 Agent (UXR-045), Resolve all 全部標為已解決（0）, the agent row 1 個 Agent 已連線, the reply author 你 and the Awaiting row's title names 等你確認."}
      failure: {id: UXR-044-F, description: "At 700 by 900 pixels the outline's title entry is hidden and its one visible row is Context (its first row in the list opened from the trigger since UXR-046), with Risks still reachable by scrolling; every status row's label sits left of its count and has a title, All pressed has no fill, the sheet's top is at most 274 pixels from the window's top and at least 24 below the cards with no sideways scroll; after Send to agent the title bar shows the waiting control (Queued · Waiting for agent since UXR-045) and pressing it opens the comments drawer with Dispatched pressed, Showing: Dispatched and Resolve all disabled."}
    deployments: [local]
    status: verified
    depends_on: [UXR-041, UXR-042, UXR-043]
    evidence:
      - deployment: local
        tests: [UXR-044-B, UXR-044-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-04T14:19:06.977Z"
```

## 29. Board critique, fifth round

<a id="board-critique-round5"></a>

Added December 4, 2026 (Backlog ARTSV-47). A fifth design critique after section 28 scored the board 28 of 40. At 760 pixels and below the status strip spread each label and its number to opposite ends of the cell, so a number read against the next label (2 待你確認); the dispatched count appeared a third time in the title bar's 已派工 N · 等待 Agent, against section 24, and that control never changed while the agent claimed and worked, and vanished when the agent went offline; in 全部 (All) a dispatched card offered 標為已解決 (Resolve) although 全部標為已解決 refuses held threads, and no 取消派工 (Cancel send); the narrow outline was one row with no sign of more; and the reasons for a disabled Resolve all and the status rows' explanations were reachable only by hovering. The owner decided on December 4, 2026 to fix all five and to drop the number from the waiting control. This section changes Annotate's board; it supersedes section 28's 已派工 N · 等待 Agent wording and its connected-agent condition.

- **Numbers beside their labels (UXR-045).** At 760 pixels and below each status row keeps its number 4 pixels after its label, the row starting at its start edge rather than spreading to both ends, and a 12-pixel column gap separates one group from the next, so at 700 by 900 every number is closer to its own label than to the next one. The last group keeps an inner margin from the card's edge, and the page does not scroll sideways.
- **The waiting control names progress, not a count.** With nothing open left to send and an agent holding at least one thread, the title bar's send position reads 排隊中，等待 Agent (Queued · Waiting for agent) while every held dispatch is queued, and 處理中 (Agent working) once any is claimed or delivered, followed by a direction mark (the project's arrow icon) that says it opens something. It shows no number; the 已派工 count stays in the status card. Pressing it still chooses 已派工 and opens the comments panel or drawer (section 28). 全部標為已解決（N） keeps its number as the action count section 24 allows.
- **Shown while the agent is offline.** The waiting control shows whenever threads are held and nothing is left to send, whether or not an agent is connected, because the held threads still wait for one. With no agent connected its title and accessible description add 目前沒有已連線的 Agent，請連接 Agent 讓它接手。 (No agent is connected: connect one so it can pick them up.). While something can be sent and no agent is connected the position is 連接 Agent as before. An explicit agent disconnect releases its dispatches, so the threads return to 未解決 and the position becomes 連接 Agent; the waiting control's offline case is an agent whose heartbeat has aged out.
- **Dispatched cards, the same in every view.** A card a dispatch holds offers 取消派工 (Cancel send) while the dispatch can be called back (queued or claimed) in every status view, 全部 included, not only 已派工. Canceling calls back the whole dispatch, so every thread it carried returns to 未解決. A held card offers no 標為已解決 of its own, the same rule as 全部標為已解決; it keeps 回覆. No server rule changes: cancel and resolve are the existing operations.
- **A narrow outline that opens.** At 760 pixels and below the outline card is a disclosure reading 目前章節 ▾ n/N: its row is the current section, as in section 28, followed by a ▾ n/N toggle (n the current section's place, N the number of sections without the leading title). The toggle, named n/N · 顯示全部章節 (n/N · Show all sections) and marked aria-expanded, drops the same navigation over the sheet listing every section; the card keeps its height, so the sheet does not move and stays within the 24-pixel board rule (274 pixels at 700 by 900). Opening moves focus to the current entry; Tab moves through the entries, Enter or a click jumps and closes it, and Escape or a press outside closes it, focus returning to the toggle. Collapsed, the outline keeps its navigation landmark, its keyboard scrolling and its scrolling to the current section (UXR-023, UXR-030, UXR-044). Wide screens show no toggle.
- **Reasons in words.** When 全部標為已解決 has nothing to take, the footer's left column adds a second sentence saying why, under the send sentence: 沒有未解決的留言，已派工的留言等 Agent 處理。 (No open comments to resolve. Dispatched comments wait for the agent.) while an agent holds threads, 沒有未解決的留言，待你確認的留言請逐則確認。 (No open comments to resolve. Confirm awaiting comments one at a time.) while only awaiting threads remain, and 沒有未解決的留言可以標為已解決。 (No open comments to resolve.) otherwise. That sentence is the disabled button's title and accessible description. Each status row's explanation is its accessible description as well as its title, so keyboard focus reaches it.
- **Housekeeping.** The board's styles use one hover token, --as-hover.

```yaml
  - id: UXR-045
    kind: behavior
    behavior: In Annotate, at 760 pixels and below each status number sits beside its own label with a wider gap between groups; the send position's waiting control carries no count, reads Queued · Waiting for agent until an agent claims a held dispatch and Agent working after, ends in a direction mark, and stays while no agent is connected with a hint to connect one; a card a dispatch holds offers Cancel send in every status view and no Resolve of its own; at 760 pixels and below the outline is a Current section ▾ n/N disclosure that lists and jumps to every section by pointer or keyboard without moving the sheet; and the footer prints why Resolve all has nothing to take, as its description too, while each status row's explanation is reachable on focus.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round5}
    acceptance:
      behavior: {id: UXR-045-B, description: "At 1600 by 1000 pixels with two open comments and a connected agent every status row has an accessible description, the Dispatched row's naming what was sent to an agent while it has focus; after Send to agent the waiting control is named Queued · Waiting for agent, shows no digit and ends in an icon; Resolve all reads (0), is disabled, and the footer shows No open comments to resolve. Dispatched comments wait for the agent., which is the button's accessible description, under No comments to send to an agent (its only sentence since UXR-046); with All chosen both dispatched cards offer Cancel send and no Resolve; after the agent claims the dispatch over the API the control reads Agent working with no digit; in Traditional Chinese it reads 處理中, the footer 沒有未解決的留言，已派工的留言等 Agent 處理。 and the card 取消派工 (取消派工（2 則） since UXR-046); Cancel send in All (confirmed, since UXR-046) returns both threads to Open, brings back Send to that agent and gives a held-free card its Resolve."}
      failure: {id: UXR-045-F, description: "At 700 by 900 pixels every status number is at most 8 pixels after its own label and farther from the next label (in the status list dropped from its trigger, rows stacked, since UXR-046), the last number at least 6 pixels inside the card, with no sideways scroll; the outline toggle reads ▾ 1/3, is named 1/3 · Show all sections and is collapsed with the sheet at most 274 pixels down and 24 below the cards; Enter expands it listing Context, Decision and Risks in view with focus on Context and the sheet unmoved, Escape closes it back to the toggle, and Tab to Risks with Enter jumps there, closes it and the toggle reads 3/3; after Send to agent and the agent's heartbeat aging out (0 agents connected · 1 offline) the threads stay Dispatched and the waiting control stays, named Queued · Waiting for agent (Queued · Agent offline since UXR-046), titled No agent is connected and described as asking to connect one, with no Connect agent link in the title bar; pressing it opens the drawer on Dispatched where held cards offer Cancel send and no Resolve."}
    deployments: [local]
    status: verified
    depends_on: [UXR-040, UXR-043, UXR-044]
    evidence:
      - deployment: local
        tests: [UXR-045-B, UXR-045-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-04T15:30:01.129Z"
```

## 30. Board critique, sixth round

<a id="board-critique-round6"></a>

Added December 6, 2026 (Backlog ARTSV-50). A sixth design critique after section 29 scored the board 26 of 40. 取消派工 (Cancel send) on one card silently called back every thread its dispatch carried, could not be undone and gave no warning once the agent had claimed the work; an offline agent's queue looked like any other queue and the view it opened offered no way to connect one; the title bar said Agent 處理中 while the cards said 已領取 or 已送達; at 760 pixels and below the frame above the sheet took about 274 of 900 pixels; and while an agent held threads the footer said two things that meant the same. The owner decided on December 6, 2026 to fix all of it, to keep canceling the whole dispatch but say how many and allow Undo, to confirm once claimed, and to name the claimed state 處理中 on the cards. This section changes Annotate's board and its comment cards; it supersedes section 29's narrow outline card and narrow status strip, section 28's sheet position at 700 by 900, and section 24's expanded context in the narrow column. No server rule changes.

- **Cancel send says what it calls back (UXR-046).** Canceling still calls back the whole dispatch (section 29). A card whose dispatch carries more than one thread reads 取消派工（N 則） (Cancel send (N)), N being the number of threads that dispatch carries; a dispatch of one keeps 取消派工. A queued dispatch cancels at once. Once an agent has claimed it, the card asks first with the product's confirmation dialog, 要取消這次派工嗎？ (Cancel this dispatch?), saying Agent 可能已開始處理 (The agent may have started working), the agent's name and how many comments come back; its Cancel keeps the dispatch. A successful cancel shows the dispatch notice, a status region assistive technology reads, 已取消交給 <Agent> 的派工，N 則留言回到未解決。 (Canceled the dispatch to <agent>: N threads back in Open.), with 復原 (Undo) for 8 seconds. Undo creates a new dispatch of the same threads to the same agent with the same note through the existing dispatch API, its idempotency key derived from the canceled dispatch so a repeated press cannot send twice, and reports 已重新把 N 則留言交給 <Agent>。 (Sent N threads to <agent> again.); if the server refuses, the notice says why. The notice and its Undo are the same as the one that follows a send.
- **An offline queue says so.** While threads are held, nothing is left to send, no agent is connected and no held dispatch has been claimed, the waiting control reads 排隊中，Agent 離線 (Queued · Agent offline) in the warning ink (--color-warn), still with the direction mark, and keeps section 29's title and description asking to connect one. With an agent connected it reads as section 29 says. Pressing it opens 已派工 as before, and that view, while no agent is connected and threads are held, starts with 目前沒有已連線的 Agent，已派工的留言會等到 Agent 接手。 (No agent is connected. The dispatched comments wait until one picks them up.) and 連接 Agent (Connect agent), the same link to the MCP settings the title bar uses. The agent row still never repeats 連接 Agent (section 27).
- **One word for working.** On the board's comment cards a claimed or delivered dispatch reads 處理中 (Working), the word the title bar uses (處理中). Reading and the other pages keep 已領取 and 已送達 (GLOSSARY).
- **A narrow board gives the height back.** At 760 pixels and below the outline card and the comment status card fold into the board controls row, after the zoom menu at the row's end, as two small triggers: the outline's ▾ n/N toggle (named n/N · 顯示全部章節, section 29) and the chosen status with its count, 全部 4 ▾ (named 全部 4 · 顯示留言狀態, All 4 · Show comment statuses). Each drops its list below the row over the sheet, anchored to the row's end so nothing scrolls sideways: the outline lists every section and jumps as section 29 says, and the status list holds the five filters, each number 4 pixels after its label, each row's explanation still its title and accessible description. Opening moves focus into the list; Escape, a choice or a press outside closes it, and Escape returns focus to the trigger without switching modes. The cards' headings and close buttons do not show there. With no cards row the sheet starts at most 214 pixels down at 700 by 900 (274 before), still 24 pixels below the controls. An expanded context drops below the controls over the sheet in the same way, so expanding it never shrinks the document (section 24's intent), and the triggers step aside while it is open. Wide screens are unchanged.
- **The footer says it once.** While an agent holds threads and nothing is left to send or resolve, the footer's left column has one sentence, the reason Resolve all is empty (沒有未解決的留言，已派工的留言等 Agent 處理。, section 29), which is the footer's status and the disabled button's title and accessible description. 全部標為已解決（0） stays in its place, so the footer does not move when the last thread is sent. Other cases keep section 29's words.
- **Housekeeping.** The dropped lists use the overlay shadow token (--shadow-overlay), not a literal colour.

```yaml
  - id: UXR-046
    kind: behavior
    behavior: In Annotate, a dispatched card's Cancel send names how many comments the dispatch carries when it carries more than one, a successful cancel is announced in a status notice whose Undo sends the same threads to the same agent again, and a claimed dispatch asks before canceling and says the agent may have started; with no agent connected and every held dispatch queued the waiting control reads Queued · Agent offline in the warning ink and the Dispatched view it opens offers Connect agent; the board's cards name a claimed or delivered dispatch Working; at 760 pixels and below the outline and the status card fold into the board controls row as two small triggers that drop their lists over the sheet, so the sheet starts at least 60 pixels higher within the 24-pixel board rule and an expanded context drops over the sheet too; and while threads are held with nothing to send or resolve the footer has one sentence.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round6}
    acceptance:
      behavior: {id: UXR-046-B, description: "At 1600 by 1000 pixels with two open comments and a connected agent, after Send to agent both cards offer Cancel send (2); the footer has one sentence, No open comments to resolve. Dispatched comments wait for the agent., which is its status and the disabled Resolve all's description; Cancel send on the queued dispatch asks nothing, a status notice reads Canceled the dispatch to Sixth reviewer: 2 threads back in Open. and the counts read 2, 2, 0, 0, 0; its Undo reports Sent 2 threads to Sixth reviewer again. and the counts return to 2, 0, 0, 2, 0; after the agent claims over the API the cards read Working, not Claimed, and Cancel send (2) opens Cancel this dispatch? saying The agent may have started working., whose Cancel keeps the dispatch; in Traditional Chinese the card reads 取消派工（2 則） and 處理中, the footer one sentence, and the dialog 要取消這次派工嗎？ says Agent 可能已開始處理; confirming Cancel send returns both threads to Open with the notice; a dispatch of one thread offers plain Cancel send."}
      failure: {id: UXR-046-F, description: "At 700 by 900 pixels the board controls row holds the outline trigger named 1/3 · Show all sections and the status trigger named All 2 · Show comment statuses, both within the row, and the sheet's top is at most 214 pixels down, at least 24 below the row, with no sideways scroll; the status trigger drops five rows with focus on All, the Dispatched row described as sent to an agent, the sheet unmoved, and Escape closes it back to the trigger without leaving Annotate; choosing Open opens the drawer on Showing: Open and renames the trigger Open 2; the outline trigger lists Context, Decision and Risks in view by keyboard, Tab to Risks with Enter jumps there and the trigger reads 3/3; after Send to agent and the agent's heartbeat aging out the waiting control reads Queued · Agent offline with data-board-waiting offline in the --color-warn ink, and pressing it opens the drawer on Dispatched with a Connect agent link to /review/settings/mcp beside No agent is connected.; in Traditional Chinese the control reads 排隊中，Agent 離線."}
    deployments: [local]
    status: verified
    depends_on: [UXR-043, UXR-044, UXR-045]
    evidence:
      - deployment: local
        tests: [UXR-046-B, UXR-046-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-06T08:21:39.793Z"
```

## 31. Board critique, seventh round

<a id="board-critique-round7"></a>

Added December 6, 2026 (Backlog ARTSV-51). A seventh design critique after section 30 scored the board 28 of 40. After a cancel the board's card showed a red 已取消 (Canceled) while its comment was simply open again; a claimed dispatch both asked first and offered 復原 (Undo), which only sent the comments again, against the Undo-Over-Confirm Rule, and its dialog put 取消 (Cancel) beside 取消派工 (Cancel send); an agent that claimed and then went offline still read Agent 處理中; at 760 pixels and below the outline trigger showed an unlabelled 1/3, the four board menus used three different marks, and the current section was marked only by an underline; the dispatch notice left after 8 seconds even under the pointer or during its own request, and a confirmed cancel dropped focus on the page; and the flow mixed 留言, 留言串 and 標註, 復原中… and 正在復原…, put both dispatch chips in the action blue, wrapped Connect agent, read 0 個 Agent 已連線 · 1 個離線 and wrote 交給 審閱 Agent. The owner decided on December 6, 2026 to fix all of it, to keep the confirmation for a claimed dispatch and name its follow-up 重新派工 (Send again), saying it queues anew, and to cancel a queued dispatch without asking and offer 復原. This section changes Annotate's board and the dispatch notice; it supersedes section 30's Undo after a claimed cancel, its dialog's Cancel and Cancel send, its outline trigger name n/N · 顯示全部章節, and section 29's ▾ marks. No server rule changes.

- **A canceled dispatch leaves the card (UXR-047).** On the board a thread whose newest dispatch is canceled shows the thread's own state, 未解決 (Open), not the dispatch's danger 已取消. Its meta line adds 已取消派工 (Dispatch canceled) in the muted ink, so the reviewer can tell why it came back. Reading and the other pages keep the dispatch state as before.
- **Cancel by state.** A queued dispatch cancels at once, and its notice offers 復原 (Undo). A claimed dispatch asks first: 要取消這次派工嗎？ (Cancel this dispatch?) with 保留派工 (Keep dispatch), which keeps it, and 撤回 N 則留言 (Withdraw N comments), 撤回留言 (Withdraw comment) for one, which cancels it. Its notice reads 已取消交給 <Agent> 的派工，N 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。 (Canceled the dispatch to <agent>: N comments back in Open. Send again queues them for the agent anew.) with 重新派工 (Send again). Both actions create a new dispatch of the same threads to the same agent with the same note through the existing dispatch API, its idempotency key derived from the canceled dispatch (section 30); neither restores the canceled dispatch itself, which the server does not offer. For a queued dispatch no agent has seen, so the new one leaves the reviewer where they were, apart from its new identity and its place behind anything sent in between; for a claimed one the agent may have started, so the word is Send again, not Undo.
- **Claimed, then offline.** While a held dispatch is claimed and no agent is connected, the waiting control reads 處理中，Agent 離線 (Working · Agent offline) in the warning ink (--color-warn), titled and described 顯示已派工的留言。領取它們的 Agent 已離線：重新連接，或取消派工。 (Show the dispatched comments. The agent that claimed them is offline: connect it again, or cancel the dispatch.). The 已派工 view's offline line then reads <Agent> 已領取這些留言後離線。可以等它回來、連接 Agent，或取消派工。 (<agent> claimed these comments and then went offline. Wait for it to come back, connect an agent, or cancel the dispatch.) with 連接 Agent and a 取消派工 button per held dispatch, which follows the claimed rule above.
- **Narrow board controls.** At 760 pixels and below the sections trigger reads the current section's name, then n/N (背景 1/3, Context 1/3), and is named <section> n/N · 顯示全部章節; a long name ends in an ellipsis inside the row, which takes what the other controls leave, so the row neither wraps nor scrolls sideways and the sheet still starts at most 214 pixels down at 700 by 900. Width, zoom, sections and statuses all end in the same trailing chevron, the project's Hugeicons arrow, turned over while open; no ▾ character remains. In the dropped section list the current section is a chosen row, the hover fill and weight 600, not an underline alone.
- **The notice waits and keeps focus.** The dispatch notice's clock stops while the pointer is over it, while focus is in it, and while its Undo or Send again request runs; it resumes with the time it had left, at least 2 seconds. When its action replaces its button, focus stays in the notice. After a cancel, focus lands on the canceled card if it is still listed and on the comment list otherwise, never on the page body.
- **Small words.** The dispatch flow says 留言 throughout: the send notice (已把 N 則留言交給 <Agent>。), its partial and undone forms, and the send-with-note dialog; 標註 remains the mode's name. The pending word is 正在復原… in both board notices, and the send notice ends in a full stop in both languages. The board's dispatch chips read apart without the action blue: 排隊中 a dashed hairline in muted ink, 處理中 the neutral fill in full ink with a solid ink rule. 連接 Agent never breaks across lines. With no agent connected and some offline the agent row reads N 個 Agent 離線 (N agents offline). An agent's name joins Chinese text with a space only against a Latin letter or digit (交給 Sixth reviewer, 交給審閱 Agent); English is unchanged.

```yaml
  - id: UXR-047
    kind: behavior
    behavior: In Annotate, a card whose newest dispatch was canceled shows the comment's own state with a neutral Dispatch canceled note instead of a red Canceled; a queued dispatch cancels at once with Undo while a claimed one asks with Keep dispatch and Withdraw N comments and offers Send again, which says it queues anew; a claimed dispatch whose agent goes offline reads Working · Agent offline in the warning ink with Connect agent and Cancel send in the Dispatched view; at 760 pixels and below the sections trigger names the current section before n/N and truncates within the row, the four board menus share one chevron, and the current section is a chosen row; the dispatch notice pauses under the pointer, in focus and during its own request, and focus after a cancel lands on the card or the list; and the flow says comments, one pending word, distinct non-blue chips, an unbroken Connect agent, N agents offline and no space between Han characters and an agent's name.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round7}
    acceptance:
      behavior: {id: UXR-047-B, description: "At 1600 by 1000 pixels with two open comments and an agent named 審閱 Agent, after Send to agent the cards' Queued chip is neither --color-accent nor --color-cool; Cancel send (2) on the queued dispatch opens no dialog, the notice reads Canceled the dispatch to 審閱 Agent: 2 comments back in Open. with Undo, the card shows its open state with no Canceled and Dispatch canceled in a colour other than --color-bad, and the card has focus (the comment list for a pointer cancel since UXR-048); the notice is still shown after 9 seconds under the pointer and leaves after the pointer does; with the Undo request held 9 seconds the notice stays reading Undoing… and then Sent 2 comments to 審閱 Agent again.; after the agent claims over the API the Working chip differs from Queued and is not blue; Cancel send (2) asks with Keep dispatch and Withdraw 2 comments, Keep keeps it, Withdraw cancels it with a notice adding Send again queues them for the agent anew., a Send again button and no Undo, focus on the card (the comment list for a pointer cancel since UXR-048), and Send again sends 2 comments again; in Traditional Chinese the chip reads 處理中 then 排隊中, the dialog says 審閱 Agent 已領取這次派工 with 保留派工 and 撤回 2 則留言, the notices read 已取消交給審閱 Agent 的派工，2 則留言回到未解決。 (with 重新派工 after a claimed cancel), 已把 2 則留言交給審閱 Agent。 and 已重新把 2 則留言交給審閱 Agent。, its pending Undo reads 正在復原…, the card 未解決 and 已取消派工, and the title bar 交給審閱 Agent; a claimed dispatch of one comment asks with Withdraw comment."}
      failure: {id: UXR-047-F, description: "At 700 by 900 pixels the sections trigger is named Context 1/3 · Show all sections and shows Context and 1/3; the width, zoom, sections and statuses triggers each end in one chevron icon with no ▾; the sheet starts at most 214 pixels down, 24 below the row, both triggers within the row, with no sideways scroll; opened, the current section has a fill and weight 600 that Risks lacks; jumping to a long section names it with 2/3, cuts its label with an ellipsis and leaves the row, the sheet and the page width unchanged; after Send to agent, a claim over the API and the heartbeat aging out the agent row reads 1 agent offline (1 個 Agent 離線), never 0 agents connected, and the waiting control reads Working · Agent offline (處理中，Agent 離線) with data-board-waiting working-offline in the --color-warn ink; pressing it opens Dispatched whose offline line says 審閱 Agent claimed these comments and then went offline., with a Connect agent link to /review/settings/mcp on one line (white-space nowrap) and Cancel send (2), which asks first and, withdrawn, offers Send again and leaves focus on the comment list, not the body."}
    deployments: [local]
    status: verified
    depends_on: [UXR-045, UXR-046]
    evidence:
      - deployment: local
        tests: [UXR-047-B, UXR-047-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-06T11:59:42.837Z"
```

## 32. Board critique, eighth round

<a id="board-critique-round8"></a>

Added December 7, 2026 (Backlog ARTSV-52). An eighth design critique after section 31 scored the board 28 of 40. The send notice's 復原 (Undo) canceled every dispatch of the send without looking, so a dispatch the agent had claimed since was called back without the question its card asks (section 31); claimed and then offline, the Dispatched view put 取消派工 on the offline line and again on every card of the one dispatch; the dispatch notice floated over the document at the window's bottom, had no close and no Escape, and a second notice silently replaced one whose 復原 still stood; the 處理中 chip's ink rule was the loudest line on the card; the board drew the current place three ways, none in Ocean; a pointer cancel put focus on the card, so its focus-only send appeared; the no-agent footer sentence wrapped in a 360-pixel rail, a second footer line repeated what the title bar and the status card already said, the cancel flow mixed 取消派工, 撤回 and 已取消, a 700-pixel window offered 原始寬度 780px as if it fit, and an offline agent's claimed card still read plain 處理中. The owner decided on December 6, 2026 to fix all of it, to anchor the notice to the comments rail, and to have the notice's Undo read the dispatch's state and confirm once it is claimed. This section changes Annotate's board, its comment cards and the dispatch notice; it supersedes section 31's focus after a pointer cancel, its 處理中 chip rule, its dropped-list current-section mark, section 30's notice position, and section 29's second footer sentence outside the held case. No server rule changes: the notice reads the existing dispatch list.

- **Undo asks once claimed (UXR-048).** The send notice's 復原 first reads each dispatch of the send through the existing dispatch list for that agent. If any is claimed it asks with the card's own dialog (section 31), one component shared by both: 要取消這次派工嗎？ with 保留派工, which keeps the dispatch and the notice, and 撤回 N 則留言 (撤回留言 for one), which cancels and shows the claimed notice with 重新派工. While every dispatch is still queued it cancels at once and reads 已取消派工，N 則留言回到未解決。 (Canceled the dispatch: N comments back in Open.); the English no longer says annotations. A delivered dispatch still reports the honest too-late conflict. 重新派工 and 復原 after a cancel send the dispatches again one after another, so the agent's queue keeps their order.
- **One cancel while offline.** In 已派工, while a held dispatch is claimed, no agent is connected and every listed card belongs to that one dispatch, 取消派工 is the offline line's second action and appears nowhere else; cards of several dispatches keep their own and the line offers only 連接 Agent. The line is its sentence, then a row of actions: 連接 Agent first, drawn filled while the title bar shows the waiting control and as a line button while the title bar's own position is 連接 Agent (the One Fill Rule), then 取消派工 as the quiet second. The sentence holds no link.
- **The notice belongs to the rail.** While the comments rail is shown the dispatch notice sits at its foot at its width, on top of the board footer so 全部標為已解決 stays in reach, and never over the document, at every width (the narrow rail is a drawer over the board). While the rail is closed it falls back to the window's bottom. It has a close button, 關閉通知 (Close notice), and Escape inside it closes it before the board's own Escape; closing it with focus inside returns focus to where it came from, or to the comment list, never the body. A second send or cancel to the same agent while the first notice's action still stands is merged into it, 已取消交給 <Agent> 的 2 次派工… (Canceled 2 dispatches to <agent>…) or 已把 N 則留言交給…, with one action for all; a notice that cannot be merged (another agent) waits its turn, and a notice whose threads the new one carries again is replaced because its action is moot.
- **Quiet chips, one current place.** 處理中 is the neutral fill with a rule-step hairline (--color-rule-2), only its words in full ink; 排隊中 stays a dashed muted hairline. Claimed with no agent connected the card's chip reads 處理中，離線 (Working · Offline) in the warning ink, as the title bar's 處理中，Agent 離線 does. The board marks where you are one way: the outline's current section on the wide card and in the narrow dropped list, and the current choice in a board menu (the width menu), are a chosen row, the hover fill, with their words at weight 600 over a 2px Ocean underline (--color-rail), never Baltic. The status rows are filters, not places, and keep their chosen-segment look (section 24).
- **Focus by input.** A pointer cancel puts focus on the comment list, so no card shows its focus-only send; a keyboard cancel (Enter or Space on the button) keeps it on the card while it is listed. Neither falls to the body, whether the cancel asks first or not.
- **Small words.** The no-agent footer sentence is 未解決的留言等 Agent 連線 (No agent connected) and fits one line in a 360-pixel rail. While Resolve all has nothing to take and threads are not held, the footer prints only its send sentence; the reason stays the disabled button's title and accessible description (the held case keeps section 30's one sentence). The cancel flow pairs each verb with its object: 取消 takes 派工 (取消派工, 要取消這次派工嗎？, 已取消派工, 已取消交給…的派工) and 撤回 takes 留言 (撤回 N 則留言), and 已取消 never stands alone on the board. At 760 pixels and below a document width wider than the board says 大於視窗，以 Npx 顯示 (Wider than the window: shown at Npx) under its name in the width menu, as the trigger's title and in its description.

```yaml
  - id: UXR-048
    kind: behavior
    behavior: In Annotate, the send notice's Undo reads where each dispatch has got and asks with the card's Keep dispatch / Withdraw N comments dialog once the agent has claimed one, offering Send again after, while a wholly queued send is called back at once in the dispatch words; the dispatch notice sits at the comments rail's foot at its width, on top of the board footer, never over the document, falls back to the window's bottom while the rail is closed, closes by its close button or Escape without dropping focus, and merges a second send or cancel to the same agent instead of replacing one whose action still stands; claimed and then offline, a single held dispatch is canceled from the offline line's second action only, after a first Connect agent, while cards of several dispatches keep their own, and the card's chip reads Working · Offline in the warning ink; the Working chip is the neutral fill with a rule-step hairline; the board marks the current outline section at every width and the current board-menu choice one way, a fill with its words at weight 600 over an Ocean underline; a pointer cancel puts focus on the comment list and a keyboard cancel keeps it on the card; the footer prints no second line while Resolve all has nothing to take and its no-agent sentence fits one line in a 360-pixel rail; and at 760 pixels and below a document width wider than the board says so.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round8}
    acceptance:
      behavior: {id: UXR-048-B, description: "At 1600 by 1000 pixels with two open comments and an agent named 審閱 Agent, the outline's current section and the width menu's Original 780px are a filled row whose words are weight 600 and carry an underline in var(--color-rail, var(--color-focus)), not --color-accent; after Send to agent the notice, data-anchored true, spans the rail's left and width within 1 pixel, ends on the footer's top edge and starts right of the board viewport; the Working chip's solid border is --color-rule-2, not --color-ink-2, on a fill, its words --color-ink, while Queued is dashed; after a claim over the API the notice's Undo opens Cancel this dispatch? with Keep dispatch and Withdraw 2 comments, Keep leaves it claimed, Withdraw cancels it with Canceled the dispatch to 審閱 Agent: 2 comments back in Open. Send again queues them for the agent anew. and Send again sends 2 comments again; Escape inside the notice closes it with focus on the comment list, not the body, and Annotate stays; a keyboard Enter on Cancel send (2) leaves focus on that card and Close notice closes it; two card sends merge into one Sent 2 threads notice whose Undo, both queued, asks nothing and reads Canceled the dispatch: 2 comments back in Open.; two pointer cancels in a row read Canceled 2 dispatches to 審閱 Agent: 2 comments back in Open. in one notice with one Undo, focus on the list, and that Undo sends both again; in Traditional Chinese a claimed and a queued card cancel merge into 已取消交給審閱 Agent 的 2 次派工，2 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。, the send notice's 復原 after a claim asks with 保留派工 and 撤回 2 則留言 and offers 重新派工, and while queued reads 已取消派工，2 則留言回到未解決。; after Resolve all the footer has one line, No comments to send to an agent, and Resolve all open threads (0) is disabled with No open comments to resolve. as its title and description."}
      failure: {id: UXR-048-F, description: "At 1600 by 1000 pixels with no agent the footer reads No agent connected (未解決的留言等 Agent 連線) on one line; at 700 by 900 pixels the Document width trigger is titled and described Wider than the window: shown at Npx, the menu's Original 780px carries that note under its name and the Ocean underline, and the dropped outline's current Context is a filled row at weight 600 with the Ocean underline; a card send with the rail open puts the notice on the rail's foot at its width, and closing the rail drops it, data-anchored false, to within 24 pixels of the window's bottom; with two one-comment dispatches, the older claimed and the heartbeat aged out, the waiting control reads Working · Agent offline, the claimed card's chip reads Working · Offline (處理中，離線) with data-dispatch-state working-offline in --color-warn, and Dispatched's offline line offers only Connect agent (to /review/settings/mcp) while both cards keep Cancel send; canceling the queued one asks nothing, puts focus on the comment list, and moves Cancel send onto the offline line, after Connect agent (連接 Agent, 取消派工), the only Cancel send in the panel, with the cards offering none and the sentence holding no link; that Cancel send asks first and, withdrawn, returns both comments to Open with focus on the list, not the body, and offers Send again."}
    deployments: [local]
    status: verified
    depends_on: [UXR-046, UXR-047]
    evidence:
      - deployment: local
        tests: [UXR-048-B, UXR-048-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-06T16:49:28.784Z"
```

## 33. Board critique, ninth round

<a id="board-critique-round9"></a>

Added December 7, 2026 (Backlog ARTSV-53). A ninth design critique after section 32 scored the board 30 of 40. The dispatch notice was portaled to the end of the page body and placed by a measuring loop that ran every frame, so the keyboard could not reach its 復原 within its eight seconds and it covered the end of the comment list; a send's 復原 that could call back only part of the send threw away the part it did call back and said only that it was too late; a notice that could not be merged waited in a queue nobody could see, and the pointer resting on the shown one held the waiting one back for ever; with nothing to resolve, the footer's held sentence was squeezed into a column about 110 pixels wide and ran to four lines; the English mixed threads, comments, send and dispatch and wrote the status open in lower case; DESIGN.md said both that the footer prints the reason and that it does not; the Traditional Chinese queued 復原 notice did not say which agent; and after a pointer cancel the card left under the pointer showed its hover-only send. The owner decided on December 7, 2026 to fix all of it and to make the notice a row of the comments rail. This section changes Annotate's comments rail, the dispatch notice, the footer and the review's keyboard shortcuts; it supersedes section 32's notice placement (on top of the footer, measured from the rail) and the English words of sections 29 to 32 listed below. No server rule changes: the partial Undo reads the existing cancel responses.

- **The notice is a row of the rail (UXR-049).** While the comments rail is shown, the dispatch notice is rendered inside it, in its flow, right after the comment list and before the board footer: it comes right after the list in the DOM and in Tab order, takes its own height so the list ends above it and no card is covered, and carries no measured position (no per-frame loop). On the board the list scrolls by itself; in the reading drawer, where the whole panel scrolls, the row sticks to the drawer's foot. While the rail is closed, and on surfaces without a rail (the information panel), the notice floats at the window's bottom as before. Its timer pauses, merging, queueing and its status role are unchanged.
- **Reaching and closing it.** N moves focus to the shown notice, to its action when it has one (which holds its clock); with no notice shown N does nothing. N is free among the review's shortcuts (←/K/↑, →/J/↓, T or [, C or ], V, I, F, Esc, ⌘/Ctrl+\, ⌘/Ctrl+K, ?) and is listed in the keyboard shortcuts as 跳到派工通知 (Go to the dispatch notice). Escape inside the notice closes it, as in section 32; Escape anywhere else in the comments panel closes a shown notice first and leaves focus where it was, so a second Escape does what it did before. A field, a menu or a dialog keeps its own Escape, and with no notice shown the review's Escape is unchanged.
- **A partial Undo says what happened.** When a send's 復原 cancels some of its dispatches and the agent already has the others, the notice says both: 已取消交給 <Agent> 的部分派工：N 則留言回到未解決，M 則已送達、無法撤回。 (Canceled part of the dispatch to <agent>: N comments back in Open, M already delivered and could not be called back.), or 沒能撤回 (could not be called back) when the refusal was not the agent's progress, and offers 重新派工 (Dispatch again) for the part that came back. Only a send none of which came back reports too late or the error.
- **Waiting notices are visible.** While notices wait their turn the shown one carries +N, a quiet 20-pixel chip whose name is 還有 N 則通知在排隊，按下顯示下一則 (N more notices waiting); pressing it shows the next and puts the shown one at the back of the queue, its action kept. The pointer or focus resting on the notice holds it at most 15 seconds while another waits; then the same rotation happens. A running request is never rotated past, and nothing is dropped.
- **The footer never squeezes its sentence.** With nothing to resolve, the footer's row drops to one column: its sentence takes the whole width and the disabled 全部標為已解決（0） goes under it, at most two lines in a 360-pixel rail. With something to resolve the row keeps its two columns (section 27).
- **English dispatch words.** The button that starts a dispatch keeps its pinned verb, Send to <agent> and Send with a note…; everything after it says dispatch and comment: Dispatched N comments to <agent>., Dispatched N comments to <agent> again., Cancel dispatch, Cancel dispatch (N), Dispatch again, Canceled the dispatch to <agent>: N comments back in Open., Resolve all open comments (N), Resolved N comments., Reopened N comments., No comments to dispatch to an agent, Send N comments, and the note dialog says the comments in this dispatch; thread, send as a noun and annotations no longer appear in the dispatch flow. Status names start with a capital letter (Open, Resolved). Traditional Chinese is unchanged except the queued 復原 notice, which now names the agent: 已取消交給 <Agent> 的派工，N 則留言回到未解決。
- **No hover send after a pointer cancel.** After a pointer cancel the panel keeps every card's hover-only send hidden, unless the card is selected or holds focus, until the pointer moves more than 4 pixels, so the card left under the pointer does not sprout a send.

```yaml
  - id: UXR-049
    kind: behavior
    behavior: In Annotate, while the comments rail is shown the dispatch notice is a row of the rail right after the comment list in the DOM and in Tab order, covers no card and is not positioned by measurement, floating at the window's bottom only while the rail is closed; N moves focus to the shown notice and does nothing without one, and is listed in the keyboard shortcuts; Escape elsewhere in the panel closes a shown notice and keeps focus; a send's Undo that calls back only part of the send says how many comments came back and how many stayed with the agent and offers Dispatch again for the part that came back; notices waiting their turn show as +N and the pointer or focus holds the shown one at most 15 seconds while another waits; with nothing to resolve the footer's sentence takes the whole line, at most two lines in a 360-pixel rail, with Resolve all under it; the English dispatch flow says dispatch and comment and status names start with a capital; the Traditional Chinese queued Undo notice names the agent; and after a pointer cancel no hover-only send appears until the pointer moves.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: board-critique-round9}
    acceptance:
      behavior: {id: UXR-049-B, description: "At 1600 by 1000 pixels with two open comments and an agent named 審閱 Agent the cards' status reads Open; after Send to agent the notice reads Dispatched 2 comments to 審閱 Agent., data-anchored true, is the comments panel's child right after the comment list and right before the footer, ends on the footer's top, starts at or below the list's bottom, spans the panel's left and width and has no style attribute; Tab from the last card's Reply focuses the notice's Undo; N from that Reply focuses Undo; Escape from that Reply closes the notice, keeps focus on Reply and Annotate; N with no notice keeps focus; the keyboard shortcuts list Go to the dispatch notice with N; a pointer Cancel dispatch (2) reads Canceled the dispatch to 審閱 Agent: 2 comments back in Open. and the card under the pointer shows no send until the pointer moves; two card sends merge into Dispatched 2 comments, the agent claims and delivers the older over the API, and Undo reads Canceled part of the dispatch to 審閱 Agent: 1 comment back in Open, 1 already delivered and could not be called back. with Dispatch again, which reads Dispatched 1 comment to 審閱 Agent again.; with both held Resolve all open comments (0) is disabled, the footer row has data-resolve-none true, its sentence takes at most two lines in a rail of 340 to 380 pixels and the button sits under it."}
      failure: {id: UXR-049-F, description: "In Traditional Chinese at 700 by 900 pixels a card send's notice 已把 1 則留言交給審閱 Agent。 is a row of the comments drawer right after the list and before the footer; closing the drawer floats it, data-anchored false, within 24 pixels of the window's bottom, and opening it puts it back; at 1600 by 1000 pixels a pointer 取消派工 of another comment's dispatch queues behind the send notice, which shows +1 named 還有 1 則通知在排隊，按下顯示下一則; with the pointer resting on the notice the queued 已取消交給審閱 Agent 的派工，1 則留言回到未解決。 shows within 25 seconds still +1 with 復原, and +1 brings the send notice back; a queued 復原 reads 已取消交給審閱 Agent 的派工，1 則留言回到未解決。; two merged card sends with the older delivered over the API make 復原 read 已取消交給審閱 Agent 的部分派工：1 則留言回到未解決，1 則已送達、無法撤回。 with 重新派工, which reads 已重新把 1 則留言交給審閱 Agent。; with both held 全部標為已解決（0） is disabled under a sentence of at most two lines; the shortcuts list 跳到派工通知 with N; and the English page then offers Cancel dispatch and Resolve all open comments (0)."}
    deployments: [local]
    status: verified
    depends_on: [UXR-047, UXR-048]
    evidence:
      - deployment: local
        tests: [UXR-049-B, UXR-049-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-06T18:41:03.599Z"
```

## 34. Quiet review

<a id="quiet-review"></a>

Added December 7, 2026 (Backlog ARTSV-54). The owner asked for Review to look quiet and professional, the chrome stepping back so the document leads, and found the step from the board to the document harsh: a flat white rectangle cut out of a dark dotted board. This section changes the board's sheet, Review's title bar, the Reading bottom bar and the board's left panel in Reading and Annotate. It supersedes section 4's shortcut hints in the bottom bar (UXR-011), section 8's printed `T` hint on the catalog trigger (UXR-025), section 13's head hints that step aside below 1180 pixels (UXR-028), section 10's frosted cards (UXR-026, ARTSV-27) for the outline and status cards, and DESIGN.md's One Fill Rule on Review, which now has no filled button. The document inside the frame, its colours, the title's face, the dark stage token and the outline's current-section mark are unchanged; the sheet as long as the document is ARTSV-55.

- **The sheet is paper (UXR-050).** The sheet has a one-pixel hairline edge, three soft shadows from near to far and rounded corners, 8 pixels (6 in Borderloop). Around it a halo one step lighter than the board, opaque at the paper's edge, puts a middle brightness between the dark board and the white page; in the light scheme the halo is paler than the board and the shadows lighter. The halo and the shadows are spent within 16 pixels of the paper, inside the 24-pixel Board Rule gutter: when the paper is centred 24 pixels from the board's edge, as on a 1440-pixel screen with the comments open, the board viewport clips nothing of them, so the board meets the left panel and its bottom edge with no step in brightness. (A halo that reached 128 pixels out lit the whole viewport there and moved the hard edge from the paper to the viewport's border.) Under them the sheet carries one more shadow in the board's own colour, opaque at the paper's edge and gone about 192 pixels out; it covers the grid's dots near the paper and lets them back with distance, so the grid fades toward the paper and far from it the grid is unchanged, and since it matches the board, clipping it leaves no seam. Being the sheet's own shadows, the halo and the fade move with the sheet when the board scrolls, zooms or is dragged in free view, with no mask over the document, no measured position and no per-frame loop. Each palette defines --sheet-edge, --sheet-shadow, --sheet-halo and --sheet-radius for day and night, from its existing tokens; the board-coloured layer uses the palette's --color-surround. Every length divides by the zoom, which the board hands to CSS as --as-board-scale, so the edge stays one screen pixel and the corner its size at every zoom from 40% to 200%.
- **No printed keys.** The title bar (目錄 T, 版本 V, 資訊 I, 留言 C) and the Reading bottom bar (← → 切換, T 目錄, C 留言, V 版本) print no shortcut hints. Every shortcut still works; each control names its keys in its tooltip, 目錄（T 或 [） (Catalog (T or [)), 留言（C 或 ]）, 資訊（I）, the version's name followed by （V）, and the bottom bar's Previous and Next as 上一個 Artifact（← 或 K） and 下一個 Artifact（→ 或 J）, and in aria-keyshortcuts; the keyboard shortcuts (?) still list every key.
- **No count of none.** The catalog and comments buttons show a count only above zero: 目錄 2, but 目錄 with no artifacts; 留言 1, but 留言 with no open comment.
- **One accent.** Send to agent, in Reading and as the board's lent split button, and Connect agent in its place, is a line in the accent: no fill, the accent's hairline and words at the button standard's 13px/500, the accent's soft wash on hover. It stays the strongest control by its colour, the only accent in the title bar. No other control in the title bar is filled with the accent; the accent is otherwise left to chosen states, and the version number reads in ink in every palette.
- **Space, not frames.** The title bar's line buttons lose their own hairline and keep the hover fill: the catalog, the catalog stepper, the name, the version and Info on the left, the mode and the actions on the right, the groups apart by the free space between them, with a wider step after the mode and before Send to agent. Info stays with the document's own facts on the left, so the phone's two rows (UI-11) are unchanged; on a phone a title-bar button whose words step aside for its icon, with no count beside it, is a 32-pixel square like More, and the 請在桌機標註 note sets in the 12-pixel caption on 16-pixel lines and is the one item of that row that gives way: it takes the room the buttons leave and wraps onto a second line inside their 32 pixels, so the actions end at the right edge and the second row stays one row at 390 pixels in every palette whatever the platform's fonts measure, and Borderloop keeps the Reader board (UXR-035). The board's left panel is a flat side panel: the board controls, the outline and the status groups have no fill, frame or blur, and are apart by space and a small 12-pixel heading in the subtle ink (ink-2), which keeps AA on the stage in every palette. Fields and menu triggers keep their own boundaries, the focus ring stays the 2-pixel ring, and every control keeps its 32-pixel height and its 44-pixel touch target.

```yaml
  - id: UXR-050
    kind: behavior
    behavior: In Review the board's sheet has a hairline edge, layered shadows and 6- to 8-pixel corners that keep their on-screen size at every zoom and in free view, inside a halo a step lighter than the board that is spent within the 24-pixel gutter, over a board-coloured layer that fades the grid toward the paper, both moving with it, with per-palette values for the light scheme and Borderloop; the title bar and the Reading bottom bar print no shortcut hints while every shortcut works and is named in the control's tooltip, its aria-keyshortcuts and the keyboard shortcuts; the catalog and comments buttons show no count of zero; Send to agent and Connect agent are a line in the accent and no other title-bar control is filled with it; the title bar's line buttons have no hairline of their own and the board's left panel has no card fill, frame or blur, with the focus ring and control heights kept.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: quiet-review}
    acceptance:
      behavior: {id: UXR-050-B, description: "At 1600 by 1000 pixels in English, in the dark and the light scheme, Reading's sheet has at least five shadow layers starting with a one-pixel ring, a corner of 6 to 8 pixels, overflow clip and no style attribute; its layer before last is an opaque halo whose spread and blur add up to at most 16 pixels and whose colour is lighter than the board and darker than white, and its last layer is opaque, in the board's own colour and blurred at least 64 pixels; read from a screenshot, the grid's dots vary down a 48-pixel strip far from the paper and vary less than half as much within 14 pixels of it, and the board 4 to 12 pixels from the paper is lighter than far away; the title and bottom bars hold no kbd and no hints group, and Catalog, Version, Info, Comments, Previous and Next carry aria-keyshortcuts and a title ending in their keys; the catalog trigger has no border colour, is 32 pixels tall and draws a solid 2px focus ring; the left panel's groups have no fill, blur or border; the catalog counts 2 and Comments 1, and the uncommented artifact's Comments has no count and is named Comments; Send to agent has no fill, a one-pixel accent border and accent words at 32 pixels and nothing else in the title bar is filled with the accent; arrows, J and K step, T, [, C, ], V and I toggle their drawers, A switches the mode, ? lists every key and F enters and leaves full screen; in Annotate with an agent the lent split send is the same line, and at 70% in free view after a 50-pixel move the corner is 8 screen pixels and the edge one screen pixel."}
      failure: {id: UXR-050-F, description: "In Traditional Chinese at 1600 by 1000 pixels, in both schemes, the paper and halo hold as in UXR-050-B, the catalog is titled 目錄（T 或 [）, the uncommented artifact's 留言 has no count and is named 留言, 交給 Agent and, with no agent in Annotate, 連接 Agent are lines in the accent, the left panel is flat, and typing T into a comment field types T and leaves the catalog closed; at 1440 by 900 pixels in Annotate with the comments drawer open, where the centred paper sits at most 32 pixels from the board's left edge, read from a screenshot the median luminance just inside the board differs from just outside by less than 1.5 of 255 levels at its left edge and at its bottom edge, in both schemes of the reader palette and of Borderloop; in Borderloop's dark scheme zoomed to its 40% floor the corner is 6 screen pixels and the halo is lighter than the board; at 700 by 900 pixels in English the title bar holds no kbd, Connect agent is a line, the sheet keeps its five layers and the page does not scroll sideways."}
    deployments: [local]
    status: verified
    depends_on: [UXR-011, UXR-026, UXR-028, UXR-049]
    evidence:
      - deployment: local
        tests: [UXR-050-B, UXR-050-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-07T09:45:15.854Z"
```

## 35. Reading width

<a id="reading-width"></a>

Added December 8, 2026 (Backlog ARTSV-56). The owner found Wide too narrow for reading wide documents and asked for a wider Wide and a way to set any width. This section changes the board's width menu in Reading and Annotate. It supersedes section 15's Wide row and its 1040-pixel cap for Wide (ARTSV-33, UXR-030), and the Wide 1040px wording of sections 26 and 27 (UXR-041, UXR-042). Narrow (560 px, cap 840 px) and Original (780 px, cap 1040 px) are unchanged.

- **Wide is 1280 pixels (UXR-051).** Wide lays out at 1280 pixels and its display cap is 1280 pixels, so it still never magnifies past its own layout. The 1040-pixel field-of-view reasoning of section 15 still holds for Original's cap; for Wide the owner chose more width over keeping the sheet inside the central field of view, since a wide table or dashboard is read by moving the eyes across it anyway. Where the board is narrower than 1280 pixels plus its 48-pixel surround, as at 1440 pixels with the cards column open, Wide lays out at the board's width and zoom reaches the 1280-pixel cap.
- **Custom width.** Under the three widths the menu holds 自訂寬度 (Custom width): a slider from 480 to 1600 pixels on a 20-pixel step with its visible label and its current value in pixels beside it. Moving it changes the sheet's width at once; arrow keys move it 20 pixels and Home and End go to either end; its accessible value reads in pixels (1360px). A custom width is its own display cap. While a custom width is chosen the menu's button reads 自訂寬度 1360px (Custom width 1360px) and no preset is pressed; a slider value equal to a preset is that preset, pressed and named as such. The slider is drawn in the menu's own ink, rule and type, with no new colour, in every palette and scheme.
- **Kept in this browser.** The chosen width, preset or custom, is kept in this browser's local storage under `artifact-server.review.board-document-width` and survives a reload. A stored value that is not a number starts at Original 780px; a number outside 480 to 1600 is held to the nearer end, and one off the 20-pixel step goes to the nearest step. Storage that cannot be read starts at Original; a width that cannot be stored still applies for this tab. Neither shows an error.
- **Narrow windows.** As before, on a board narrower than the chosen width plus 48 pixels the sheet lays out at the board's width less 48 pixels and the page never scrolls sideways; at 760 pixels and below the width menu's button and the slider say a custom width wider than the board is shown at the narrower width (UXR-048).

```yaml
  - id: UXR-051
    kind: behavior
    behavior: In Review the board's Wide width lays out at 1280 pixels with a 1280-pixel display cap, and the width menu adds a labelled Custom width slider from 480 to 1600 pixels on a 20-pixel step that sets the sheet's width at once and is its own cap; the chosen width is kept in the browser across reloads, unreadable or nonsense storage starts at Original 780 pixels without an error, and a board narrower than the width shrinks the sheet to fit with no sideways scroll.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: reading-width}
    acceptance:
      behavior: {id: UXR-051-B, description: "At 1440 by 1000 pixels in English the width starts at Original 780px; Wide lays out at the board's width (less than 1280 there) and zoomed to its limit is 1280 pixels wide, with no sideways scroll; at 1920 pixels Wide lays out at 1280 pixels; the Document width menu offers Narrow 560px, Original 780px and Wide 1280px and a slider named Custom width with minimum 480, maximum 1600, step 20, value text 1280px and a visible 1280px; four ArrowRight presses make it 1360px, nothing pressed, the button Custom width 1360px and the sheet 1360 pixels wide; four ArrowLeft presses press Wide 1280px; after a reload the button reads Custom width 1360px, the sheet is 1360 pixels and storage holds 1360, with no page or console error; in Traditional Chinese the button reads 自訂寬度 1360px, the slider is named 自訂寬度 and the presets read 窄版寬度 560px, 原始寬度 780px and 寬版寬度 1280px."}
      failure: {id: UXR-051-F, description: "A stored width of abc starts at Original 780px with a 780-pixel sheet, 99999 at Custom width 1600px, 1371 at Custom width 1380px and -5 at Custom width 480px, with no page or console error; with reading and writing the width's storage key throwing, Review starts at Original 780px and Wide still applies for the tab without an error; at 1024 pixels End on the slider sets Custom width 1600px, the sheet is the board's width less 48 pixels and the page does not scroll sideways; at 390 by 844 pixels with 1600 stored the width button is described Custom width 1600px and Wider than the window: shown at the board's width less 48, the sheet is that wide and the page does not scroll sideways."}
    deployments: [local]
    status: verified
    depends_on: [UXR-030, UXR-042, UXR-048]
    evidence:
      - deployment: local
        tests: [UXR-051-B, UXR-051-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-07T18:56:31.837Z"
```

## 36. Dark board and sheet margin

<a id="dark-board"></a>

Added December 8, 2026 (Backlog ARTSV-57). The owner found the night board too dark: a near-black #050B11 board under a white document made the step from board to page the harshest edge on the screen, the paper ran to the bottom of the board on some views so its lower corners were lost, and in Annotate a thin blue frame sat inside the document. This section changes the board's night colours, the sheet's lower margin and the document's focus and Annotate marks. It supersedes section 34's "the dark stage token ... unchanged" and its night halo "one step up toward the panel" (UXR-050) for the dark scheme. The light scheme, the corner radii (8 pixels, 6 in Borderloop), the hairline edge, the halo's 16-pixel reach, the board-coloured fade layer and UXR-050's 1.5-level seam limit are unchanged.

- **The night board is one step above the panels (UXR-052).** In the dark scheme the board, and the review surround it lies on, is a step lighter than the chrome instead of a pit below it: Reader #15212C, just above the drawers' #12202B and the bars' #0D1923; Borderloop #1C1F28, above its bars' #15171E; and the Plannotator base palette's oklch(0.215 0.02 260), above its paper at 0.15 and its raised paper at 0.2 lightness. The left panel stays flat on the board (section 34), so the board still meets it with no step. The halo is the board mixed 10% toward the ink, a step lighter than the board and still spent within 16 pixels; the paper's shadow is the palette's deepest paper, darker than the board; the board-coloured fade layer follows the board. The grid's dots and lines are softer at night (--board-dot at 10% and --board-line at 3.5% of the same grey, from 22% and 7%), so a dot is only a little lighter than the board, about 12 of 255 levels where it was about 30.
- **The sheet's own ground is a soft white.** Each night palette's --color-sheet is a soft white, Reader #F5F7F9, for what Review itself paints as paper. The document's page is the artifact's own: an artifact that paints its body white, and one the browser shows on its light canvas because it does not support a dark scheme, still read on their own white. Review does not inject styles into the artifact, tint it or lay a filter over it, since a tint would lower the contrast of an author's own grey text below what the author chose.
- **The paper ends above the board's bottom.** The sheet always ends the board's 24-pixel padding above the bottom of the board's visible area, as it starts 24 pixels below its top, so all four rounded corners show: at every zoom from 40% to 200%, at every width up to Custom width 1600px, and in free view, where moving the paper down shortens it by the same distance (never below 160 pixels on screen) instead of running it past the board's bottom edge. The document still scrolls inside the paper. The paper clips everything inside it to its rounded corners, the document's own scrollbar included, so nothing sticks out past a corner; the scrollbar belongs to the artifact's document and is not restyled.
- **No frame inside the paper.** The document viewer's 2-pixel accent ring, drawn inside the document while Annotate is armed, is not drawn; the title bar's pressed Annotate already says which mode is on. Keyboard focus on the document is drawn outside the paper instead: when Tab moves focus into the document, the paper gets a 2-pixel ring in the focus colour 3 pixels outside its edge, kept one screen pixel size at every zoom; a pointer click into the document draws no ring, and focus leaving the document removes it.

```yaml
  - id: UXR-052
    kind: behavior
    behavior: In Review's dark scheme the board is a step lighter than the bars and drawers (Reader #15212C, Borderloop #1C1F28) with a lighter halo, a darker shadow and softer grid dots, and each palette's sheet ground is a soft white without touching the artifact; the paper always ends 24 pixels above the board's visible bottom so its four 8-pixel (Borderloop 6-pixel) corners show at every zoom, in free view and at a 1600-pixel width, clipping the document and its scrollbar to the corners; no accent frame is drawn inside the paper in Annotate, and Tab into the document draws a focus ring outside the paper; the light scheme is unchanged.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: dark-board}
    acceptance:
      behavior: {id: UXR-052-B, description: "At 1440 by 900 pixels in the Reader dark scheme the board is within 3 levels per channel of #15212C, lighter than the title bar and the open catalog drawer, and --color-sheet is #F5F7F9; read from a screenshot, the grid's dots rise 1 to 14 levels above the board; the paper starts and ends at least 24 pixels from the board's top and visible bottom, its four corners are 8 screen pixels with overflow clip, the outermost pixel of each corner is board, not paper, and the page does not scroll sideways; in Annotate the viewer's armed ring is hidden, no element inside the paper draws an accent box shadow, outline or border, and the pixel just inside the paper's left edge is neutral white; Borderloop's dark board is lighter than its bars and than its former #0D0F15 with the same margins and 6-pixel corners; the Reader and Borderloop light boards are rgb(225, 233, 239) and rgb(227, 229, 236) as before, with the same margins."}
      failure: {id: UXR-052-F, description: "In the Reader dark scheme at 1440 by 900 pixels, zoomed to its 40% floor the paper keeps 24 pixels of board below it and four visible 8-pixel corners; in free view after a pointer drag of 40 by 80 pixels and a Shift+ArrowDown of 50 pixels on the move handle the paper has moved by exactly that and still keeps 24 pixels below it and its corners; a pointer click into the document draws no focus ring, while Tab into the document draws a solid 2-pixel ring in the focus colour outside the paper, read from the screen 4 pixels left of the paper, which goes when a click lands outside it; at 520 by 900 pixels Original zooms to 200% with 24 pixels below the paper and 8-pixel corners; at 1920 by 1080 pixels with Custom width 1600px stored the paper is at least 1500 pixels wide with 24 pixels below it and its corners; the page never scrolls sideways."}
    deployments: [local]
    status: verified
    depends_on: [UXR-050, UXR-051]
    evidence:
      - deployment: local
        tests: [UXR-052-B, UXR-052-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-07T20:37:13.519Z"
```

## 37. Dispatch to an offline agent

<a id="offline-agent-dispatch"></a>

Added December 8, 2026 (Backlog ARTSV-58). An agent counts as connected only while its last contact is inside the 90-second presence window. A mailbox-tier agent (plain MCP, kind mcp-mailbox) makes contact only when it calls dispatch_inbox, so it is shown offline nearly all the time. Under UXR-041 the send position offered Connect agent whenever no agent was connected, so a reviewer whose only agent was a mailbox agent could never send a comment, although the server queues a dispatch for any registered agent, connected or not. This section amends UXR-041 (section 25) and the send-all table in send-all-spec.md: Connect agent replaces the send only when no agent is registered. It does not change the presence model, the 90-second window, server authorization or the dispatch states; it is the "queued for agent" mailbox honesty of agent-presence-and-bridge-spec section 4.5 carried into the send control.

- **A registered agent takes a send, connected or not (UXR-053).** When the agent list has loaded and holds at least one agent, the comments panel in Reading and the title bar's send position in Annotate (the comments footer where no title bar is shown) show the send control, never 連接 Agent (Connect agent). The Annotate footer then reads 有未解決的留言可以交給 Agent (Open comments are ready to dispatch to an agent). With no agent registered, both modes keep UXR-041 exactly: the panel's 沒有已連線的 Agent，請先連線一個再傳送。 (No agent connected — connect one to send.) with its Connect an agent link, the title bar's Connect agent, and the footer's 未解決的留言等 Agent 連線 (No agent connected).
- **Offline agents are destinations, labelled.** The send menu lists every registered agent, connected ones first, each offline one with 離線 · 留言在收件匣等它收件 (Offline — waits in its inbox). The send-with-note dialog lists them under 已連線的 Agent (Connected agents), or under Agent (Agents) when any listed agent is offline, connected first; an offline row is selectable and reads 離線，最後出現於 <時間>，留言會在收件匣等它收件 (Offline, last seen <time> — waits in its inbox until it checks in). A send to an offline agent creates an ordinary queued dispatch, and the send notice is the mailbox one: 已排入 <Agent> 的佇列，它下次報到時就會接手。 (Queued for <Agent> — it picks this up when it next checks in.).
- **Which agent the main action names.** The remembered destination keeps the UXR-041 and SND-002 rule that it never falls through silently. Remembered and connected, it is the destination. Remembered and offline while another agent is connected, the main action stays disabled with <Agent> 已中斷連線，改選其他 Agent (<Agent> disconnected — pick another), because a connected agent could take the work now and silently queuing it in an inbox would be the less honest choice. Remembered and offline with no agent connected, it is the destination, since there is nothing better to pick. With nothing remembered, the one connected agent is the destination; with none connected, the one registered agent; otherwise the main action names no agent and the menu chooses. An enabled send to an offline agent carries <Agent> 目前離線，留言會在收件匣等它收件。 (<Agent> is offline — the comments wait in its inbox until it checks in.) beside it, or as its accessible description where the reason is hidden; it does not disable the send. The dialog preselects the remembered connected agent, else the first connected, else the remembered agent, else the first listed.
- **Waiting for the inbox.** Threads dispatched while no agent is connected show the existing offline waiting state (UXR-046) with new words: the waiting control reads 排隊中，等 Agent 收件 (Queued · Waiting for the agent to check its inbox), its description and the Dispatched view's line say the comments wait in the inbox until the agent checks in, and the line keeps Connect agent beside it. When the agent calls dispatch_inbox with claim, it receives the bundle as before, its presence turns connected and the waiting control moves on to Agent working (Agent 處理中).

```yaml
  - id: UXR-053
    kind: behavior
    behavior: When at least one agent is registered, connected or not, Review's comments panel and Annotate's send position show the send control instead of Connect agent; the send menu and the send-with-note dialog list offline agents as selectable destinations labelled offline, connected agents first; a send to an offline agent queues an ordinary dispatch, the threads show the waiting-for-inbox state, and the agent's next dispatch_inbox claim takes the bundle; a remembered offline agent asks for another only while a connected agent exists; with no agent registered Connect agent replaces the send as UXR-041 specifies.
    owner: web-application
    source: {file: review-refinements-spec.md, anchor: offline-agent-dispatch}
    acceptance:
      behavior: {id: UXR-053-B, description: "With one mailbox agent registered over dispatch_inbox and aged past the presence window, Reading's comments panel offers Send all open (2) to Mailbox Claude, enabled and described as offline with the inbox wait, with no Connect an agent; the send-with-note dialog's legend reads Agents and its row is enabled, preselected and reads Offline, last seen ... — waits in its inbox until it checks in; in Annotate the title bar offers Send to Mailbox Claude and no Connect agent, the footer reads Open comments are ready to dispatch to an agent, and sending shows Queued for Mailbox Claude and creates one queued dispatch to that agent holding both threads; the waiting control reads Queued · Waiting for the agent to check its inbox (排隊中，等 Agent 收件 in Traditional Chinese) and the Dispatched view says the comments wait in its inbox; a dispatch_inbox claim over /mcp returns that dispatch with both threads, the dispatch turns claimed and the control reads Agent working."}
      failure: {id: UXR-053-F, description: "With no agent registered the Reading panel shows No agent connected — connect one to send. with Connect an agent and no send button, and Annotate's title bar shows Connect agent and no send, its footer No agent connected; with two mailbox agents registered and offline and none remembered, Send to agent is disabled and the menu lists both with Offline — waits in its inbox; choosing South queues one dispatch to South only, North's claim returns nothing and South's claim returns both threads; once North checks in again and South is remembered but offline, Send to South mailbox is disabled with South mailbox disconnected — pick another and no dispatch is created."}
    deployments: [local]
    status: verified
    depends_on: [UXR-041, UXR-046, SND-002, BRP-002]
    evidence:
      - deployment: local
        tests: [UXR-053-B, UXR-053-F]
        result: pass
        run: project/evidence/browser.json
        recorded_at: "2026-12-08T13:40:19.084Z"
```

## 38. Impeccable critique rounds

<a id="impeccable-critique"></a>

Added December 11, 2026. Three rounds of `impeccable critique` over `apps/web`.

- **A medium window folds the board (UXR-054).** From 761 to 1100 pixels the cards fold into the board controls row, as they do on a phone, so the sheet stays readable beside the comments. This moves the "above 760 pixels the controls lead the cards column" rule of UXR-042 to 1100 pixels. Drawers still overlay at 760 pixels and below.
- **An empty status card says so.** A version with no comments reads 還沒有留言 (No comments yet) instead of five zero rows.
- **Phone Files.** Search, sort, 資料夾 and 篩選 stay in view; the other filters open under 篩選. Rows carry their date and a 檔案詳情 disclosure.
- **Selection does not move the table.** The selection bar floats; its less frequent actions sit in 更多操作.
- **Failure and empty states.** A failed attention read offers 重試; a filtered list with no result offers to reset the filters; an empty attention list says what it checked rather than that everything is done.
- **Touch and keyboard.** A phone's touch pointer gets 44-pixel-tall controls; checkboxes and buttons draw their focus outline.

```yaml
  - id: UXR-054
    behavior: A medium window folds the board, a phone keeps its filters short and its controls touchable, and keyboard focus is always drawn.
```

Round 3, December 13, 2026:

- **Numbers follow the page (UXR-059).** Comment cards and margin markers are numbered by where each passage sits on the page, in Reading and in Annotate alike. The pane reports the order it resolved; until it does, a passage's stored offset orders it. Numbers are positions, not names: a comment added above an existing one pushes the numbers below it back by one. A comment whose passage is no longer on the page is listed after the placed ones and draws no marker.
- **A marker says whose it is.** Hovering or focusing a margin marker shows 留言 n：and the start of its comment. On a coarse pointer a marker is 44 pixels; elsewhere 28. Plannotator's own floating marker is not drawn.
- **The composer says which passage.** Its header names the selected words, which occurrence they are when the page repeats them (第 2 處，共 2 處) and the heading they sit under. A selection snaps to whole words. The composer has no attachment control, and Tab stays inside it until it closes.
- **The document card keeps its place.** From 1400 pixels the sheet keeps the place it has with the comments panel open, whether or not the panel is open. From 761 pixels the catalog opens over the board instead of pushing it. Annotate keeps the bottom row Reading has. Switching mode, opening or closing the comments panel and opening or closing the catalog each move the card by a layout shift of at most 0.02.

```yaml
  - id: UXR-059
    behavior: Comment cards and margin markers follow where each passage sits on the page in Reading and Annotate, a marker names its comment, the composer names the occurrence and heading, and the document card keeps its place across mode, comments panel and catalog changes.
```

## 39. File name and type on the project overview

<a id="project-file-names"></a>

Added December 11, 2026. A title is chosen by the publisher and need not say what the file is.

- **The file name shows under the title (UXR-055).** Each row of the overview's file table names the current version's entry file. A row whose title already is that name does not repeat it. A long name is cut with an ellipsis and keeps the full path as its tooltip.
- **A type column.** The table names each file's kind (Markdown, HTML, Site, PDF and so on). On a phone the column is left out and the file name's extension carries it.
- **The file list answers the entry path.** `GET /api/v1/files` and `file_search` carry `entryPath` for each item.

## 40. File name on the Files page, and upload types from the file name

<a id="files-file-names"></a>

Added December 12, 2026.

- **The Files page names the file too (UXR-056).** Each row of the Files table names the current version's entry file under the title, as the project overview does. A row whose title already is that name does not repeat it. A long name is cut with an ellipsis and keeps the full path as its tooltip, and a phone keeps the line without scrolling sideways.
- **An upload's type comes from its extension (UXR-057).** A file added through the web application declares the media type its file name's extension names, from the same table the CLI uses, so a file previews the same way however it arrives. The browser's own type, which is often empty or plain text for project files, is used only for an extension the table does not know; a file with neither is stored as `application/octet-stream`.
