import {useEffect, useId, useRef, useState} from "react";
import type {KeyboardEvent} from "react";
import {Popover} from "@base-ui/react/popover";
import {ArrowLeft01Icon, ArrowRight01Icon, Calendar03Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";

import {Input} from "@/components/ui/input";
import {intlLocale} from "@/i18n/locale";
import {filesText} from "@/i18n/messages/files";

/*
 * The Files page's "updated" filter as one date range (ARTSV-59.7, after the
 * 21st Date Range Picker): a trigger that names the range, and a popup with
 * quick ranges, a month calendar the keyboard can drive, and typed
 * YYYY-MM-DD fields so a date never reads in the browser's own format (UI-36).
 *
 * The address keeps its two parameters: `updatedAfter` is the first day and
 * `updatedBefore` the day after the last, so a picked range includes its
 * last day and the filter means what it meant before.
 */

const dayMilliseconds = 86_400_000;

/** Calendar days are UTC midnights named YYYY-MM-DD, like the filter itself. */
function dayKey(milliseconds: number): string {
  return new Date(milliseconds).toISOString().slice(0, 10);
}

function dayTime(key: string): number {
  return Date.parse(`${key}T00:00:00.000Z`);
}

function addDays(key: string, days: number): string {
  return dayKey(dayTime(key) + days * dayMilliseconds);
}

function addMonths(key: string, months: number): string {
  const date = new Date(dayTime(key));
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return dayKey(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

function monthOf(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

/** Today on this computer's calendar, named like every other day. */
function todayKey(): string {
  const now = new Date();
  return dayKey(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** The day a calendar key moves to: arrows by day and week, Home/End to the week's ends, Page by month (Shift by year). */
function movedDay(key: string, pressed: string, shift: boolean): string | null {
  const weekday = new Date(dayTime(key)).getUTCDay();
  switch (pressed) {
    case "ArrowDown": return addDays(key, 7);
    case "ArrowLeft": return addDays(key, -1);
    case "ArrowRight": return addDays(key, 1);
    case "ArrowUp": return addDays(key, -7);
    case "End": return addDays(key, 6 - weekday);
    case "Home": return addDays(key, -weekday);
    case "PageDown": return addMonths(key, shift ? 12 : 1);
    case "PageUp": return addMonths(key, shift ? -12 : -1);
    default: return null;
  }
}

function validDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(dayTime(value)) && dayKey(dayTime(value)) === value;
}

const monthTitle = new Intl.DateTimeFormat(intlLocale, {month: "long", timeZone: "UTC", year: "numeric"});
const weekdayName = new Intl.DateTimeFormat(intlLocale, {timeZone: "UTC", weekday: "narrow"});
const weekdayLong = new Intl.DateTimeFormat(intlLocale, {timeZone: "UTC", weekday: "long"});
const dayLabel = new Intl.DateTimeFormat(intlLocale, {dateStyle: "full", timeZone: "UTC"});

const presets = [
  {days: 1, label: filesText.dateRange.today},
  {days: 7, label: filesText.dateRange.last7},
  {days: 30, label: filesText.dateRange.last30},
] as const;

export interface UpdatedRange {
  readonly updatedAfter: string;
  readonly updatedBefore: string;
}

export function DateRangeFilter({onChange, updatedAfter, updatedBefore}: UpdatedRange & {
  readonly onChange: (range: UpdatedRange) => void;
}) {
  const start = updatedAfter;
  const end = updatedBefore === "" ? "" : addDays(updatedBefore, -1);
  const summary = start === "" && end === ""
    ? filesText.dateRange.anyTime
    : `${start === "" ? "…" : start} – ${end === "" ? "…" : end}`;
  const apply = (first: string, last: string): void => {
    onChange({updatedAfter: first, updatedBefore: last === "" ? "" : addDays(last, 1)});
  };

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={filesText.dateRange.trigger(summary)}
        className="as-bar-button as-bar-button--line as-files-date-range"
        data-filled={start === "" && end === "" ? undefined : ""}
      >
        <HugeiconsIcon aria-hidden="true" icon={Calendar03Icon} strokeWidth={1.6} />
        <span className="as-files-date-range__label">{filesText.dateRange.label}</span>
        <span className="as-files-date-range__value">{summary}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" className="as-date-range-positioner" sideOffset={6}>
          <Popover.Popup className="as-date-range" data-slot="date-range">
            <DateRangePanel apply={apply} end={end} start={start} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function DateRangePanel({apply, end, start}: {
  readonly apply: (first: string, last: string) => void;
  readonly end: string;
  readonly start: string;
}) {
  const titleId = useId();
  const today = todayKey();
  const [view, setView] = useState(monthOf(start === "" ? end === "" ? today : end : start));
  const [focusKey, setFocusKey] = useState(start === "" ? today : start);
  // The first day of a range still being picked, and the day it would end on.
  const [anchor, setAnchor] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focusKey}"]`)?.focus();
  }, [focusKey, view]);

  const pick = (key: string): void => {
    setFocusKey(key);
    if (anchor === null) {
      setAnchor(key);
      apply(key, "");
      return;
    }
    const [first, last] = key < anchor ? [key, anchor] : [anchor, key];
    setAnchor(null);
    setHover(null);
    apply(first, last);
  };

  const onDayKey = (event: KeyboardEvent<HTMLButtonElement>, key: string): void => {
    const next = movedDay(key, event.key, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    moveFocus.current = true;
    setFocusKey(next);
    if (anchor !== null) setHover(next);
    if (monthOf(next) !== view) setView(monthOf(next));
  };

  const first = monthOf(view);
  const leading = new Date(dayTime(first)).getUTCDay();
  const cells = Array.from({length: 42}, (_, index) => addDays(first, index - leading));
  const weeks = Array.from({length: 6}, (_, row) => cells.slice(row * 7, row * 7 + 7));
  const rangeStart = anchor ?? start;
  const rangeEnd = anchor === null ? end : hover ?? anchor;
  const [low, high] = rangeEnd !== "" && rangeEnd < rangeStart ? [rangeEnd, rangeStart] : [rangeStart, rangeEnd];
  const tabbable = monthOf(focusKey) === view ? focusKey : first;

  return (
    <div className="as-date-range__body">
      <div aria-label={filesText.dateRange.presets} className="as-date-range__presets" role="group">
        {presets.map(({days, label}) => (
          <button
            className="as-date-range__preset"
            key={days}
            onClick={() => {
              setAnchor(null);
              setHover(null);
              setView(monthOf(today));
              setFocusKey(today);
              apply(addDays(today, 1 - days), today);
            }}
            type="button"
          >
            {label}
          </button>
        ))}
        <button
          className="as-date-range__preset"
          onClick={() => {
            setAnchor(null);
            setHover(null);
            apply("", "");
          }}
          type="button"
        >
          {filesText.dateRange.clear}
        </button>
      </div>
      <div className="as-date-range__calendar">
        <div className="as-date-range__head">
          <button
            aria-label={filesText.dateRange.previousMonth}
            className="as-icon-button"
            onClick={() => setView(addMonths(view, -1))}
            type="button"
          >
            <HugeiconsIcon aria-hidden="true" icon={ArrowLeft01Icon} strokeWidth={1.8} />
          </button>
          <h3 aria-live="polite" id={titleId}>{monthTitle.format(dayTime(view))}</h3>
          <button
            aria-label={filesText.dateRange.nextMonth}
            className="as-icon-button"
            onClick={() => setView(addMonths(view, 1))}
            type="button"
          >
            <HugeiconsIcon aria-hidden="true" icon={ArrowRight01Icon} strokeWidth={1.8} />
          </button>
        </div>
        <div aria-labelledby={titleId} className="as-date-range__grid" ref={grid} role="grid">
          <div className="as-date-range__week" role="row">
            {weeks[0]?.map((key) => (
              <span aria-label={weekdayLong.format(dayTime(key))} className="as-date-range__weekday" key={key} role="columnheader">
                {weekdayName.format(dayTime(key))}
              </span>
            ))}
          </div>
          {weeks.map((week) => (
            <div className="as-date-range__week" key={week[0]} role="row">
              {week.map((key) => {
                if (monthOf(key) !== view) return <span className="as-date-range__cell" key={key} role="gridcell" />;
                const inRange = low !== "" && high !== "" && key >= low && key <= high;
                const edge = key === low || key === high;
                return (
                  <span aria-selected={inRange || edge} className="as-date-range__cell" key={key} role="gridcell">
                    <button
                      aria-current={key === today ? "date" : undefined}
                      aria-label={dayLabel.format(dayTime(key))}
                      className="as-date-range__day"
                      data-date={key}
                      data-edge={edge && low !== "" ? "" : undefined}
                      data-range={inRange ? "" : undefined}
                      data-today={key === today ? "" : undefined}
                      onClick={() => pick(key)}
                      onFocus={() => setFocusKey(key)}
                      onKeyDown={(event) => onDayKey(event, key)}
                      onPointerEnter={() => { if (anchor !== null) setHover(key); }}
                      tabIndex={key === tabbable ? 0 : -1}
                      type="button"
                    >
                      {Number(key.slice(8))}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <div className="as-date-range__fields">
          <TypedDay label={filesText.updatedAfter} onDay={(day) => apply(day, end)} value={start} />
          <TypedDay label={filesText.dateRange.through} onDay={(day) => apply(start, day)} value={end} />
        </div>
      </div>
    </div>
  );
}

/** A typed YYYY-MM-DD day; the filter changes once the text is a real day or empty. */
function TypedDay({label, onDay, value}: {
  readonly label: string;
  readonly onDay: (day: string) => void;
  readonly value: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="as-files-field">
      <span>{label}</span>
      <Input
        autoComplete="off"
        className="w-[7.5rem]"
        inputMode="numeric"
        maxLength={10}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setDraft(next);
          if (next === "" || validDay(next)) onDay(next);
        }}
        placeholder={filesText.datePlaceholder}
        value={draft}
      />
    </label>
  );
}
