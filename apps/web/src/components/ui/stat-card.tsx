import {ArrowDownRight01Icon, ArrowUpRight01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";

import {cn} from "@/lib/utils";

/** How a figure moved over the selected period (ARTSV-59.16). */
export type StatChange = {
  readonly direction: "down" | "flat" | "up";
  /** The whole change in words, read by assistive technology and on hover. */
  readonly label: string;
  /** The short visible change, such as "+3" or "+1.2 MB". */
  readonly value: string;
};

/** No change draws no arrow: "±0" already says it, and a chevron would read as a link. */
const changeIcons = {
  down: ArrowDownRight01Icon,
  up: ArrowUpRight01Icon,
} as const;

/**
 * One figure inside a `<dl>`: its label, the figure, how it changed over the
 * period, its context, and a sparkline when a caller passes a series with its
 * own scale (Home passes none: a line without a scale says nothing). The
 * change only appears when it tells something the figure does not: a change
 * that equals the figure ("+5" beside 5) repeats it and is left out.
 */
export function StatCard({
  change,
  className,
  detail,
  label,
  tone,
  trend,
  value,
}: {
  readonly change?: StatChange | undefined;
  readonly className?: string | undefined;
  readonly detail: string;
  readonly label: string;
  readonly tone?: "accent" | undefined;
  readonly trend?: readonly number[] | undefined;
  readonly value: string;
}) {
  const repeatsFigure = change !== undefined && change.value.replace(/^\+/u, "") === value;
  return (
    <div className={cn("as-stat", className)} data-slot="stat-card" data-tone={tone}>
      <dt>{label}</dt>
      <dd>
        <span className="as-stat__value">{value}</span>
        {change === undefined || repeatsFigure ? null : (
          <span className="as-stat__change" data-direction={change.direction} title={change.label}>
            {change.direction === "flat"
              ? null
              : <HugeiconsIcon aria-hidden="true" icon={changeIcons[change.direction]} size={12} strokeWidth={2} />}
            <span aria-hidden="true">{change.value}</span>
            <span className="as-visually-hidden">{change.label}</span>
          </span>
        )}
        <span className="as-stat__detail">{detail}</span>
        {trend === undefined || trend.length < 2 ? null : <Sparkline points={trend} />}
      </dd>
    </div>
  );
}

/**
 * A decorative line of the period's values, scaled to its own range. The
 * figure and change beside it carry the meaning, so it is hidden from
 * assistive technology.
 */
export function Sparkline({points}: {readonly points: readonly number[]}) {
  const low = Math.min(...points);
  const high = Math.max(...points);
  const range = high - low;
  const last = points.length - 1;
  const coordinates = points
    .map((point, index) => `${String(index)},${String(range === 0 ? 0.5 : 1 - (point - low) / range)}`)
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      className="as-stat__trend"
      data-slot="sparkline"
      focusable="false"
      preserveAspectRatio="none"
      viewBox={`0 -0.1 ${String(last)} 1.2`}
    >
      <polyline fill="none" points={coordinates} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
