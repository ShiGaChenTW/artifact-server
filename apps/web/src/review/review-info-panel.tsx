import {useCallback, useEffect, useId, useState} from "react";

import {
  api,
  ApiError,
  type AgentDispatchState,
  type AgentPresence,
  type Artifact,
  type ArtifactDescription,
} from "@/api/client";
import {useCommentPoll} from "@/components/comments/comment-poll";
import {bundleOf, type DispatchBundle} from "@/components/dispatch/dispatch-bundle";
import {DispatchStateChip} from "@/components/dispatch/dispatch-state";
import {type DispatchFeedback, useDispatchUndo} from "@/components/dispatch/dispatch-toast";
import {SendToAgentControl} from "@/components/dispatch/send-to-agent-dialog";
import {descriptionText} from "@/i18n/messages/descriptions";
import {errorMessage, formatTimestamp} from "@/lib/presentation";
import {descriptionRepeatsName} from "./file-description.tsx";
import {principalLabel} from "./review-comments.tsx";
import {visibleArtifactName} from "./review-folders.tsx";

const text = descriptionText.panel;

/** Grapheme limits the server enforces (file-descriptions-spec.md §2). */
const shortLimit = 30;
const longLimit = 200;
/** How often a pending agent request checks for the new text and the send's fate. */
const requestPollMilliseconds = 2_500;

const graphemes = new Intl.Segmenter(undefined, {granularity: "grapheme"});

/** Count what the server counts: graphemes after NFC normalization and trimming. */
function graphemeCount(value: string): number {
  return Array.from(graphemes.segment(value.normalize("NFC").trim())).length;
}

/** Empty after trimming means no description. */
function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** What identifies one stored description, so a change by anyone is noticed. */
function descriptionStamp(description: ArtifactDescription | null | undefined): string {
  return description === null || description === undefined
    ? "none"
    : `${description.versionId}|${description.updatedAt}|${description.short ?? ""}|${description.long ?? ""}`;
}

type RequestKind = "describe" | "update";

interface PendingRequest {
  readonly agentId: string;
  readonly agentName: string;
  readonly dispatchIds: readonly string[];
  readonly stamp: string;
  /** Null while the send is on its way; a failed or canceled state once it ended without the text. */
  readonly ended: AgentDispatchState | null;
}

/**
 * The Review information panel (DSC-003, DSC-004): the file name, both
 * descriptions with their anchor version and author, the stale notice, the
 * editor, and the request that asks a registered agent to write them.
 * Readers without management permission see the text and the stale notice only.
 */
export function ReviewInfoPanel({
  artifact,
  canManage,
  currentVersionNumber,
  fileName,
  onArtifactChanged,
  principal,
  versionNumber,
}: {
  readonly artifact: Artifact;
  readonly canManage: boolean;
  readonly currentVersionNumber: number;
  /** The entry file's real name in the version on screen; the artifact's own name stands in when none is open. */
  readonly fileName: string | null;
  readonly onArtifactChanged: (artifact: Artifact) => void;
  readonly principal: {readonly displayName?: string | undefined; readonly id: string};
  readonly versionNumber: (versionId: string) => number | null;
}) {
  const description = artifact.description;
  const [editing, setEditing] = useState<{readonly guard: string; readonly long: string; readonly short: string} | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [agents, setAgents] = useState<readonly AgentPresence[] | null>(null);
  const [request, setRequest] = useState<PendingRequest | null>(null);
  const fieldId = useId();

  const loadAgents = useCallback(async (): Promise<void> => {
    try {
      setAgents(await api.agentPresence());
    } catch {
      // Presence is advisory: without it the request control stays disabled.
    }
  }, []);
  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);
  useCommentPoll(loadAgents, canManage);

  const reload = useCallback(async (): Promise<Artifact | null> => {
    try {
      const loaded = await api.artifact(artifact.projectId, artifact.id);
      onArtifactChanged(loaded.artifact);
      return loaded.artifact;
    } catch {
      return null;
    }
  }, [artifact.id, artifact.projectId, onArtifactChanged]);

  // A request stands until the description changes or the send ends without it.
  const currentStamp = descriptionStamp(description);
  useEffect(() => {
    if (request !== null && request.stamp !== currentStamp) setRequest(null);
  }, [currentStamp, request]);
  const checkRequest = useCallback(async (standing: PendingRequest): Promise<void> => {
    await reload();
    try {
      const listed = await api.agentDispatches(artifact.projectId, {
        agentId: standing.agentId, cursor: null, limit: 100, state: null,
      });
      const ended = listed.items.find((dispatch) =>
        standing.dispatchIds.includes(dispatch.id)
        && (dispatch.state === "failed" || dispatch.state === "canceled"));
      if (ended !== undefined) {
        setRequest((current) => current === null ? null : {...current, ended: ended.state});
      }
    } catch {
      // The next tick asks again.
    }
  }, [artifact.projectId, reload]);
  const waiting = request !== null && request.ended === null ? request : null;
  useEffect(() => {
    const timer = waiting === null
      ? null
      : window.setInterval(() => void checkRequest(waiting), requestPollMilliseconds);
    return () => {
      if (timer !== null) window.clearInterval(timer);
    };
  }, [checkRequest, waiting]);

  const dispatchUndo = useDispatchUndo(artifact.projectId, async () => {
    setRequest((current) => current === null ? null : {...current, ended: "canceled"});
    await loadAgents();
  });
  const requestFeedback: DispatchFeedback = {
    sendFailed: dispatchUndo.feedback.sendFailed,
    sent: (sent) => {
      dispatchUndo.feedback.sent(sent);
      setRequest({
        agentId: sent.agent.id,
        agentName: sent.agent.displayName,
        dispatchIds: sent.dispatches.map((dispatch) => dispatch.id),
        ended: null,
        stamp: currentStamp,
      });
    },
  };
  const requestBundle = (kind: RequestKind) => async (): Promise<DispatchBundle> => {
    const created = await api.createComment(
      artifact.projectId,
      artifact.id,
      artifact.currentVersionId,
      {anchor: {kind: "page"}, body: descriptionText.request[kind], path: null},
      crypto.randomUUID(),
    );
    return bundleOf([created.thread.id]);
  };
  const noAgent = agents !== null && !agents.some((agent) => agent.connected);
  const requestControl = (kind: RequestKind) => request !== null && request.ended === null ? null : (
    <div className="as-info-panel__request">
      <SendToAgentControl
        agents={agents}
        buttonSize="sm"
        buttonVariant="outline"
        feedback={requestFeedback}
        label={kind === "describe" ? text.askDescribe : text.askUpdate}
        noteMenu={false}
        onSent={async () => undefined}
        openCount={1}
        principalId={principal.id}
        projectId={artifact.projectId}
        reasonDisplay="hidden"
        resolveBundle={requestBundle(kind)}
      />
      {noAgent ? <span className="as-info-panel__hint" role="status">{text.noAgent}</span> : null}
    </div>
  );

  const conflictOrFailure = async (failure: Error): Promise<void> => {
    if (failure instanceof ApiError && failure.code === "PUBLISH_CONFLICT") {
      setNotice(text.versionConflict);
      setEditing(null);
      await reload();
      return;
    }
    setNotice(errorMessage(failure));
  };

  const save = async (): Promise<void> => {
    if (editing === null) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await api.setArtifactDescription(
        artifact,
        editing.guard,
        {long: textOrNull(editing.long), short: textOrNull(editing.short)},
        crypto.randomUUID(),
      );
      onArtifactChanged({...artifact, description: result.description});
      setEditing(null);
    } catch (caught) {
      await conflictOrFailure(caught instanceof Error ? caught : new Error(text.saveFailed));
    } finally {
      setSaving(false);
    }
  };

  const confirm = async (): Promise<void> => {
    setSaving(true);
    setNotice(null);
    try {
      const result = await api.confirmArtifactDescription(artifact, artifact.currentVersionId, crypto.randomUUID());
      onArtifactChanged({...artifact, description: result.description});
    } catch (caught) {
      await conflictOrFailure(caught instanceof Error ? caught : new Error(text.saveFailed));
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (): void => {
    setNotice(null);
    setEditing({
      guard: artifact.currentVersionId,
      long: description?.long ?? "",
      short: description?.short ?? "",
    });
  };

  const authorName = (principalId: string): string => {
    if (principalId === principal.id) return principal.displayName ?? text.you;
    // The local token's raw id is never shown; it reads as this machine.
    return agents?.find((agent) => agent.principalId === principalId)?.displayName ?? principalLabel(principalId);
  };

  const shortCount = editing === null ? 0 : graphemeCount(editing.short);
  const longCount = editing === null ? 0 : graphemeCount(editing.long);
  const shortOver = shortCount > shortLimit;
  const longOver = longCount > longLimit;
  const writtenVersion = description === null || description === undefined ? null : versionNumber(description.versionId);

  return (
    <div className="as-inspector-stack as-info-panel">
      {dispatchUndo.element}
      <section className="as-inspector-section">
        <div className="as-inspector-section__body">
          <dl className="as-info-panel__field">
            <dt>{text.name}</dt>
            <dd className="as-info-panel__name">{visibleArtifactName(fileName ?? artifact.name)}</dd>
          </dl>
        </div>
      </section>

      {notice === null ? null : <p className="as-info-panel__notice" role="alert">{notice}</p>}

      {description === undefined ? null : editing !== null ? (
        <form
          className="as-info-panel__editor"
          onSubmit={(event) => {
            event.preventDefault();
            if (!shortOver && !longOver) void save();
          }}
        >
          <label htmlFor={`${fieldId}-short`}>{text.short}</label>
          <input
            aria-describedby={`${fieldId}-short-count`}
            aria-invalid={shortOver}
            autoFocus
            disabled={saving}
            id={`${fieldId}-short`}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setEditing((current) => current === null ? null : {...current, short: value});
            }}
            value={editing.short}
          />
          <p className="as-info-panel__count" data-over={shortOver} id={`${fieldId}-short-count`}>
            <span>{`${shortCount} / ${shortLimit}`}</span>
            {shortOver ? <span>{text.overLimit(shortLimit)}</span> : null}
          </p>
          <label htmlFor={`${fieldId}-long`}>{text.long}</label>
          <textarea
            aria-describedby={`${fieldId}-long-count`}
            aria-invalid={longOver}
            disabled={saving}
            id={`${fieldId}-long`}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setEditing((current) => current === null ? null : {...current, long: value});
            }}
            rows={5}
            value={editing.long}
          />
          <p className="as-info-panel__count" data-over={longOver} id={`${fieldId}-long-count`}>
            <span>{`${longCount} / ${longLimit}`}</span>
            {longOver ? <span>{text.overLimit(longLimit)}</span> : null}
          </p>
          <div className="as-info-panel__actions">
            <button className="as-button as-button--primary" disabled={saving || shortOver || longOver} type="submit">
              {saving ? text.saving : text.save}
            </button>
            <button className="as-button" disabled={saving} onClick={() => setEditing(null)} type="button">
              {text.cancel}
            </button>
          </div>
        </form>
      ) : description === null ? (
        <section className="as-inspector-section as-info-panel__empty">
          <div className="as-inspector-section__body">
            <p className="as-inspector-empty">{text.empty}</p>
            {canManage ? (
              <div className="as-info-panel__actions">
                {requestControl("describe")}
                <button className="as-button" onClick={startEditing} type="button">{text.writeYourself}</button>
              </div>
            ) : null}
          </div>
        </section>
      ) : (
        <section className="as-inspector-section">
          <div className="as-inspector-section__body">
            {descriptionRepeatsName(fileName ?? artifact.name, description.short) || descriptionRepeatsName(artifact.name, description.short) ? null : (
              <dl className="as-info-panel__field">
                <dt>{text.short}</dt>
                <dd className="as-info-panel__short">{description.short ?? ""}</dd>
              </dl>
            )}
            <dl className="as-info-panel__field">
              <dt>{text.long}</dt>
              <dd className="as-info-panel__long">{description.long ?? ""}</dd>
            </dl>
            <p className="as-info-panel__meta">
              {text.written(writtenVersion, authorName(description.authorPrincipalId), formatTimestamp(description.updatedAt))}
            </p>
            {description.stale ? (
              <div className="as-info-panel__stale" role="note">
                <p>{text.staleNotice(writtenVersion, currentVersionNumber)}</p>
                {canManage ? (
                  <div className="as-info-panel__actions">
                    <button className="as-button" disabled={saving} onClick={() => void confirm()} type="button">
                      {text.stillAccurate}
                    </button>
                    {requestControl("update")}
                  </div>
                ) : null}
              </div>
            ) : null}
            {canManage ? (
              <div className="as-info-panel__actions">
                <button className="as-button" onClick={startEditing} type="button">{text.edit}</button>
              </div>
            ) : null}
          </div>
        </section>
      )}

      {request === null ? null : request.ended === null ? (
        <p className="as-info-panel__requested" role="status">{text.requested(request.agentName)}</p>
      ) : (
        <p className="as-info-panel__requested" role="alert">
          <DispatchStateChip state={request.ended} />
          <span>{text.requestFailed(request.agentName)}</span>
        </p>
      )}
    </div>
  );
}
