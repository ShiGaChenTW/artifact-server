import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import type { ComponentProps, ReactNode } from "react"

import { cn } from "@/lib/utils"

/*
 * Underline tabs (ARTSV-59.12). The chosen tab has one emphasis only: a 2px
 * underline in ink, with no background wash. `TabLinks` is the same look for
 * page navigation (Home, Files, Settings), where each tab is a link and the
 * current page carries `aria-current="page"`; `Tabs` switches panels in place.
 */

function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function TabsList({ className, ...props }: TabsPrimitive.List.Props) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("as-page-tabs", className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn("as-page-tab", className)}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  )
}

/** A row of underline tabs that navigate between pages. */
function TabLinks({
  className,
  label,
  children,
}: {
  readonly className?: string | undefined
  readonly label: string
  readonly children: ReactNode
}) {
  return (
    <nav aria-label={label} className={cn("as-page-tabs", className)} data-slot="tab-links">
      {children}
    </nav>
  )
}

/** One page tab: a link, marked as the current page when `current` is true. */
function TabLink({
  className,
  current,
  count,
  children,
  ...props
}: ComponentProps<"a"> & {
  readonly current: boolean
  /** A small figure after the label, such as how many items the page holds, already formatted. */
  readonly count?: string | undefined
}) {
  return (
    <a
      aria-current={current ? "page" : undefined}
      className={cn("as-page-tab", className)}
      data-slot="tab-link"
      {...props}
    >
      {children}
      {count === undefined ? null : <span className="as-page-tab__count">{count}</span>}
    </a>
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, TabLinks, TabLink }
