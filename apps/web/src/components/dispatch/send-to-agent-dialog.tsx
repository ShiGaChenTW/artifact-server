import {useEffect, useId, useRef, useState} from "react";
import {z} from "zod";

import {ArrowDown01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";

import {api, type AgentDispatch, type AgentPresence} from "@/api/client";
import type {DispatchBundle} from "@/components/dispatch/dispatch-bundle";
import {
  maximumDispatchBundleSize,
  maximumDispatchNoteCharacters,
} from "@/components/dispatch/dispatch-limits";
import type {DispatchFeedback} from "@/components/dispatch/dispatch-toast";
import {PresenceGlyph, presenceRing} from "@/components/dispatch/presence-avatar";
import {Button} from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {Label} from "@/components/ui/label";
import {Popover, PopoverContent, PopoverTrigger} from "@/components/ui/popover";
import {Textarea} from "@/components/ui/textarea";
import {componentsText} from "@/i18n/messages/components";
import {errorMessage, formatRelativeTime} from "@/lib/presentation";

const text = componentsText.dispatch;

function defaultAgentStorageKey(principalId: string, projectId: string): string {
  return `dispatch-default:${principalId}:${projectId}`;
}

interface RememberedAgent {
  readonly displayName: string;
  readonly id: string;
}

interface RememberedAgentPreference {
  readonly agent: RememberedAgent | null;
  readonly storageKey: string;
}

const rememberedAgentSchema = z.object({
  displayName: z.string().min(1),
  id: z.string().min(1),
});

function readRememberedAgent(storageKey: string): RememberedAgent | null {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === null) return null;
    const parsed = rememberedAgentSchema.safeParse(JSON.parse(stored));
    if (parsed.success) return parsed.data;
    window.localStorage.removeItem(storageKey);
  } catch {
    // Invalid local convenience state is disposable; it is never authority.
  }
  return null;
}

function dispatchBatches(threadIds: readonly string[]): readonly (readonly string[])[] {
  return Array.from(
    {length: Math.ceil(threadIds.length / maximumDispatchBundleSize)},
    (_, index) => threadIds.slice(
      index * maximumDispatchBundleSize,
      (index + 1) * maximumDispatchBundleSize,
    ),
  );
}

interface DispatchAttemptResult {
  readonly dispatches: readonly AgentDispatch[];
  readonly failure: Error | null;
}

async function createDispatchBatches(
  projectId: string,
  agentId: string,
  note: string | null,
  batches: readonly (readonly string[])[],
  idempotencyKeys: readonly string[],
  index = 0,
  created: readonly AgentDispatch[] = [],
): Promise<DispatchAttemptResult> {
  const threadIds = batches[index];
  if (threadIds === undefined) return {dispatches: created, failure: null};
  try {
    const result = await api.createAgentDispatch(
      projectId,
      {agentId, note, threadIds},
      idempotencyKeys[index] ?? crypto.randomUUID(),
    );
    return createDispatchBatches(
      projectId,
      agentId,
      note,
      batches,
      idempotencyKeys,
      index + 1,
      [...created, result.dispatch],
    );
  } catch (caught) {
    return {
      dispatches: created,
      failure: caught instanceof Error ? caught : new Error("Sending failed."),
    };
  }
}

/** Connected agents first, each group in the order the server listed them. */
function connectedFirst(agents: readonly AgentPresence[]): readonly AgentPresence[] {
  return [
    ...agents.filter((agent) => agent.connected),
    ...agents.filter((agent) => !agent.connected),
  ];
}

/**
 * Send one exact annotation set to an agent with an honest tier-aware control.
 *
 * The remembered destination is a per-principal, per-project convenience. A
 * disconnected remembered agent disables the main action instead of silently
 * choosing another while a connected agent could take the work. With no agent
 * connected, a registered offline agent is still a destination: the dispatch
 * queues in its inbox until it next checks in (UXR-053). The caret lists every
 * registered agent, connected ones first and offline ones labelled, and the
 * optional bundle note. Sets above the server's per-dispatch bound are split
 * into ordered batches while one human click remains the initiating act.
 */
export function SendToAgentControl({
  agents,
  buttonSize = "xs",
  buttonVariant = "outline",
  feedback,
  label,
  noteMenu = true,
  onSent,
  oneAgentLabel,
  openCount,
  principalId,
  projectId,
  reasonDisplay = "inline",
  resolveBundle,
}: {
  /** The polled presence list, or null while the surface is reading it. */
  readonly agents: readonly AgentPresence[] | null;
  readonly buttonSize?: "default" | "sm" | "xs";
  readonly buttonVariant?: "default" | "outline" | "secondary";
  readonly feedback: DispatchFeedback;
  /** Label used before the first destination is chosen. */
  readonly label: string;
  /**
   * Whether the caret offers "send with a note". A control whose bundle is
   * created on demand turns it off, so only choosing an agent creates it.
   */
  readonly noteMenu?: boolean;
  readonly onSent: () => Promise<void>;
  /** Exact number of open, undispatched annotations represented. */
  readonly openCount: number;
  readonly oneAgentLabel?: (name: string) => string;
  readonly principalId: string;
  readonly projectId: string;
  /** Whether this control repeats its disabled-state explanation beside the buttons. */
  readonly reasonDisplay?: "hidden" | "inline";
  readonly resolveBundle: () => Promise<DispatchBundle>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [quickPending, setQuickPending] = useState(false);
  const [dialogAgents, setDialogAgents] = useState<readonly AgentPresence[]>([]);
  const [bundle, setBundle] = useState<DispatchBundle | null>(null);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<Error | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const attemptKeys = useRef<readonly string[]>([]);
  const dialogId = useId();
  const storageKey = defaultAgentStorageKey(principalId, projectId);
  const [rememberedPreference, setRememberedPreference] =
    useState<RememberedAgentPreference>(() => ({
      agent: readRememberedAgent(storageKey),
      storageKey,
    }));

  useEffect(() => {
    setRememberedPreference({
      agent: readRememberedAgent(storageKey),
      storageKey,
    });
  }, [storageKey]);

  const rememberedDefault = rememberedPreference.storageKey === storageKey
    ? rememberedPreference.agent
    : null;
  const knownConnected = agents?.filter((agent) => agent.connected) ?? null;
  const anyConnected = knownConnected !== null && knownConnected.length > 0;
  const rememberedAgent = agents?.find((agent) => agent.id === rememberedDefault?.id) ?? null;
  const rememberedDefaultMissing = agents !== null
    && rememberedDefault !== null
    && rememberedAgent === null;

  useEffect(() => {
    if (!rememberedDefaultMissing) return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // The stale destination still clears from this mount.
    }
    setRememberedPreference({agent: null, storageKey});
  }, [rememberedDefaultMissing, storageKey]);

  // The main action never falls through silently: a remembered agent that is
  // offline stays the destination when no agent is connected (its inbox
  // queues the work, UXR-053), and asks for another only when a connected
  // agent could take it instead (UXR-041). With nothing remembered, the one
  // connected agent, or else the one registered agent, is the destination.
  const unremembered = rememberedDefault === null || rememberedDefaultMissing;
  const mainAgent = rememberedAgent !== null && (rememberedAgent.connected || !anyConnected)
    ? rememberedAgent
    : unremembered && knownConnected?.length === 1
      ? knownConnected[0] ?? null
      : unremembered && !anyConnected && agents?.length === 1
        ? agents[0] ?? null
        : null;
  const disconnectedDefaultName = rememberedAgent !== null && !rememberedAgent.connected && anyConnected
    ? rememberedAgent.displayName
    : null;
  const noAgents = agents !== null && agents.length === 0;
  const nothingToSend = openCount === 0;
  const mainReason = nothingToSend
    ? text.nothingOpen
    : disconnectedDefaultName !== null
      ? text.disconnectedPickAnother(disconnectedDefaultName)
      : noAgents
        ? text.noAgentConnected
        : null;
  // An enabled send to an offline agent says where the work goes, without
  // disabling anything (UXR-053).
  const mainOfflineNote = mainReason === null && mainAgent !== null && !mainAgent.connected
    ? text.offlineQueues(mainAgent.displayName)
    : null;
  const mainLabel = mainAgent === null
    ? disconnectedDefaultName === null || oneAgentLabel === undefined
      ? label
      : oneAgentLabel(disconnectedDefaultName)
    : oneAgentLabel === undefined
      ? label
      : oneAgentLabel(mainAgent.displayName);
  const trimmedNote = note.trim();
  const noteTooLong = trimmedNote.length > maximumDispatchNoteCharacters;
  const orderedDialogAgents = connectedFirst(dialogAgents);
  const threadIds = bundle?.threadIds ?? [];

  const rememberAgent = (agent: AgentPresence): void => {
    const next = {displayName: agent.displayName, id: agent.id};
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The destination remains remembered for this mount.
    }
    setRememberedPreference({agent: next, storageKey});
  };

  const reportAttempt = async (
    agent: AgentPresence,
    resolved: DispatchBundle,
    result: DispatchAttemptResult,
  ): Promise<void> => {
    if (result.dispatches.length > 0) {
      rememberAgent(agent);
      const sentCount = result.dispatches.reduce(
        (count, dispatch) => count + dispatch.threadIds.length,
        0,
      );
      if (result.failure === null) {
        feedback.sent({agent, dispatches: result.dispatches});
      } else {
        feedback.sent({
          agent,
          dispatches: result.dispatches,
          incompleteCount: resolved.threadIds.length - sentCount,
        });
      }
      await onSent();
      return;
    }
    feedback.sendFailed(result.failure ?? new Error("Sending failed."));
  };

  const dispatchTo = async (
    agent: AgentPresence,
    resolved: DispatchBundle,
    dispatchNote: string | null,
    keys: readonly string[],
  ): Promise<void> => {
    const result = await createDispatchBatches(
      projectId,
      agent.id,
      dispatchNote,
      dispatchBatches(resolved.threadIds),
      keys,
    );
    await reportAttempt(agent, resolved, result);
  };

  const quickSend = async (agent: AgentPresence): Promise<void> => {
    setQuickPending(true);
    try {
      const resolved = await resolveBundle();
      if (resolved.threadIds.length === 0) {
        feedback.sendFailed(new Error("Nothing open to send."));
        return;
      }
      await dispatchTo(
        agent,
        resolved,
        null,
        dispatchBatches(resolved.threadIds).map(() => crypto.randomUUID()),
      );
    } catch (caught) {
      feedback.sendFailed(
        caught instanceof Error ? caught : new Error("Sending failed."),
      );
    } finally {
      setQuickPending(false);
    }
  };

  const prepareNote = async (): Promise<void> => {
    setLoading(true);
    setError(null);
    attemptKeys.current = [];
    try {
      const [listedAgents, resolved] = await Promise.all([
        api.agentPresence(),
        resolveBundle(),
      ]);
      setDialogAgents(listedAgents);
      setBundle(resolved);
      // Connected first; an offline agent is preselected only when none is
      // connected, the remembered one before the others (UXR-053).
      const preferred = listedAgents.find((agent) =>
        agent.id === rememberedDefault?.id && agent.connected
      ) ?? listedAgents.find((agent) => agent.connected)
        ?? listedAgents.find((agent) => agent.id === rememberedDefault?.id)
        ?? listedAgents[0] ?? null;
      setAgentId(preferred?.id ?? null);
      setNow(Date.now());
    } catch (caught) {
      setError(
        caught instanceof Error ? caught : new Error("Agent loading failed."),
      );
    } finally {
      setLoading(false);
    }
  };

  const changeNoteOpen = (nextOpen: boolean): void => {
    setNoteOpen(nextOpen);
    if (nextOpen) {
      void prepareNote();
      return;
    }
    setDialogAgents([]);
    setBundle(null);
    setAgentId(null);
    setNote("");
    setError(null);
    attemptKeys.current = [];
  };

  const sendWithNote = async (): Promise<void> => {
    const chosen = dialogAgents.find((agent) => agent.id === agentId) ?? null;
    if (chosen === null || bundle === null || threadIds.length === 0 || noteTooLong) return;
    const batches = dispatchBatches(threadIds);
    if (attemptKeys.current.length !== batches.length) {
      attemptKeys.current = batches.map(() => crypto.randomUUID());
    }
    setPending(true);
    setError(null);
    try {
      await dispatchTo(
        chosen,
        bundle,
        trimmedNote === "" ? null : trimmedNote,
        attemptKeys.current,
      );
      changeNoteOpen(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error("Sending failed."));
    } finally {
      setPending(false);
    }
  };

  const menuAgents = connectedFirst(agents ?? []).filter((agent) =>
    mainAgent === null || agent.id !== mainAgent.id
  );
  const caretDisabled = agents === null || noAgents || nothingToSend || quickPending;

  return (
    <div className="as-send-to-agent inline-flex flex-wrap items-center gap-2">
      <span className="as-send-to-agent__buttons inline-flex">
        <Button
          aria-busy={quickPending || agents === null}
          aria-describedby={mainReason === null && mainOfflineNote === null ? undefined : `${dialogId}-reason`}
          className="as-send-to-agent__primary"
          disabled={mainAgent === null || mainReason !== null || quickPending}
          onClick={() => {
            if (mainAgent !== null) void quickSend(mainAgent);
          }}
          size={buttonSize}
          title={mainReason ?? undefined}
          type="button"
          variant={buttonVariant}
        >
          {agents === null ? (
            <span
              aria-hidden
              className="size-3 animate-spin rounded-full border border-current border-t-transparent motion-reduce:animate-none"
            />
          ) : mainAgent === null ? null : (
            <PresenceGlyph
              className="-my-1"
              kind={mainAgent.kind}
              ring={presenceRing(mainAgent)}
            />
          )}
          <span className="min-w-0 truncate">
            {quickPending ? text.sending : mainLabel}
          </span>
        </Button>
        <Popover onOpenChange={setMenuOpen} open={menuOpen}>
          <PopoverTrigger
            render={(
              <Button
                aria-describedby={caretDisabled && mainReason !== null ? `${dialogId}-reason` : undefined}
                aria-label={text.chooseAgentOrNote}
                className="as-send-to-agent__menu -ml-px px-1.5"
                disabled={caretDisabled}
                title={caretDisabled ? mainReason ?? undefined : undefined}
                size={buttonSize}
                type="button"
                variant={buttonVariant}
              />
            )}
          >
            <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={1.8} />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 gap-2 p-2">
            {menuAgents.length === 0 ? null : (
              <div className="grid gap-1">
                {menuAgents.map((agent) => (
                  <button
                    className="flex items-center gap-3 p-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
                    key={agent.id}
                    onClick={() => {
                      setMenuOpen(false);
                      void quickSend(agent);
                    }}
                    type="button"
                  >
                    <PresenceGlyph kind={agent.kind} ring={presenceRing(agent)} />
                    <span className="min-w-0">
                      <strong className="block truncate text-sm">{agent.displayName}</strong>
                      <span className="block truncate text-xs text-muted-foreground">
                        {agent.workingDirectory}
                      </span>
                      {agent.connected ? null : (
                        <span className="as-send-to-agent__offline block truncate text-xs text-muted-foreground">
                          {text.offlineInbox}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {noteMenu ? (
              <button
                className="border-t p-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => {
                  setMenuOpen(false);
                  changeNoteOpen(true);
                }}
                type="button"
              >
                {text.sendWithNoteMenu}
              </button>
            ) : null}
          </PopoverContent>
        </Popover>
      </span>
      {/* A disabled send always says why: shown beside the buttons, or kept
          for assistive technology and the hover title (UXR-041). */}
      {/* An enabled send to an offline agent carries where the work goes the
          same way (UXR-053). */}
      {mainReason === null && mainOfflineNote === null ? null : reasonDisplay === "hidden" ? (
        <span className="sr-only" id={`${dialogId}-reason`}>{mainReason ?? mainOfflineNote}</span>
      ) : (
        <span className="text-xs text-muted-foreground" id={`${dialogId}-reason`} role="status">
          {mainReason ?? mainOfflineNote}
        </span>
      )}

      <Dialog onOpenChange={changeNoteOpen} open={noteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{text.sendWithNoteTitle}</DialogTitle>
            <DialogDescription>
              {text.sendWithNoteDescription}
            </DialogDescription>
          </DialogHeader>

          {error === null ? null : (
            <p className="text-sm leading-6 text-destructive">{errorMessage(error)}</p>
          )}

          {loading ? (
            <p className="text-sm text-muted-foreground">{text.readingAgents}</p>
          ) : dialogAgents.length === 0 ? (
            <p className="text-sm leading-6 text-muted-foreground">
              {text.noAgentConnected}
            </p>
          ) : (
            <>
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">
                  {dialogAgents.some((agent) => !agent.connected) ? text.registeredAgents : text.connectedAgents}
                </legend>
                {orderedDialogAgents.map((agent) => (
                  <label className="flex items-start gap-3 rounded-[var(--radius-pill)] border p-3" key={agent.id}>
                    <input
                      checked={agentId === agent.id}
                      className="mt-1 size-4 accent-primary"
                      disabled={pending}
                      name={`${dialogId}-agent`}
                      onChange={() => {
                        setAgentId(agent.id);
                        attemptKeys.current = [];
                      }}
                      type="radio"
                      value={agent.id}
                    />
                    <PresenceGlyph
                      className="mt-0.5"
                      kind={agent.kind}
                      ring={presenceRing(agent)}
                    />
                    <span className="min-w-0">
                      <span className="block font-heading text-sm font-semibold">
                        {agent.displayName}
                      </span>
                      <span className="block font-mono text-xs break-all text-muted-foreground">
                        {agent.workingDirectory}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {agent.connected
                          ? text.connected
                          : text.notConnected(formatRelativeTime(agent.lastSeenAt, now))}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <div className="grid gap-2">
                <Label htmlFor={`${dialogId}-note`}>{text.noteLabel}</Label>
                <Textarea
                  aria-describedby={noteTooLong ? `${dialogId}-note-limit` : undefined}
                  aria-invalid={noteTooLong}
                  disabled={pending}
                  id={`${dialogId}-note`}
                  onChange={(event) => setNote(event.currentTarget.value)}
                  placeholder={text.notePlaceholder}
                  value={note}
                />
                {noteTooLong ? (
                  <p className="text-xs text-destructive" id={`${dialogId}-note-limit`}>
                    {text.noteTooLong(
                      maximumDispatchNoteCharacters,
                      trimmedNote.length - maximumDispatchNoteCharacters,
                    )}
                  </p>
                ) : null}
              </div>
            </>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>
              {text.cancel}
            </DialogClose>
            {dialogAgents.length === 0 ? null : (
              <Button
                disabled={pending || loading || agentId === null
                  || threadIds.length === 0 || noteTooLong}
                onClick={() => void sendWithNote()}
                type="button"
              >
                {pending ? text.sending : text.sendCount(threadIds.length)}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
