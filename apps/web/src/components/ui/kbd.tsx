import type {ComponentProps} from "react";

import {cn} from "@/lib/utils";

/**
 * One key cap (ARTSV-59.1, after 21st Combo Kbd). Every shortcut hint in the
 * product renders through this, so the cap has one size, face, and border in
 * every palette.
 */
function Kbd({className, ...props}: ComponentProps<"kbd">) {
  return <kbd data-slot="kbd" className={cn("as-kbd", className)} {...props} />;
}

/**
 * A key combination such as Ctrl + K. A screen reader hears one name ("Ctrl +
 * K"); the caps beside it are visual only.
 */
function KbdCombo({
  className,
  keys,
  label,
  ...props
}: ComponentProps<"span"> & {readonly keys: readonly string[]; readonly label?: string}) {
  return (
    <span data-slot="kbd-combo" className={cn("as-kbd-combo", className)} {...props}>
      <span className="sr-only">{label ?? keys.join(" + ")}</span>
      <span aria-hidden="true" className="as-kbd-combo__caps">
        {keys.map((key, index) => <Kbd key={`${key}-${index}`}>{key}</Kbd>)}
      </span>
    </span>
  );
}

export {Kbd, KbdCombo};
