import {Copy01Icon, Tick02Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useCallback, useEffect, useRef, useState, type ReactNode} from "react";

import {cn} from "@/lib/utils";

/** How long a copy control keeps its "copied" check before it returns to the copy icon. */
export const copiedResetMilliseconds = 2_000;

/** Raised when the browser gives the page no clipboard to write to. */
export class ClipboardUnavailableError extends Error {
  override readonly name = "ClipboardUnavailableError";
}

interface CopyText {
  readonly copied: boolean;
  /** Write the text; resolves true when it reached the clipboard, false when it did not. */
  readonly copy: (text: string) => Promise<boolean>;
}

/**
 * Copy text and hold a "copied" state for about two seconds (ARTSV-59.15).
 * A failed write clears the state and reports the error to `onError`.
 */
export function useCopyText(
  onError?: (error: Error) => void,
): CopyText {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (resetTimer.current !== null) clearTimeout(resetTimer.current);
  }, []);

  const copy = useCallback(async (text: string): Promise<boolean> => {
    if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    try {
      if (navigator.clipboard === undefined) {
        throw new ClipboardUnavailableError("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      resetTimer.current = setTimeout(() => setCopied(false), copiedResetMilliseconds);
      return true;
    } catch (caught) {
      setCopied(false);
      onError?.(caught instanceof Error ? caught : new Error(String(caught)));
      return false;
    }
  }, [onError]);

  return {copied, copy};
}

interface CopyButtonProps {
  readonly className?: string | undefined;
  /** Accessible name while the check is showing. */
  readonly copiedLabel: string;
  readonly disabled?: boolean | undefined;
  /** Accessible name before copying, such as "Copy MCP server address". */
  readonly label: string;
  readonly onCopied?: (() => void) | undefined;
  readonly onError?: ((error: Error) => void) | undefined;
  /** Visible text beside the icon; omit for an icon-only button. */
  readonly text?: ((copied: boolean) => ReactNode) | undefined;
  readonly value: string;
}

/** One copy control: the copy icon turns into a check for about two seconds after a successful copy. */
export function CopyButton({
  className,
  copiedLabel,
  disabled,
  label,
  onCopied,
  onError,
  text,
  value,
}: CopyButtonProps) {
  const {copied, copy} = useCopyText(onError);
  const visibleText = text?.(copied);
  return (
    <button
      aria-label={copied ? copiedLabel : label}
      className={cn("as-copy-button", className)}
      data-copied={copied ? "" : undefined}
      data-slot="copy-button"
      disabled={disabled === true || value === ""}
      onClick={async () => {
        if (await copy(value)) onCopied?.();
      }}
      type="button"
    >
      <HugeiconsIcon
        aria-hidden="true"
        data-slot="copy-button-icon"
        icon={copied ? Tick02Icon : Copy01Icon}
        strokeWidth={1.8}
      />
      {visibleText}
    </button>
  );
}
