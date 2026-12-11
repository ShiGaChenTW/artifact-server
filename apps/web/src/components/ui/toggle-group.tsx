import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group"
import { useLayoutEffect, useRef } from "react"

import { cn } from "@/lib/utils"

type ToggleGroupProps = Omit<
  ToggleGroupPrimitive.Props,
  "defaultValue" | "multiple" | "onValueChange" | "value"
> & {
  /** The one chosen segment. A segmented control always has exactly one. */
  readonly value: string
  readonly onValueChange: (value: string) => void
}

/**
 * The shared segmented control (ARTSV-59.11): a hairline track whose chosen
 * segment sits on a filled block that slides between segments. Arrow keys move
 * between segments; each segment is a toggle button with `aria-pressed`.
 */
function ToggleGroup({
  className,
  children,
  value,
  onValueChange,
  ...props
}: ToggleGroupProps) {
  const root = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const track = root.current
    if (track === null) return undefined
    const place = (): void => {
      const pressed = track.querySelector<HTMLElement>(
        '[data-slot="toggle-group-item"][aria-pressed="true"]'
      )
      if (pressed === null || pressed.offsetWidth === 0) {
        track.removeAttribute("data-thumb")
        return
      }
      // Set through the CSSOM: the Review page's style-src policy forbids style attributes.
      track.style.setProperty("--segment-x", `${pressed.offsetLeft}px`)
      track.style.setProperty("--segment-width", `${pressed.offsetWidth}px`)
      track.setAttribute("data-thumb", "")
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(track)
    for (const segment of track.children) observer.observe(segment)
    return () => observer.disconnect()
  }, [value])

  return (
    <ToggleGroupPrimitive
      ref={root}
      data-slot="toggle-group"
      className={cn("as-segmented", className)}
      onValueChange={(next) => {
        // Pressing the chosen segment again would empty the group; keep it chosen.
        const [chosen] = next
        if (chosen !== undefined && chosen !== value) onValueChange(chosen)
      }}
      value={[value]}
      {...props}
    >
      <span aria-hidden="true" className="as-segmented__thumb" />
      {children}
    </ToggleGroupPrimitive>
  )
}

function ToggleGroupItem({
  className,
  ...props
}: TogglePrimitive.Props & { readonly value: string }) {
  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn("as-bar-button", className)}
      {...props}
    />
  )
}

export { ToggleGroup, ToggleGroupItem }
