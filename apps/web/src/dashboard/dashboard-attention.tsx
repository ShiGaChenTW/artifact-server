import {useEffect, useState} from "react";

import {api, type AgentDispatch, type CommentThread} from "@/api/client";
import {refinementText} from "@/i18n/messages/review-refinements";
import {collectReviewPages, listArtifactThreads, listProjectArtifacts, mapReviewItems} from "@/lib/review-data";
import {isUnseenVersion, needsYouTotal, type NeedsYou} from "@/lib/needs-you";
import {readReviewVisits} from "@/lib/review-visits";

const text = refinementText.attention;

export interface AttentionItem {
  readonly href: string;
  readonly id: string;
  readonly label: string;
  /** The version a new-version item opens, shown as an instrument figure. */
  readonly version?: number;
}

export interface Attention {
  readonly addressed: readonly AttentionItem[];
  readonly failed: readonly AttentionItem[];
  /** Unresolved threads that no agent has addressed and no failed dispatch already lists. */
  readonly open: readonly AttentionItem[];
  readonly versions: readonly AttentionItem[] | null;
}

/** The shared definition of what needs the reader (lib/needs-you), counted from this list. */
export function attentionNeedsYou(attention: Attention): NeedsYou {
  return {
    failedDispatches: attention.failed.length,
    openThreads: attention.addressed.length + attention.open.length,
    unseenVersions: attention.versions?.length ?? 0,
  };
}

/** How many things the list holds; null while the versions cannot be known. */
export function attentionTotal(attention: Attention): number {
  return needsYouTotal(attentionNeedsYou(attention));
}

function listDispatches(projectId: string): Promise<readonly AgentDispatch[]> {
  return collectReviewPages((cursor) => api.agentDispatches(projectId, {
    agentId: null, cursor, limit: 100, state: null,
  }));
}

function threadHref(thread: CommentThread): string {
  return `/review?${new URLSearchParams({
    artifact: thread.artifactId,
    project: thread.projectId,
    thread: thread.id,
    version: thread.versionId,
  })}`;
}

async function loadProjectAttention(
  projectId: string,
  principalId: string,
  visits: ReturnType<typeof readReviewVisits>,
  now: number,
): Promise<Attention> {
  const [artifacts, dispatches] = await Promise.all([
    listProjectArtifacts(projectId),
    listDispatches(projectId),
  ]);
  const latestByThread = new Map<string, AgentDispatch>();
  const failedThreads = new Set<string>();
  for (const dispatch of dispatches) {
    for (const id of dispatch.threadIds) {
      if (!latestByThread.has(id)) latestByThread.set(id, dispatch);
      if (dispatch.state === "failed") failedThreads.add(id);
    }
  }
  const groups = await mapReviewItems(artifacts, async ({artifact, commentCount}) => {
    const visitedAt = visits?.[`${principalId}:${artifact.id}`];
    const currentIsNew = visits !== null
      && isUnseenVersion(artifact.currentVersionCreatedAt ?? "", visitedAt, now);
    const [threads, versionList] = await Promise.all([
      commentCount === 0 ? [] : listArtifactThreads(projectId, artifact.id, null),
      currentIsNew || visitedAt !== undefined ? api.versions(projectId, artifact.id) : [],
    ]);
    const versions = visits === null ? [] : versionList.flatMap(({version}) =>
      isUnseenVersion(version.createdAt, visitedAt, now)
      && (visitedAt !== undefined || version.id === artifact.currentVersionId) ? [{
        href: `/review?${new URLSearchParams({artifact: artifact.id, project: projectId, version: version.id})}`,
        id: version.id,
        label: artifact.name,
        version: version.number,
      }] : [],
    );
    return {name: artifact.name, threads, versions};
  });
  const threadItems = new Map<string, AttentionItem>();
  const addressed: AttentionItem[] = [];
  const open: AttentionItem[] = [];
  for (const {name, threads} of groups) {
    for (const thread of threads) {
      const item = {href: threadHref(thread), id: thread.id, label: text.thread(name, thread.body)};
      threadItems.set(thread.id, item);
      if (thread.state !== "open") continue;
      if (latestByThread.get(thread.id)?.state === "addressed") addressed.push(item);
      else if (!failedThreads.has(thread.id)) open.push(item);
    }
  }
  const failed = dispatches.filter((dispatch) => dispatch.state === "failed").map((dispatch) => {
    const thread = dispatch.threadIds.map((id) => threadItems.get(id)).find((item) => item !== undefined);
    return {
      href: thread?.href ?? `/review/dashboard?${new URLSearchParams({project: projectId})}#dispatches`,
      id: dispatch.id,
      label: thread?.label ?? dispatch.failureReason ?? dispatch.agentDisplayName,
    };
  });
  return {addressed, failed, open, versions: visits === null ? null : groups.flatMap((group) => group.versions)};
}

/** What needs the reader, loaded for one scope; null while unknown or unreadable. */
export interface AttentionState {
  readonly attention: Attention | null;
  readonly error: Error | null;
  readonly loading: boolean;
  readonly retry: () => void;
}

/** Load the three attention groups (awaiting you, new versions, failed dispatches) for one scope. */
export function useAttention(principalId: string, projectId: string | null, projectIds: readonly string[]): AttentionState {
  const [attention, setAttention] = useState<Attention | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    const visits = readReviewVisits();
    const scope = projectId === null ? projectIds : [projectId];
    const load = async (): Promise<void> => {
      try {
        const now = Date.now();
        const projects = await mapReviewItems(scope, (id) => loadProjectAttention(id, principalId, visits, now));
        if (!current) return;
        setAttention({
          addressed: projects.flatMap((project) => project.addressed),
          failed: projects.flatMap((project) => project.failed),
          open: projects.flatMap((project) => project.open),
          versions: visits === null ? null : projects.flatMap((project) => project.versions ?? []),
        });
        setError(null);
      } catch (caught) {
        if (current) {
          setAttention(null);
          setError(caught instanceof Error ? caught : new Error("Attention could not be loaded."));
        }
      } finally {
        if (current) setLoading(false);
      }
    };
    void load();
    return () => { current = false; };
  }, [principalId, projectId, projectIds, attempt]);
  return {attention, error, loading, retry: () => setAttempt((current) => current + 1)};
}

/** The attention groups in the order the summary shows them, with their labels. */
export const attentionGroups = [
  {kind: "addressed", label: text.addressed},
  {kind: "open", label: text.open},
  {kind: "versions", label: text.versions},
  {kind: "failed", label: text.failed},
] as const;

export type AttentionKind = (typeof attentionGroups)[number]["kind"];
