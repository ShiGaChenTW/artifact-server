---
version: 1
slug: "src-review"
primary_target: "src/review"
related_targets: ["src/dashboard"]
---

# Surface brief: the Artifact Server application

Scope: every screen of apps/web (Home, Files, Review with its reading board in Reading and Annotate, full screen, Trash, Linked folders, settings). Mode: Operate. Audience and job: see PRODUCT.md. Constraints: all functions and flows stay; light and dark themes stay; zh-TW default with English; CSP self-hosted fonts.

Authority: DESIGN.md (The Content-First Reader) and the code and spec it names win over this brief. Palette source of truth is `apps/web/src/themes/reader.css`; the component standard is `apps/web/src/review/styles/component-standard.css`; role tokens are `apps/web/src/theme-tokens.css`. The earlier "workbench under one lamp" direction (violet and teal on hue 260, Geist and Geist Mono) and the Workbench palette (ARTSV-11.1, rejected 2026-11-30) no longer govern any work.

## Direction contract

THESIS: A content-first reader. The artifact lies as a white paper sheet on a quiet whiteboard; the interface is ink, paper and one blue around it and never competes with it. Every page shares one top bar, one page head and one component standard, so Home, Files, Review and settings read as one tool.

OWN-WORLD: Reader palette. Ink `#0A2239` on a cool paper `#F1F6F9`, surface and top-bar steps of the same blue-grey, separated by hairline rules (never shadows on resting panes). Two blues with fixed jobs: Baltic `#176087` (night `#5DAAD4`) is the action and the link, and fills the one primary button per screen; Ocean `#1D84B5` (night rail `#53A2BE`) is focus, "you are here" and the version rail, never an action. Ok, Warn and Danger only for state. The artifact sheet stays white in both themes and is never recoloured. Source Sans 3 for words and measured facts with tabular figures; Noticia Text (with Noto Serif TC) only for the page title and readings; monospace only for code and keys. Controls 32px (28px dense), 6px corners; segmented controls with an ink-filled chosen segment; chips 20px with 4px corners. Borderloop is the second palette in the menu and fills the same role tokens; layout and components do not change with it.

STORY: The owner opens Home, sees which artifacts need them, opens one in Review, reads it on the board, switches to Annotate (標註), selects text, comments, and dispatches the comments to an agent with the one 交給 Agent control; Files and settings read as the same tool.

FIRST VIEWPORT (Review, wide window): the shared 44px top bar (mark, project selector, 首頁／檔案／審閱／專案, then language, palette, theme, 設定, 登出); the title bar (目錄 drawer toggle, in Annotate a compact ‹ n/N ›, page title in Noticia, version chip with 比較 beside it when there are two or more versions, 資訊, the 閱讀／標註 mode toggle, 分享, 留言, then the one filled Baltic control: 交給 Agent, or 連接 Agent when no agent is connected, ⋯); then the board: board controls row, the floating 文件目錄 card, the centred white sheet with at least 24px of board above it. Drawers (catalog left, comments and version information right) start closed. In Annotate the board shows exactly two bars above the sheet (title bar and board controls, with ▸ 脈絡 folding the file, people and history into the controls), no bottom bar, the 留言狀態 card as the only place comment counts appear, and the comments rail open on the right (UXR-040, UXR-041). Reading keeps the 36px bottom bar with previous/next, position, path and file facts.

FORM: Reader, the content-first reader direction (方向一：內容先行閱讀器, comp of 2026-11-25), as documented in DESIGN.md.

FINISH: unreviewed and undocumented is unfinished; a change ends with the browser checks at 390px, 760px and wide widths in light and dark, the spec and ledger updated, and DESIGN.md kept in step with the code.
