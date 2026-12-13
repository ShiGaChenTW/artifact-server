import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode} from "react";
import {ToggleGroup, ToggleGroupItem} from "@/components/ui/toggle-group";
import {Popover} from "@base-ui/react/popover";
import {ArrowDown01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {defineMessages} from "../i18n/locale.ts";
import "./review-board.css";
import {readReviewMode, writeReviewMode, type ModeStorage, type ReviewMode} from "./review-mode.ts";
import {resizeText, useStoredWidth, WidthHandle, type WidthBounds} from "./resizable-width.tsx";
import {boardDetailsText} from "./board-details.tsx";

const cardsWidthKey = "artifact-server.review.board-cards-width";
// 216px keeps a 1440px window's sheet at the 780px Original width beside the
// 360px comments panel, so the width menu and the zoom read the same sheet (UXR-058).
const cardsWidthBounds: WidthBounds = {initial: 216, max: 480, min: 160};

export const boardText = defineMessages({
  en: {context: "Context", board: "Board view", view: "Document position", centered: "Centered", free: "Free view", width: "Document width", widthOption: {narrow: "Narrow", original: "Original", wide: "Wide"}, customWidth: "Custom width", viewMenu: "View", widerThanWindow: (shown: number) => `Wider than the window: shown at ${shown}px`, shownAt: (shown: number) => `shown ${shown}px`, fit: "Fit width", zoom: "Zoom", move: "Move document (arrow keys)", reset: "Reset position"},
  "zh-TW": {context: "脈絡", board: "白板檢視", view: "文件位置", centered: "置中", free: "自由視角", width: "文件寬度", widthOption: {narrow: "窄版寬度", original: "原始寬度", wide: "寬版寬度"}, customWidth: "自訂寬度", viewMenu: "檢視", widerThanWindow: (shown) => `大於視窗，以 ${shown}px 顯示`, shownAt: (shown) => `顯示 ${shown}px`, fit: "符合寬度", zoom: "縮放", move: "移動文件（方向鍵）", reset: "重設位置"},
});

/**
 * Each document width is a layout width (what the artifact lays out at) and a
 * display cap (the widest the sheet may ever look on screen, after zoom). The
 * reasons are in review-board-spec.html, Document widths, and the product
 * spec's Reading width (UXR-051): Narrow is a prose measure and only magnifies
 * to 150%, so it never outgrows Original's layout; Original stops at 1040px;
 * Wide lays out at 1280px and a custom width at whatever the reader chose, and
 * neither magnifies past its own width. Past the cap the sheet stays centred
 * and only the board around it grows (ARTSV-7.3, ARTSV-33, ARTSV-56).
 */
export const boardDocumentWidths = [
  {width: 560, cap: 840, label: "narrow"},
  {width: 780, cap: 1040, label: "original"},
  {width: 1280, cap: 1280, label: "wide"},
] as const;
type BoardWidthPreset = (typeof boardDocumentWidths)[number];
/** The custom width slider's range and step (UXR-051). */
export const boardCustomWidthBounds = {min: 480, max: 1600, step: 20} as const;
const defaultBoardWidth = 780;
export const boardWidthStorageKey = "artifact-server.review.board-document-width";
const minimumZoom = 0.4;
const maximumZoom = 2;

/** The largest zoom that keeps the sheet within its width's display cap. */
export function boardZoomLimit(width: number, documentWidth: number): number {
  const cap = boardDocumentWidths.find((candidate) => candidate.width === width)?.cap ?? width;
  return Math.max(minimumZoom, Math.min(maximumZoom, cap / documentWidth));
}

/** A chosen width held to 480–1600 on the 20px step; a width that is not a number is Original. */
export function heldBoardWidth(width: number): number {
  if (!Number.isFinite(width)) return defaultBoardWidth;
  const {min, max, step} = boardCustomWidthBounds;
  return Math.min(max, Math.max(min, Math.round(width / step) * step));
}

/** A stored width: nothing, or anything that is not a number, is Original (UXR-051). */
export function storedBoardWidth(stored: string | null): number {
  if (stored === null || stored.trim() === "") return defaultBoardWidth;
  return heldBoardWidth(Number(stored));
}

/** Unreadable storage starts at Original; a width that cannot be stored is kept for this tab. */
function useBoardWidth() {
  const [width, setWidth] = useState(() => {
    try { return storedBoardWidth(window.localStorage.getItem(boardWidthStorageKey)); } catch { return defaultBoardWidth; }
  });
  const change = useCallback((next: number) => {
    const chosen = heldBoardWidth(next);
    setWidth(chosen);
    try { window.localStorage.setItem(boardWidthStorageKey, String(chosen)); } catch { /* kept for this tab only */ }
  }, []);
  return [width, change] as const;
}

function browserStorage(): ModeStorage | null {
  try { return window.localStorage; } catch { return null; }
}

/** Unreadable storage starts in Reading; a choice that cannot be stored is kept for this tab. */
export function useReviewMode() {
  const [mode, setMode] = useState<ReviewMode>(() => {
    const storage = browserStorage();
    return storage === null ? "reading" : readReviewMode(storage);
  });
  const change = useCallback((next: ReviewMode) => {
    const storage = browserStorage();
    setMode(storage === null ? next : writeReviewMode(storage, next));
  }, []);
  return useMemo(() => ({mode, annotate: mode === "annotate", change}), [change, mode]);
}

/** The least on-screen height the sheet keeps when free view moves it far down. */
const minimumSheetHeight = 160;

/**
 * The sheet's size and place on the board. The zoom is also handed to the CSS
 * as --as-board-scale, so the paper's edge, corners, shadow and halo divide by
 * it and keep one on-screen size at every zoom (UXR-050). The sheet ends the
 * board's 24px padding above the board's bottom at every zoom, and a free-view
 * move down shortens it by the same amount, so its lower corners stay on the
 * board instead of running past its bottom edge (UXR-052).
 */
function sheetStyle(width: number, scale: number, position: {readonly x: number; readonly y: number}): CSSProperties {
  const top = Math.max(0, position.y);
  const style: CSSProperties & Record<"--as-board-scale", string> = {
    "--as-board-scale": String(scale),
    height: top === 0 ? `calc(100% / ${scale})` : `calc(max(${minimumSheetHeight}px, 100% - ${top}px) / ${scale})`,
    transform: `translate(${position.x}px, ${top}px) scale(${scale})`,
    width,
  };
  return style;
}

/**
 * Full screen has no board, but the document keeps the width the reader chose
 * there: a centred column no wider than the window, not the whole window.
 */
function fullScreenSheetStyle(width: number): CSSProperties {
  return {flex: "0 1 auto", marginInline: "auto", width: `min(${width}px, 100%)`};
}

const narrowQuery = "(max-width: 1100px)";
/** Fold the cards when the board shares a medium viewport with the comment rail. */
export function useNarrowBoard(): boolean {
  const [narrow, setNarrow] = useState(() => window.matchMedia(narrowQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(narrowQuery);
    const change = () => setNarrow(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return narrow;
}

const compactQuery = "(max-width: 600px)";
/** On a phone the board's controls fold into one View menu so they take one row. */
function useCompactBoard(): boolean {
  const [compact, setCompact] = useState(() => window.matchMedia(compactQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(compactQuery);
    const change = () => setCompact(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return compact;
}

/** Keep the child at the same React position when switching layouts. */
export function ReviewBoard({enabled, children, context, cards, cardsVisible, railObscured = false, zoomRequest, onContextExpandedChange}: {readonly zoomRequest?: {readonly id: number; readonly delta: number} | null;readonly enabled: boolean; readonly railObscured?: boolean; readonly children: ReactNode; readonly context?: ReactNode; readonly cards?: ReactNode; readonly cardsVisible?: boolean; readonly onContextExpandedChange?: (expanded: boolean) => void}) {
  const viewport = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const narrow = useNarrowBoard();
  const cardsWidth = useStoredWidth(cardsWidthKey, cardsWidthBounds);
  // Set before the first paint and before the sheet is measured below, so the
  // rail never starts at its default width and then narrows (a load shift).
  useLayoutEffect(() => {
    board.current?.style.setProperty("--as-board-cards-width", `${cardsWidth.width}px`);
  }, [cardsWidth.width]);
  const [available, setAvailable] = useState(0);
  const [width, setWidth] = useBoardWidth();
  const [zoom, setZoom] = useState(1);
  const [free, setFree] = useState(false);
  const [position, setPosition] = useState({x: 0, y: 0});
  // The document context folds into the board controls (UXR-040): one
  // "Context" toggle, with the file name and its details shown only expanded.
  const [contextExpanded, setContextExpanded] = useState(false);
  const drag = useRef<{x: number; y: number; left: number; top: number} | null>(null);
  // Keyboard focus on the document is drawn outside the paper (UXR-052).
  // Focus that moves into the artifact's frame fires no focus event here, only
  // this window's blur with the frame left as the active element; Tab sets the
  // keyboard flag and a pointer press clears it.
  const content = useRef<HTMLDivElement>(null);
  const keyboardFocus = useRef(false);
  const [documentFocused, setDocumentFocused] = useState(false);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Tab") keyboardFocus.current = true; };
    const pointer = () => { keyboardFocus.current = false; };
    const blur = () => {
      const active = document.activeElement;
      setDocumentFocused(keyboardFocus.current && active instanceof HTMLIFrameElement && content.current?.contains(active) === true);
    };
    const focus = () => setDocumentFocused(false);
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    document.addEventListener("focusin", focus);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      document.removeEventListener("focusin", focus);
    };
  }, []);
  const contextShown = enabled && context !== undefined;
  useEffect(() => onContextExpandedChange?.(contextShown && contextExpanded), [contextExpanded, contextShown, onContextExpandedChange]);
  // The first measure happens before the first paint, so the sheet is drawn at
  // its real size once instead of at one pixel and then jumping (layout shift).
  useLayoutEffect(() => {
    const element = viewport.current;
    if (element === null) return undefined;
    // The room the sheet has: the viewport less its padding beyond the board's
    // own 24px each side, which a wide screen uses to keep the comments
    // drawer's width free while it is closed (round 3, R5).
    const measure = (): void => {
      const style = getComputedStyle(element);
      const reserved = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight) - 48;
      setAvailable(element.clientWidth - Math.max(0, Number.isFinite(reserved) ? reserved : 0));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const documentWidth = available === 0 ? width : Math.min(width, Math.max(1, available - 48));
  const zoomLimit = boardZoomLimit(width, documentWidth);
  const scale = Math.min(zoom, zoomLimit);
  const zoomBy = useCallback((delta: number) => {
    setZoom((current) => Math.max(minimumZoom, Math.min(zoomLimit, Math.min(current, zoomLimit) - delta * 0.002)));
  }, [zoomLimit]);
  const appliedZoom = useRef(0);
  useEffect(() => {
    if (!enabled || zoomRequest === null || zoomRequest === undefined || appliedZoom.current === zoomRequest.id) return;
    appliedZoom.current = zoomRequest.id;
    zoomBy(zoomRequest.delta);
  }, [enabled, zoomBy, zoomRequest]);
  const changeZoom = (next: number) => setZoom(Math.max(minimumZoom, Math.min(zoomLimit, next)));
  useEffect(() => {
    const element = viewport.current;
    if (element === null || !enabled) return undefined;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomBy(event.deltaY);
    };
    element.addEventListener("wheel", wheel, {passive: false});
    return () => element.removeEventListener("wheel", wheel);
  }, [enabled, zoomBy]);
  const widthLabel = (candidate: BoardWidthPreset) => `${boardText.widthOption[candidate.label]} ${candidate.width}px`;
  const currentPreset = boardDocumentWidths.find((candidate) => candidate.width === width);
  const currentLabel = currentPreset === undefined ? `${boardText.customWidth} ${width}px` : widthLabel(currentPreset);
  const [widthMenuOpen, setWidthMenuOpen] = useState(false);
  // At 760 pixels and below a width wider than the board is said to be so,
  // with the width it is shown at, instead of promising 780px in a 700px
  // window (UXR-048); a custom width is told the same (UXR-051).
  const fitWidth = Math.max(1, available - 48);
  // The note appears wherever the sheet really is narrower than the chosen
  // width, not only on a narrow window, so the trigger never promises 780px
  // while the sheet is drawn at 700.
  const widerNote = (candidate: number) =>
    available > 0 && candidate > fitWidth ? boardText.widerThanWindow(fitWidth) : null;
  const currentNote = widerNote(width);
  // On wide screens the controls lead the cards column instead of taking a
  // full-width row above the sheet, so the sheet starts one row higher
  // (UXR-042); at 760 pixels and below they are a wrapping row again.
  const compact = useCompactBoard();
  const contextToggle = contextShown ? <button type="button" className="as-board__context-toggle" aria-label={contextExpanded ? boardDetailsText.collapse : boardDetailsText.expand} aria-expanded={contextExpanded} aria-controls={contextExpanded ? "as-board-context-details" : undefined} onClick={() => setContextExpanded(!contextExpanded)}>
        <span aria-hidden="true">{contextExpanded ? "▾" : "▸"}</span> {boardText.context}
      </button> : null;
  // Reading has no context to expand, but keeps the toggle's row in the rail,
  // unseen, so switching to Annotate does not push the controls and cards down.
  const contextRoom = enabled && !contextShown && !compact
    ? <button aria-hidden="true" className="as-board__context-toggle" disabled inert style={{visibility: "hidden"}} tabIndex={-1} type="button"><span aria-hidden="true">▸</span> {boardText.context}</button>
    : null;
  // One segmented choice, drawn like the title bar's mode group (UXR-041).
  const viewToggle = <ToggleGroup
        aria-label={boardText.view}
        className="as-board__view"
        onValueChange={(next) => {
          if (next === "free") {
            setFree(true);
          } else {
            setFree(false);
            setPosition({x: 0, y: 0});
          }
        }}
        value={free ? "free" : "centered"}
      >
        <ToggleGroupItem value="centered">{boardText.centered}</ToggleGroupItem>
        <ToggleGroupItem value="free">{boardText.free}</ToggleGroupItem>
      </ToggleGroup>;
  const widthMenuBody = <>
              {boardDocumentWidths.map((candidate) => {
                const note = widerNote(candidate.width);
                return <button type="button" className="as-more-menu__item" key={candidate.width} data-board-width={candidate.width} data-board-width-wider={note !== null ? "true" : undefined} aria-pressed={candidate.width === width} onClick={() => {setWidth(candidate.width); setWidthMenuOpen(false);}}><span className="as-board-menu__label">{widthLabel(candidate)}</span>{note === null ? null : <span className="as-board-menu__note">{note}</span>}</button>;
              })}
              {/* Any width from 480 to 1600 on a 20px step, applied while it moves (UXR-051). */}
              <div className="as-board-menu__custom" data-board-width-custom={currentPreset === undefined ? "true" : undefined}>
                <label className="as-board-menu__custom-label" htmlFor="as-board-width-custom">{boardText.customWidth}</label>
                <output className="as-board-menu__custom-value" htmlFor="as-board-width-custom">{width}px</output>
                <input id="as-board-width-custom" className="as-board-menu__range" type="range" min={boardCustomWidthBounds.min} max={boardCustomWidthBounds.max} step={boardCustomWidthBounds.step} value={width} aria-valuetext={`${width}px`} aria-describedby={currentNote === null ? undefined : "as-board-width-custom-note"} onChange={(event) => setWidth(Number(event.currentTarget.value))} />
                {currentNote === null ? null : <span className="as-board-menu__note" id="as-board-width-custom-note">{currentNote}</span>}
              </div>
            </>;
  const zoomMenuBody = <>
              <div className="as-board-menu__zoom">
                <button type="button" className="as-more-menu__item" data-board-zoom="out" aria-label={`${boardText.zoom} −`} onClick={() => changeZoom(scale - 0.1)}>−</button>
                <output aria-label={boardText.zoom}>{Math.round(scale * 100)}%</output>
                <button type="button" className="as-more-menu__item" data-board-zoom="in" aria-label={`${boardText.zoom} +`} onClick={() => changeZoom(scale + 0.1)}>+</button>
              </div>
              <button type="button" className="as-more-menu__item" data-board-zoom="fit" onClick={() => {setZoom(1); setPosition({x: 0, y: 0});}}>{boardText.fit}</button>
              <button type="button" className="as-more-menu__item" data-board-zoom="reset" onClick={() => setPosition({x: 0, y: 0})}>{boardText.reset}</button>
            </>;
  const controls = enabled ? <div className="as-board__controls" role="group" aria-label={boardText.board} data-compact={compact ? "true" : undefined}>
      {contextToggle ?? contextRoom}
      {compact ? (
        // A phone has room for one row: every view choice lives in one menu,
        // and the outline and status triggers stay beside it.
        <Popover.Root open={widthMenuOpen} onOpenChange={setWidthMenuOpen}>
          <Popover.Trigger render={<button type="button" className="as-board__menu-trigger as-board__view-trigger" aria-label={boardText.viewMenu} title={`${currentLabel}, ${Math.round(scale * 100)}%${currentNote === null ? "" : `, ${currentNote}`}`} />}>
            <span>{boardText.viewMenu}</span>
            <span className="as-visually-hidden" id="as-board-width-current">{currentLabel}</span>
            <span className="as-board__zoom-value">{Math.round(scale * 100)}%</span>
            <HugeiconsIcon aria-hidden="true" className="as-board__chevron" icon={ArrowDown01Icon} size={14} strokeWidth={1.8} />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner align="start" className="as-more-positioner" sideOffset={6}>
              <Popover.Popup aria-label={boardText.viewMenu} className="as-more-menu as-board-menu as-board-menu--view">
                {viewToggle}
                <p className="as-board-menu__heading">{boardText.width}</p>
                {widthMenuBody}
                <p className="as-board-menu__heading">{boardText.zoom}</p>
                {zoomMenuBody}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ) : <>
      {viewToggle}
      {/* Width and zoom open the shared popover menu, not a native select (UXR-042). */}
      <Popover.Root open={widthMenuOpen} onOpenChange={setWidthMenuOpen}>
        <Popover.Trigger render={<button type="button" className="as-board__menu-trigger as-board__width-trigger" aria-label={boardText.width} aria-describedby={currentNote === null ? "as-board-width-current" : "as-board-width-current as-board-width-note"} title={currentNote ?? undefined} />}>
          <span id="as-board-width-current">{currentLabel}</span>
          {/* The trigger also says the width the sheet is shown at when that is
              less than the chosen one; the full sentence is already its title
              and description. */}
          {currentNote === null ? null : <span aria-hidden="true" className="as-board__width-shown">{boardText.shownAt(fitWidth)}</span>}
          {currentNote === null ? null : <span className="as-visually-hidden" id="as-board-width-note">{currentNote}</span>}
          <HugeiconsIcon aria-hidden="true" className="as-board__chevron" icon={ArrowDown01Icon} size={14} strokeWidth={1.8} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner align="start" className="as-more-positioner" sideOffset={6}>
            <Popover.Popup aria-label={boardText.width} className="as-more-menu as-board-menu">
              {widthMenuBody}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Popover.Root>
        <Popover.Trigger render={<button type="button" className="as-board__menu-trigger as-board__zoom-trigger" />}>
          <span className="as-visually-hidden">{boardText.zoom} </span><span className="as-board__zoom-value">{Math.round(scale * 100)}%</span>
          <HugeiconsIcon aria-hidden="true" className="as-board__chevron" icon={ArrowDown01Icon} size={14} strokeWidth={1.8} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner align="start" className="as-more-positioner" sideOffset={6}>
            <Popover.Popup aria-label={boardText.zoom} className="as-more-menu as-board-menu">
              {zoomMenuBody}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      </>}
      {/* At 760 pixels and below the outline and status cards fold into this
          row as two small triggers, so no cards row sits above the sheet (UXR-046). */}
      {narrow ? cards : null}
      {/* Narrow, the expanded context drops below this row over the sheet,
          so expanding it never shrinks the document (UXR-013, UXR-046). */}
      {narrow && contextShown && contextExpanded ? context : null}
    </div> : null;
  return <div className="as-board" data-enabled={enabled} data-cards={cardsVisible} data-context-expanded={contextShown && contextExpanded} ref={board}>
    <div className="as-board__stage">
    {/* The catalog overlays the rail from 761px (Q29); the rail under it
        leaves the tab order and the accessibility tree and fades, so the
        keyboard never lands on a control nobody can see (round 4, T1). */}
    {enabled ? <div aria-hidden={railObscured || undefined} className="as-board__rail" data-obscured={railObscured || undefined} inert={railObscured || undefined}>{controls}{narrow ? null : cards}</div> : null}
    {enabled && cards !== undefined && cardsVisible === true ? <WidthHandle bounds={cardsWidth.bounds} className="as-board__cards-handle" edge="end" label={resizeText.cards} onChange={cardsWidth.change} width={cardsWidth.width} /> : null}
    <div className="as-board__main">
    {!narrow && contextShown && contextExpanded ? context : null}
    <div className="as-board__viewport" ref={viewport}
      onPointerDown={(event) => {
        if (!enabled || !free || event.target !== event.currentTarget) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {x: event.clientX, y: event.clientY, left: position.x, top: position.y};
      }}
      onPointerMove={(event) => {const start = drag.current; if (start !== null) setPosition({x: start.left + event.clientX - start.x, y: Math.max(0, start.top + event.clientY - start.y)});}}
      onPointerUp={() => {drag.current = null;}}
      onPointerCancel={() => {drag.current = null;}}
    >
      <div className="as-board__sheet" style={enabled ? sheetStyle(documentWidth, scale, position) : fullScreenSheetStyle(width)}>
        {enabled && free ? <button className="as-board__handle" type="button" aria-label={boardText.move}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 50 : 10;
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
            event.preventDefault(); event.stopPropagation();
            setPosition((current) => ({x: current.x + (event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0), y: Math.max(0, current.y + (event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0))}));
          }}
          onPointerDown={(event) => {event.currentTarget.setPointerCapture(event.pointerId); drag.current = {x: event.clientX, y: event.clientY, left: position.x, top: position.y};}}
          onPointerMove={(event) => {const start = drag.current; if (start !== null) setPosition({x: start.left + event.clientX - start.x, y: Math.max(0, start.top + event.clientY - start.y)});}}
          onPointerUp={() => {drag.current = null;}}
          onPointerCancel={() => {drag.current = null;}}
        >{boardText.move}</button> : null}
        <div className="as-board__content" data-keyboard-focus={enabled && documentFocused ? "true" : undefined} ref={content}>{children}</div>
      </div>
    </div>
    </div>
    </div>
  </div>;
}
