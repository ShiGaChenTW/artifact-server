import type {ComponentProps} from "react"

import { cn } from "@/lib/utils"

/**
 * A placeholder bar (ARTSV-59.19, after the 21st Geist Skeleton): a rounded
 * block in the rule color with a slow light sweep, still when motion is
 * reduced. It is decoration only; the surrounding loading state carries the
 * words a screen reader announces.
 */
function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn("as-skeleton", className)}
      data-slot="skeleton"
      {...props}
    />
  )
}

/** Rows of a table that has not loaded: a header bar and five rows of cells. */
function SkeletonTable({ rows = 5 }: { readonly rows?: number }) {
  return (
    <span aria-hidden="true" className="as-skeleton-table" data-slot="skeleton-table">
      {Array.from({ length: rows + 1 }, (_, row) => (
        <span className="as-skeleton-table__row" data-header={row === 0 ? "" : undefined} key={row}>
          <Skeleton className="as-skeleton--wide" />
          <Skeleton />
          <Skeleton className="as-skeleton--short" />
          <Skeleton className="as-skeleton--short" />
        </span>
      ))}
    </span>
  )
}

/** Cards that have not loaded: a row of three, each a figure and two lines. */
function SkeletonCards({ count = 3 }: { readonly count?: number }) {
  return (
    <span aria-hidden="true" className="as-skeleton-cards" data-slot="skeleton-cards">
      {Array.from({ length: count }, (_, card) => (
        <span className="as-skeleton-cards__card" key={card}>
          <Skeleton className="as-skeleton--short" />
          <Skeleton className="as-skeleton--figure" />
          <Skeleton />
        </span>
      ))}
    </span>
  )
}

export { Skeleton, SkeletonCards, SkeletonTable }
