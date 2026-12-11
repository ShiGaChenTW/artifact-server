import type {ReactElement, ReactNode} from "react";
import {Tooltip as TooltipPrimitive} from "@base-ui/react/tooltip";

import {cn} from "@/lib/utils";

/** One shared open delay, so moving along a toolbar shows the next tip at once. */
function TooltipProvider({delay = 400, ...props}: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider delay={delay} {...props} />;
}

/**
 * A short label for a control (ARTSV-59.2, after 21st Origin UI Tooltip). It
 * opens on hover and on keyboard focus. It never names the control: the
 * trigger keeps its own aria-label, and the tip only repeats or extends it.
 */
function Tooltip({
  children,
  className,
  label,
  side = "bottom",
}: {
  readonly children: ReactElement;
  readonly className?: string;
  readonly label: ReactNode;
  readonly side?: TooltipPrimitive.Positioner.Props["side"];
}) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger render={children} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner className="isolate z-50" side={side} sideOffset={6}>
          <TooltipPrimitive.Popup
            className={cn("as-tooltip", className)}
            data-slot="tooltip"
          >
            {label}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export {Tooltip, TooltipProvider};
