import {useCallback, useRef, useState, type KeyboardEvent, type PointerEvent} from "react";
import {defineMessages} from "../i18n/locale.ts";

export const resizeText = defineMessages({
  en: {comments: "Resize comments panel", cards: "Resize board cards"},
  "zh-TW": {comments: "調整留言面板寬度", cards: "調整卡片欄寬度"},
});

export interface WidthBounds {
  readonly initial: number;
  readonly min: number;
  readonly max: number;
}

const keyboardStep = 16;
const largeKeyboardStep = 64;

function clampWidth(width: number, bounds: WidthBounds): number {
  return Math.round(Math.min(bounds.max, Math.max(bounds.min, width)));
}

function readStoredWidth(key: string, bounds: WidthBounds): number {
  try {
    const stored = Number(window.localStorage.getItem(key));
    return Number.isFinite(stored) && stored >= bounds.min && stored <= bounds.max ? stored : bounds.initial;
  } catch {
    return bounds.initial;
  }
}

function writeStoredWidth(key: string, width: number): void {
  try {
    window.localStorage.setItem(key, String(width));
  } catch {
    // The width still applies for this tab when the browser refuses storage.
  }
}

/** A panel width the viewer chose, kept in this browser when it can be stored (UXR-026). */
export function useStoredWidth(key: string, bounds: WidthBounds) {
  const [width, setWidth] = useState(() => readStoredWidth(key, bounds));
  const change = useCallback((next: number) => {
    const clamped = clampWidth(next, bounds);
    setWidth(clamped);
    writeStoredWidth(key, clamped);
  }, [bounds, key]);
  return {bounds, change, width};
}

/**
 * A vertical separator on one edge of a panel. `edge` names the side the
 * handle sits on: the end edge of a left column, or the start edge of a right
 * panel, so dragging away from the panel always makes it wider.
 */
export function WidthHandle({className, edge, label, onChange, width, bounds}: {
  readonly className: string;
  readonly edge: "end" | "start";
  readonly label: string;
  readonly onChange: (width: number) => void;
  readonly width: number;
  readonly bounds: WidthBounds;
}) {
  const drag = useRef<{readonly x: number; readonly width: number} | null>(null);
  const direction = edge === "end" ? 1 : -1;
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {width, x: event.clientX};
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (start !== null) onChange(start.width + direction * (event.clientX - start.x));
  };
  const endDrag = () => {
    drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? largeKeyboardStep : keyboardStep;
    if (event.key === "ArrowLeft") onChange(width - direction * step);
    else if (event.key === "ArrowRight") onChange(width + direction * step);
    else if (event.key === "Home") onChange(bounds.min);
    else if (event.key === "End") onChange(bounds.max);
    else if (event.key === "Enter") onChange(bounds.initial);
    else return;
    event.preventDefault();
  };
  return (
    <div
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemax={bounds.max}
      aria-valuemin={bounds.min}
      aria-valuenow={width}
      className={`as-width-handle ${className}`}
      data-edge={edge}
      onDoubleClick={() => onChange(bounds.initial)}
      onKeyDown={onKeyDown}
      onLostPointerCapture={endDrag}
      onPointerCancel={endDrag}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      role="separator"
      tabIndex={0}
      title={label}
    />
  );
}
