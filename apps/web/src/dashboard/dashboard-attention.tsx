import {useEffect, useState} from "react";

import {api, type AgentDispatch, type CommentThread} from "@/api/client";
import {refinementText} from "@/i18n/messages/review-refinements";
import {collectReviewPages, listArtifactThreads, listProjectArtifacts, mapReviewItems} from "@/lib/review-data";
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
  readonly versions: readonly AttentionItem[] | null;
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
): Promise<Attention> {
  const [artifacts, dispatches] = await Promise.all([
    listProjectArtifacts(projectId),
    listDispatches(projectId),
  ]);
  const latestByThread = new Map<string, AgentDispatch>();
  const wantedThreads = new Set<string>();
  for (const dispatch of dispatches) {
    for (const id of dispatch.threadIds) {
      if (!latestByThread.has(id)) latestByThread.set(id, dispatch);
      if (dispatch.state === "addressed" || dispatch.state === "failed") wantedThreads.add(id);
    }
  }
  const groups = await mapReviewItems(artifacts, async ({artifact, commentCount}) => {
    const visitedAt = visits?.[`${principalId}:${artifact.id}`];
    const [threads, versionList] = await Promise.all([
      commentCount === 0 || wantedThreads.size === 0
        ? [] : listArtifactThreads(projectId, artifact.id, null),
      visitedAt === undefined ? [] : api.versions(projectId, artifact.id),
    ]);
    const versions = visitedAt === undefined ? [] : versionList.flatMap(({version}) =>
      Date.parse(version.createdAt) > visitedAt ? [{
        href: `/review?${new URLSearchParams({artifact: artifact.id, project: projectId, version: version.id})}`,
        id: version.id,
        label: artifact.name,
        version: version.number,
      }] : [],
    );
    return {name: artifact.name, threads: threads.filter((thread) => wantedThreads.has(thread.id)), versions};
  });
  const threadItems = new Map<string, AttentionItem>();
  const addressed: AttentionItem[] = [];
  for (const {name, threads} of groups) {
    for (const thread of threads) {
      const item = {href: threadHref(thread), id: thread.id, label: text.thread(name, thread.body)};
      threadItems.set(thread.id, item);
      if (thread.state === "open" && latestByThread.get(thread.id)?.state === "addressed") addressed.push(item);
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
  return {addressed, failed, versions: visits === null ? null : groups.flatMap((group) => group.versions)};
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
        const projects = await mapReviewItems(scope, (id) => loadProjectAttention(id, principalId, visits));
        if (!current) return;
        setAttention({
          addressed: projects.flatMap((project) => project.addressed),
          failed: projects.flatMap((project) => project.failed),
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
  {kind: "versions", label: text.versions},
  {kind: "failed", label: text.failed},
] as const;

export type AttentionKind = (typeof attentionGroups)[number]["kind"];
