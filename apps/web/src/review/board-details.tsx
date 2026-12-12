import {useEffect, useId, useRef, useState} from "react";
import {ArrowDown01Icon, Cancel01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import type {ArtifactVersion, CommentThread, Version} from "@/api/client";
import {formatBytes, formatTimestamp} from "@/lib/presentation";
import {readerText} from "@/i18n/messages/reader";
import {defineMessages} from "../i18n/locale.ts";
import {reviewProtocolVersion, type ReviewAnchorRect, type ReviewOutlineEntry} from "@/review-frame/protocol";
import {boardCommentsText} from "@/i18n/messages/review-board-comments";
import {commentAuthorName, principalLabel} from "./review-comments.tsx";

export const boardDetailsText = defineMessages({
  en: {context: "Document context", expand: "Expand context", collapse: "Collapse context", people: "Publisher and reviewers", history: "Version history", none: "None", outline: "Outline", cards: "Board cards", status: "Comment status", noComments: "No comments yet", close: "Close", empty: "No headings in this preview", targets: "Dispatch targets are shown on comment threads", showSections: (title: string, current: number, total: number) => `${title} ${current}/${total} · Show all sections`, hideSections: "Hide the section list", showStatuses: (label: string, count: number) => `${label} ${count} · Show comment statuses`, hideStatuses: "Hide the comment statuses"},
  "zh-TW": {context: "文件脈絡", expand: "展開脈絡", collapse: "收合脈絡", people: "發布者與審閱者", history: "版本歷程", none: "無", outline: "文件大綱", cards: "白板卡片", status: "留言狀態", noComments: "還沒有留言", close: "關閉", empty: "此預覽沒有章節標題", targets: "派工對象顯示於留言串", showSections: (title, current, total) => `${title} ${current}/${total} · 顯示全部章節`, hideSections: "收合章節清單", showStatuses: (label, count) => `${label} ${count} · 顯示留言狀態`, hideStatuses: "收合留言狀態"},
});
/**
 * The four statuses partition the version's threads (UXR-043): Open is open
 * and neither held by a dispatch nor awaiting confirmation, Dispatched is
 * held by a queued, claimed or delivered dispatch, Awaiting is open with an
 * addressed dispatch, Resolved is resolved. Every thread counts once, so the
 * four figures add up to All.
 */
export interface BoardStats {readonly open: number; readonly awaiting: number; readonly sent: number; readonly resolved: number}
/** The status card's rows are the comments' filters; All, the first row, shows every thread (UXR-042, UXR-043). */
export type BoardFilter = "all" | keyof BoardStats;
export const boardFilters: readonly BoardFilter[] = ["all", "open", "awaiting", "sent", "resolved"];
export const boardFilterCount = (stats: BoardStats, filter: BoardFilter): number =>
  filter === "all" ? stats.open + stats.awaiting + stats.sent + stats.resolved : stats[filter];

/**
 * The expanded document context: file, people, and history. The board
 * controls own the toggle, so nothing here is shown until it is opened and
 * the file name never sits above the document on its own (UXR-040).
 */
export function BoardContext({version, path, threads, versions, onVersion, people}: {
  readonly people: {readonly reviewers: readonly string[]; readonly targets: readonly string[]};
  readonly version: ArtifactVersion | null; readonly path: string | null; readonly threads: readonly CommentThread[];
  readonly versions: readonly {readonly version: Version}[]; readonly onVersion: (id: string) => void;
}) {
  const reviewers = people.reviewers.length > 0 ? people.reviewers : [...new Set(threads.map((thread) => commentAuthorName(thread.author)))];
  return <section className="as-board-context" aria-label={boardDetailsText.context} data-expanded="true">
    <div className="as-board-context__columns" id="as-board-context-details">
      <div><strong>{path ?? version?.manifest.entryPath ?? boardDetailsText.none}</strong>
        {version === null ? null : <p className="as-board-context__facts"><span>v{version.version.number}</span> <span>{readerText.bottom.files(version.manifest.entries.length)}</span> <span>{formatBytes(version.manifest.entries.reduce((sum, entry) => sum + entry.size, 0))}</span></p>}</div>
      <div><strong>{boardDetailsText.people}</strong><p>{version === null ? boardDetailsText.none : principalLabel(version.version.publisherPrincipalId)}</p><p>{reviewers.join(", ") || boardDetailsText.none}</p><p>{people.targets.join(", ") || boardDetailsText.none}</p></div>
      <div><strong>{boardDetailsText.history}</strong><ul className="as-board-context__history">{versions.map(({version: item}) => <li key={item.id}><button type="button" aria-current={item.id === version?.version.id ? "true" : undefined} onClick={() => onVersion(item.id)}>v{item.number} <time dateTime={item.createdAt}>{formatTimestamp(item.createdAt)}</time></button></li>)}</ul></div>
    </div>
  </section>;
}

const scrollTo = (id: string) => {
    document.querySelector<HTMLIFrameElement>("#review-preview .as-artifact-frame")?.contentWindow?.postMessage({id, type: "as-review-outline-scroll", v: reviewProtocolVersion}, window.location.origin);
  };

/**
 * The outline card belongs to the board in both modes; the comment status
 * card is part of the review layer and shows only in Annotate (ARTSV-33).
 */
export function BoardCards({outline, stats, showStatus, filter, onFilterChange, onSpaceChange, onStatusChange}: {readonly outline: readonly ReviewOutlineEntry[]; readonly stats: BoardStats; readonly showStatus: boolean; readonly filter: BoardFilter; readonly onFilterChange: (filter: BoardFilter) => void; readonly onSpaceChange: (visible: boolean) => void; readonly onStatusChange?: (open: boolean) => void}) {
  const [contents, setContents] = useState(true);
  const [status, setStatus] = useState(true);
  // With no comment yet the status card has nothing to count, so it is not
  // drawn at all: the comments panel's own empty state is the one message.
  const hasComments = boardFilterCount(stats, "all") > 0;
  const statusCardShown = showStatus && hasComments;
  useEffect(() => onSpaceChange(contents || (statusCardShown && status)), [contents, statusCardShown, status, onSpaceChange]);
  useEffect(() => onStatusChange?.(statusCardShown && status), [onStatusChange, statusCardShown, status]);
  // The outline keeps the current section in its own view, so the narrow
  // card's one row shows where the reader is rather than the title the bar
  // already carries (UXR-044). Only the outline scrolls, never the page.
  const outlineNav = useRef<HTMLElement>(null);
  const activeId = outline.find((entry) => entry.active)?.id ?? null;
  useEffect(() => {
    const nav = outlineNav.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="location"]');
    if (nav === null || nav === undefined || current === null || current === undefined) return;
    if (current.dataset["titleEntry"] === "true" || current.offsetParent === null) {
      nav.scrollTop = 0;
      return;
    }
    const top = current.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
    if (top < nav.scrollTop || top + current.offsetHeight > nav.scrollTop + nav.clientHeight) nav.scrollTop = top;
  }, [activeId]);
  // At 760 pixels and below the outline is a disclosure, 目前章節 ▾ n/N
  // (UXR-045): the collapsed card keeps its one row, the current section,
  // and the toggle drops the same navigation down to list every section.
  // Wide screens hide the toggle and show the whole outline as before.
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const sectionsToggle = useRef<HTMLButtonElement>(null);
  const outlineId = useId();
  const statusHintId = useId();
  const titleEntry = outline.length > 1 && outline[0]?.level === 1;
  const sections = titleEntry ? outline.slice(1) : outline;
  const sectionIndex = Math.max(0, sections.findIndex((entry) => entry.active));
  const sectionTitle = sections[sectionIndex]?.title ?? "";
  useEffect(() => {
    if (!sectionsOpen) return undefined;
    const outside = (event: PointerEvent) => {
      const card = outlineNav.current?.closest("section");
      if (event.target instanceof Node && card?.contains(event.target) !== true) {
        card?.style.removeProperty("min-height");
        setSectionsOpen(false);
      }
    };
    // Escape closes the open list wherever focus is, before the board's own
    // Escape (switch mode) sees it (UXR-046).
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      outlineNav.current?.closest("section")?.style.removeProperty("min-height");
      setSectionsOpen(false);
      sectionsToggle.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [sectionsOpen]);
  const openSections = () => {
    // The card keeps its collapsed height while the list drops over the
    // sheet, so nothing below it moves.
    // Folded into the board controls (UXR-046) the card is only its toggle,
    // and the list drops below it, so there is no height to hold.
    const card = outlineNav.current?.closest("section");
    if (card?.closest(".as-board__controls") === null) card.style.setProperty("min-height", `${card.getBoundingClientRect().height}px`);
    setSectionsOpen(true);
    requestAnimationFrame(() => {
      const nav = outlineNav.current;
      (nav?.querySelector<HTMLElement>('[aria-current="location"]:not([data-title-entry="true"])') ?? nav?.querySelector<HTMLElement>('button:not([data-title-entry="true"])'))?.focus();
    });
  };
  const closeSections = (returnFocus: boolean) => {
    outlineNav.current?.closest("section")?.style.removeProperty("min-height");
    setSectionsOpen(false);
    if (returnFocus) sectionsToggle.current?.focus();
  };
  // At 760 pixels and below the status card folds into the board controls
  // as one trigger naming the chosen row and its count (UXR-046); the rows
  // drop below it on demand, the same filters as on a wide screen.
  const [statusesOpen, setStatusesOpen] = useState(false);
  const statusesTrigger = useRef<HTMLButtonElement>(null);
  const statusGroup = useRef<HTMLDivElement>(null);
  const statusGroupId = useId();
  useEffect(() => {
    if (!statusesOpen) return undefined;
    const outside = (event: PointerEvent) => {
      const card = statusGroup.current?.closest("section");
      if (event.target instanceof Node && card?.contains(event.target) !== true) setStatusesOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setStatusesOpen(false);
      statusesTrigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [statusesOpen]);
  const openStatuses = () => {
    setStatusesOpen(true);
    requestAnimationFrame(() => statusGroup.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus());
  };
  const closeStatuses = (returnFocus: boolean) => {
    setStatusesOpen(false);
    if (returnFocus) statusesTrigger.current?.focus();
  };
  const close = <HugeiconsIcon aria-hidden="true" icon={Cancel01Icon} size={14} strokeWidth={1.8} />;
  // The same trailing chevron as the width and zoom menus (UXR-047).
  const chevron = <HugeiconsIcon aria-hidden="true" className="as-board__chevron" icon={ArrowDown01Icon} size={14} strokeWidth={1.8} />;
  return <aside className="as-board-cards" aria-label={boardDetailsText.cards}>
    {contents ? <section data-card="outline" data-outline-expanded={sectionsOpen} data-outline-empty={sections.length === 0}><header><strong>{boardDetailsText.outline}</strong><button type="button" className="as-board-cards__close" aria-label={`${boardDetailsText.close} ${boardDetailsText.outline}`} onClick={() => setContents(false)}>{close}</button></header>
      <div className="as-board-outline__row">
        <nav aria-label={boardDetailsText.outline} id={outlineId} ref={outlineNav} tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Escape" && sectionsOpen) {
              event.preventDefault();
              event.stopPropagation();
              closeSections(true);
            }
          }}
        >{outline.length === 0 ? <p>{boardDetailsText.empty}</p> : outline.map((entry, index) => <button type="button" key={entry.id} data-level={entry.level} data-title-entry={index === 0 && titleEntry ? "true" : undefined} aria-current={entry.active ? "location" : undefined} onClick={() => {scrollTo(entry.id); if (sectionsOpen) closeSections(true);}} title={entry.title}><span>{entry.title}</span></button>)}</nav>
        {sections.length > 0 ? <button type="button" className="as-board-outline__toggle" ref={sectionsToggle} aria-controls={outlineId} aria-expanded={sectionsOpen} aria-label={sectionsOpen ? boardDetailsText.hideSections : boardDetailsText.showSections(sectionTitle, sectionIndex + 1, sections.length)} onClick={() => sectionsOpen ? closeSections(false) : openSections()}>
          {/* The trigger names the current section, then n/N, then the
              board controls' one trailing chevron (UXR-047). */}
          <span className="as-board-outline__toggle-label" aria-hidden="true">{sectionTitle}</span><span className="as-board-outline__toggle-count" aria-hidden="true">{sectionIndex + 1}/{sections.length}</span>{chevron}
        </button> : null}
      </div>
    </section> : <button type="button" onClick={() => setContents(true)}>{boardDetailsText.outline}</button>}
    {/* Each row is the filter for its comments: pressing one filters the
        comments panel, pressing the chosen one again returns to All (UXR-042, UXR-043). */}
    {!statusCardShown ? null : status ? <section data-card="status" data-status-expanded={statusesOpen}><header><strong>{boardDetailsText.status}</strong><button type="button" className="as-board-cards__close" aria-label={`${boardDetailsText.close} ${boardDetailsText.status}`} onClick={() => setStatus(false)}>{close}</button></header>
      <button type="button" className="as-board-status__trigger" ref={statusesTrigger} aria-controls={statusGroupId} aria-expanded={statusesOpen} aria-label={statusesOpen ? boardDetailsText.hideStatuses : boardDetailsText.showStatuses(boardCommentsText.status[filter], boardFilterCount(stats, filter))} onClick={() => statusesOpen ? closeStatuses(false) : openStatuses()}>
        <span className="as-board-status__trigger-label" aria-hidden="true">{boardCommentsText.status[filter]}</span><span className="as-board-status__trigger-count" aria-hidden="true">{boardFilterCount(stats, filter)}</span>{chevron}
      </button>
      <div className="as-board-status" role="group" aria-label={boardDetailsText.status} id={statusGroupId} ref={statusGroup}
        onKeyDown={(event) => {
          if (event.key === "Escape" && statusesOpen) {
            event.preventDefault();
            event.stopPropagation();
            closeStatuses(true);
          }
        }}
      >{boardFilters.filter((key) => key === "all" || key === filter || boardFilterCount(stats, key) > 0).map((key) => <button type="button" key={key} data-status={key} aria-pressed={filter === key} aria-describedby={`${statusHintId}-${key}`} title={boardCommentsText.statusTitle[key]} onClick={() => {onFilterChange(filter === key ? "all" : key); if (statusesOpen) setStatusesOpen(false);}}><span className="as-board-status__label">{boardCommentsText.status[key]}</span> <span className="as-board-status__count">{boardFilterCount(stats, key)}</span></button>)}</div>
      {/* Each row's explanation is its accessible description as well as its
          title, so focus reaches it, not only hover (UXR-045). */}
      <div className="as-visually-hidden">{boardFilters.map((key) => <span id={`${statusHintId}-${key}`} key={key}>{boardCommentsText.statusTitle[key]}</span>)}</div></section> : <button type="button" onClick={() => setStatus(true)}>{boardDetailsText.status}</button>}
  </aside>;
}

/** Rectangles arrive in the outer frame's viewport; transforms are applied once here. */
export function BoardConnections({rects, selected}: {readonly rects: readonly ReviewAnchorRect[]; readonly selected: string | null}) {
  const svg = useRef<SVGSVGElement>(null);
  const [path, setPath] = useState("");
  const [hovered, setHovered] = useState<string | null>(null);
  useEffect(() => {
    const hover = (event: PointerEvent) => {
      const card = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-board-thread]") : null;
      setHovered(card?.dataset["boardThread"] ?? null);
    };
    document.addEventListener("pointerover", hover);
    return () => document.removeEventListener("pointerover", hover);
  }, []);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const root = svg.current?.getBoundingClientRect();
      const iframe = document.querySelector<HTMLIFrameElement>("#review-preview .as-artifact-frame");
      const marker = rects.find((rect) => rect.threadId === (hovered ?? selected));
      const card = [...document.querySelectorAll<HTMLElement>("[data-board-thread]")].find((element) => element.dataset["boardThread"] === (hovered ?? selected));
      if (root !== undefined && iframe !== null && marker !== undefined && card !== undefined) {
        const bounds = iframe.getBoundingClientRect(); const target = card.getBoundingClientRect();
        const x = bounds.left + (marker.x + marker.width) * bounds.width / iframe.clientWidth - root.left;
        const y = bounds.top + (marker.y + marker.height / 2) * bounds.height / iframe.clientHeight - root.top;
        const endX = target.left - root.left; const endY = target.top + Math.min(target.height / 2, 40) - root.top;
        setPath(target.width > 0 && bounds.width > 0 ? `M${x},${y} C${x + 48},${y} ${endX - 48},${endY} ${endX},${endY}` : "");
      } else setPath("");
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [hovered, rects, selected]);
  return <svg className="as-board-connections" ref={svg} aria-hidden="true"><path d={path} /></svg>;
}
