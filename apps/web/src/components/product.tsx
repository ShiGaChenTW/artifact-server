import {useCallback, useEffect, useRef, useState, type ReactNode} from "react";
import {AlertDialog} from "@base-ui/react/alert-dialog";
import {HugeiconsIcon, type IconSvgElement} from "@hugeicons/react";

import { ApiError } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SkeletonCards, SkeletonTable } from "@/components/ui/skeleton";
import { componentsText } from "@/i18n/messages/components";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/presentation";

/**
 * A management screen's section heading and actions, under the shared page
 * head that holds the page's one h1 (ARTSV-31). No eyebrow: a label above or
 * under the title is banned (UI-18); context belongs in the description.
 */
export function PageHeader({
  actions,
  description,
  title,
}: {
  readonly actions?: ReactNode;
  readonly description?: string;
  readonly title: string;
}) {
  return (
    <header className="as-section-head flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="font-heading text-base leading-tight font-semibold text-balance">
          {title}
        </h2>
        {description === undefined ? null : (
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions === undefined ? null : (
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      )}
    </header>
  );
}

/*
 * The one set of screen states (ARTSV-34.5, audit UI-19/UI-20).
 *
 * Every state is the same left-aligned card: a title, one sentence, and an
 * optional action. A screen shows exactly one of them at a time; use
 * `resolveListState` so a failed load is never drawn as "no data" and an
 * error never sits next to an empty state (UI-02).
 */

type StateKind = "empty" | "error" | "forbidden" | "loading";

function StateCard({
  action,
  after,
  children,
  compact = false,
  description,
  icon,
  kind,
  title,
}: {
  readonly action?: ReactNode;
  /** Drawn below the words, such as a loading skeleton. */
  readonly after?: ReactNode;
  readonly children?: ReactNode;
  readonly compact?: boolean | undefined;
  readonly description: string;
  readonly icon?: IconSvgElement | undefined;
  readonly kind: StateKind;
  readonly title: string;
}) {
  return (
    <section
      aria-busy={kind === "loading" ? true : undefined}
      data-compact={compact ? "" : undefined}
      data-slot="empty-state"
      data-state={kind}
      className={cn(
        "flex flex-col items-start justify-center rounded-[var(--radius-card)] border bg-card",
        compact ? "p-4" : "min-h-44 p-6",
      )}
      role={kind === "loading" ? "status" : kind === "error" ? "alert" : undefined}
    >
      {children}
      {icon === undefined ? null : (
        <span aria-hidden="true" className="as-empty-state__icon" data-slot="empty-state-icon">
          <HugeiconsIcon icon={icon} strokeWidth={1.75} />
        </span>
      )}
      <h2 className="font-heading text-base font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
        {description}
      </p>
      {action === undefined ? null : <div className="mt-5 flex flex-wrap gap-2">{action}</div>}
      {after}
    </section>
  );
}

/**
 * A screen or section waiting for its first data. The words stay as the
 * status a screen reader announces; below them a skeleton in the shape of
 * what is coming, a table or a row of cards (ARTSV-59.19).
 */
export function LoadingState({
  description,
  content = "table",
  title = componentsText.states.loading,
}: {
  readonly description: string;
  /** What is loading: table rows or a row of cards. */
  readonly content?: "cards" | "table";
  readonly title?: string;
}) {
  return (
    <StateCard
      after={content === "cards" ? <SkeletonCards /> : <SkeletonTable />}
      description={description}
      kind="loading"
      title={title}
    />
  );
}

/** Loaded successfully and there is nothing to show: title, one sentence, optional action. */
/**
 * Nothing to show yet: an optional icon tile, a title, one sentence on what
 * fills this place, and the next step when there is one (ARTSV-59.6).
 * `compact` is for a section inside a page, such as Home's attention list.
 */
export function EmptyState({
  action,
  compact,
  description,
  icon,
  title,
}: {
  readonly action?: ReactNode;
  readonly compact?: boolean | undefined;
  readonly description: string;
  readonly icon?: IconSvgElement | undefined;
  readonly title: string;
}) {
  return <StateCard action={action} compact={compact} description={description} icon={icon} kind="empty" title={title} />;
}

/** The account cannot see this screen. Never drawn as empty data (ADM-006-F). */
export function ForbiddenState({
  action,
  description = componentsText.states.forbidden,
  title = componentsText.states.forbidden,
}: {
  readonly action?: ReactNode;
  readonly description?: string;
  readonly title?: string;
}) {
  return <StateCard action={action} description={description} kind="forbidden" title={title} />;
}

/**
 * A failed request with a bounded retry. A 403 reads as a permission state and
 * an edit conflict offers a reload instead of a retry.
 */
export function ErrorState({
  error,
  onRetry,
  title,
}: {
  readonly error: Error;
  readonly onRetry?: () => void;
  readonly title?: string;
}) {
  const forbidden = error instanceof ApiError && error.status === 403;
  const conflict = error instanceof ApiError && (
    error.code === "ARTIFACT_MUTATION_CONFLICT"
    || error.code === "PUBLISH_CONFLICT"
  );
  const heading = title ?? (forbidden
    ? componentsText.states.forbidden
    : conflict
      ? componentsText.states.artifactChanged
      : componentsText.states.requestFailed);
  return (
    <StateCard
      action={onRetry === undefined
        ? undefined
        : (
          <Button onClick={onRetry} type="button" variant="outline">
            {conflict ? componentsText.states.reloadArtifact : componentsText.states.tryAgain}
          </Button>
        )}
      description={errorMessage(error)}
      kind={forbidden ? "forbidden" : "error"}
      title={heading}
    />
  );
}

/** Which one state a list shows. Error wins over data, so stale rows never hide a failure. */
export type ListState = "empty" | "error" | "loading" | "ready";

/**
 * Pick exactly one state for a list: loading only before the first answer,
 * error whenever the latest load failed, empty only after a successful load.
 */
export function resolveListState({
  error,
  itemCount,
  loaded,
}: {
  readonly error: Error | null;
  readonly itemCount: number;
  /** True once a load has succeeded at least once. */
  readonly loaded: boolean;
}): ListState {
  if (error !== null) return "error";
  if (!loaded) return "loading";
  return itemCount === 0 ? "empty" : "ready";
}

/**
 * Centered confirmation for an action that cannot be undone (permanent delete,
 * revoke, deactivate). Reversible actions do not confirm; they show an
 * `useUndoNotice` notice instead (ARTSV-34 decision 5).
 */
export function ConfirmDialog({
  cancelLabel,
  children,
  confirmLabel,
  description,
  onConfirm,
  onOpenChange,
  open,
  pending = false,
  pendingLabel,
  title,
  tone = "danger",
}: {
  /** The keep choice's words when plain Cancel would read like the action (UXR-047). */
  readonly cancelLabel?: string;
  readonly children?: ReactNode;
  readonly confirmLabel: string;
  readonly description: string;
  readonly onConfirm: () => void;
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly pending?: boolean;
  readonly pendingLabel?: string;
  readonly title: string;
  readonly tone?: "danger" | "default";
}) {
  // Focus starts on Cancel, so Enter right after opening never runs the
  // irreversible action (ARTSV-59.20, after the shadcn Alert Dialog).
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root onOpenChange={(next) => { if (!pending) onOpenChange(next); }} open={open}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 isolate z-50 bg-[var(--color-scrim)] duration-100 motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 motion-safe:data-closed:animate-out motion-safe:data-closed:fade-out-0" />
        <AlertDialog.Popup
          className="fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-6 rounded-[var(--radius-card)] border border-[var(--color-rule-2)] bg-popover p-6 text-sm text-popover-foreground duration-100 outline-none sm:max-w-md motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 motion-safe:data-open:zoom-in-95 motion-safe:data-closed:animate-out motion-safe:data-closed:fade-out-0 motion-safe:data-closed:zoom-out-95"
          data-slot="alert-dialog"
          data-tone={tone}
          initialFocus={cancel}
        >
          <div className="flex flex-col gap-2">
            <AlertDialog.Title className="font-heading text-lg leading-tight font-medium">{title}</AlertDialog.Title>
            <AlertDialog.Description className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{description}</AlertDialog.Description>
          </div>
          {children}
          {/* Cancel on the left, the action on the right. */}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button disabled={pending} onClick={() => onOpenChange(false)} ref={cancel} type="button" variant="outline">
              {cancelLabel ?? componentsText.states.cancel}
            </Button>
            <Button
              disabled={pending}
              onClick={onConfirm}
              type="button"
              variant={tone === "danger" ? "destructive" : "default"}
            >
              {pending && pendingLabel !== undefined ? pendingLabel : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** How long an undo notice stays before it leaves on its own. */
export const undoNoticeMilliseconds = 8_000;

export interface UndoNoticeContent {
  readonly onUndo?: () => Promise<void> | void;
  readonly text: string;
}

/** What `useUndoNotice` hands a screen. */
export interface UndoNotice {
  /** Hide the notice now, for example after Undo succeeded elsewhere. */
  readonly dismiss: () => void;
  /** Render once per screen; null while nothing is shown. */
  readonly element: ReactNode;
  /** Show text, with Undo when `onUndo` is given; replaces any notice on screen. */
  readonly show: (content: UndoNoticeContent) => void;
}

/**
 * The bottom notice shown after a reversible action, with Undo (復原) when the
 * action can be reversed. Render `element` once per screen and call `show`.
 */
export function useUndoNotice(): UndoNotice {
  const [notice, setNotice] = useState<UndoNoticeContent | null>(null);
  const [undoing, setUndoing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const dismiss = useCallback(() => {
    clearTimer();
    setNotice(null);
  }, [clearTimer]);
  const show = useCallback((content: UndoNoticeContent) => {
    clearTimer();
    setNotice(content);
    timer.current = setTimeout(() => setNotice(null), undoNoticeMilliseconds);
  }, [clearTimer]);
  useEffect(() => clearTimer, [clearTimer]);
  const undo = async (onUndo: () => Promise<void> | void) => {
    clearTimer();
    setUndoing(true);
    try {
      await onUndo();
    } finally {
      setUndoing(false);
      setNotice((current) => current?.onUndo === onUndo ? null : current);
    }
  };
  const element = notice === null ? null : (
    <section
      className="fixed bottom-4 left-1/2 z-50 flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 items-center justify-between gap-4 rounded-[var(--radius-card)] border border-[var(--color-rule-2)] bg-popover p-3 text-sm text-popover-foreground"
      data-slot="undo-notice"
      role="status"
    >
      <p className="min-w-0 leading-5">{notice.text}</p>
      <div className="flex shrink-0 gap-2">
        {notice.onUndo === undefined ? null : (
          <Button
            disabled={undoing}
            onClick={() => { if (notice.onUndo !== undefined) void undo(notice.onUndo); }}
            size="xs"
            type="button"
            variant="outline"
          >
            {undoing ? componentsText.states.undoing : componentsText.states.undo}
          </Button>
        )}
        <Button onClick={dismiss} size="xs" type="button" variant="ghost">
          {componentsText.states.dismiss}
        </Button>
      </div>
    </section>
  );
  return {dismiss, element, show};
}

/** Compact product status label. */
export function StatusBadge({
  children,
  tone = "neutral",
}: {
  readonly children: ReactNode;
  readonly tone?: "danger" | "neutral" | "primary";
}) {
  return (
    <Badge
      className={cn(
        // A chip from the component standard (ARTSV-32): 20px, 4px corners, 12px/500.
        "h-5 border px-1.5 py-0 leading-none",
        tone === "neutral" && "border-border bg-[var(--color-paper-3)] text-[var(--color-ink-2)]",
        tone === "primary" && "border-[color-mix(in_oklab,var(--color-cool)_40%,transparent)] bg-[var(--color-cool-soft)] text-[var(--color-cool)]",
        tone === "danger" && "border-[color-mix(in_oklab,var(--color-bad)_40%,transparent)] bg-[var(--color-bad-soft)] text-[var(--color-bad)]",
      )}
      variant={tone === "danger" ? "destructive" : "secondary"}
    >
      {children}
    </Badge>
  );
}

/** Label-value metadata row that tolerates long identifiers. */
export function MetadataRow({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="grid gap-1 border-b py-2.5 last:border-b-0 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}
