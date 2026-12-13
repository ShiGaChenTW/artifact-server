import {useEffect, useState} from "react";

import {api, type AgentDispatch, type CommentThread} from "@/api/client";
import {refinementText} from "@/i18n/messages/review-refinements";
import {collectReviewPages, listArtifactThreads, listProjectArtifacts, mapReviewItems} from "@/lib/review-data";
import {isHeldByAgent, needsYouFromSummary, needsYouTotal, unseenVersionWindowMs, type NeedsYou} from "@/lib/needs-you";
import {readReviewVisits} from "@/lib/review-visits";
import {reviewAnchorSchema} from "@/review-frame/protocol";

const text = refinementText.attention;

/** Where a thread sits in its artifact, for Home's second line (design critique round 4, S8). */
export interface AttentionThread {
  readonly artifact: string;
  /** What the reviewer wrote. */
  readonly body: string;
  readonly createdAt: string;
  /** The heading the passage sits under, when the page recorded one. */
  readonly heading?: string | undefined;
  /** The thread's place among its version's threads, top to bottom, counted from 1; null for a whole-version comment. */
  readonly ordinal: number | null;
  /** The passage the comment was written on; empty for a whole-version comment. */
  readonly passage: string;
}

export interface AttentionItem {
  /** When the version an unread-version item opens was published. */
  readonly createdAt?: string | undefined;
  /** The artifact's short description, when it has one. */
  readonly description?: string | undefined;
  readonly href: string;
  readonly id: string;
  readonly label: string;
  /** For a thread: the comment, the passage it is on, and where that passage sits. */
  readonly thread?: AttentionThread | undefined;
  /** The version an unread-version item opens, shown as an instrument figure. */
  readonly version?: number;
}

export interface Attention {
  readonly addressed: readonly AttentionItem[];
  readonly failed: readonly AttentionItem[];
  /** Unresolved threads a live dispatch holds: they wait on an agent, not on the reader, and are not counted. */
  readonly held: readonly AttentionItem[];
  /** Unresolved threads that no agent has addressed and no failed dispatch already lists. */
  readonly open: readonly AttentionItem[];
  readonly versions: readonly AttentionItem[] | null;
}

/** The shared definition of what needs the reader (lib/needs-you), counted from this list. */
export function attentionNeedsYou(attention: Attention): NeedsYou {
  return {
    failedDispatches: attention.failed.length,
    heldByAgent: attention.held.length,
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

/**
 * Each thread's place among its version's threads, top to bottom, the way
 * Review numbers its cards before the page reports where passages landed:
 * by stored offset, then oldest first. A whole-version comment has no place.
 */
function threadPlaces(artifact: string, threads: readonly CommentThread[]): ReadonlyMap<string, AttentionThread> {
  const places = new Map<string, AttentionThread>();
  for (const versionThreads of Map.groupBy(threads, (thread) => thread.versionId).values()) {
    const parsed = versionThreads.map((thread) => {
      const anchor = reviewAnchorSchema.safeParse(thread.anchor);
      const offset = anchor.success && anchor.data.textContext !== undefined ? anchor.data.textContext.offset : Number.MAX_SAFE_INTEGER;
      return {anchor, offset, thread};
    });
    const ordered = parsed.toSorted((left, right) => left.offset - right.offset
      || left.thread.createdAt.localeCompare(right.thread.createdAt)
      || left.thread.id.localeCompare(right.thread.id));
    let ordinal = 0;
    for (const {anchor, thread} of ordered) {
      const passage = anchor.success ? anchor.data.originalText.trim() : "";
      const placed = anchor.success && (passage !== "" || anchor.data.htmlAnchor !== null);
      if (placed) ordinal += 1;
      places.set(thread.id, {
        artifact,
        body: thread.body,
        createdAt: thread.createdAt,
        heading: anchor.success ? anchor.data.textContext?.heading : undefined,
        ordinal: placed ? ordinal : null,
        passage,
      });
    }
  }
  return places;
}

async function loadProjectAttention(
  projectId: string,
  principalId: string,
  visits: ReturnType<typeof readReviewVisits>,
  now: number,
  /** The server's count of artifacts whose current version nobody has viewed; null when it cannot be read. */
  unseenCount: number | null,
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
  // The server says how many versions are unread (the count Projects shows);
  // the rows are the newest recent versions this browser has not opened since.
  const unread = new Set(unseenCount === null ? [] : artifacts
    .map(({artifact}) => artifact)
    .filter((artifact) => {
      const created = Date.parse(artifact.currentVersionCreatedAt ?? "");
      if (Number.isNaN(created) || now - created > unseenVersionWindowMs) return false;
      const visitedAt = visits?.[`${principalId}:${artifact.id}`];
      return visitedAt === undefined || created > visitedAt;
    })
    .toSorted((left, right) => Date.parse(right.currentVersionCreatedAt ?? "") - Date.parse(left.currentVersionCreatedAt ?? ""))
    .slice(0, unseenCount)
    .map((artifact) => artifact.id));
  const groups = await mapReviewItems(artifacts, async ({artifact, commentCount}) => {
    const [threads, versionList] = await Promise.all([
      commentCount === 0 ? [] : listArtifactThreads(projectId, artifact.id, null),
      unread.has(artifact.id) ? api.versions(projectId, artifact.id) : [],
    ]);
    const versions = versionList.flatMap(({version}) => version.id === artifact.currentVersionId ? [{
      createdAt: version.createdAt,
      description: artifact.description?.short ?? undefined,
      href: `/review?${new URLSearchParams({artifact: artifact.id, project: projectId, version: version.id})}`,
      id: version.id,
      label: artifact.name,
      version: version.number,
    }] : []);
    return {name: artifact.name, threads, versions};
  });
  const threadItems = new Map<string, AttentionItem>();
  const addressed: AttentionItem[] = [];
  const held: AttentionItem[] = [];
  const open: AttentionItem[] = [];
  for (const {name, threads} of groups) {
    const places = threadPlaces(name, threads);
    for (const thread of threads) {
      const item: AttentionItem = {
        href: threadHref(thread),
        id: thread.id,
        label: text.thread(name, thread.body),
        thread: places.get(thread.id),
      };
      threadItems.set(thread.id, item);
      if (thread.state !== "open") continue;
      const latest = latestByThread.get(thread.id)?.state;
      if (latest !== undefined && isHeldByAgent(latest)) held.push(item);
      else if (latest === "addressed") addressed.push(item);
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
  return {addressed, failed, held, open, versions: unseenCount === null ? null : groups.flatMap((group) => group.versions)};
}

/** What needs the reader, loaded for one scope; null while unknown or unreadable. */
export interface AttentionState {
  readonly attention: Attention | null;
  readonly error: Error | null;
  readonly loading: boolean;
  readonly retry: () => void;
}

/** Load the attention groups (awaiting you, unread versions, failed dispatches, and the threads an agent holds) for one scope. */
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
        // The unread count is the server's, the same figure the projects page shows; a server that reports none leaves it unknown.
        const summaries = await api.projectSummaries().catch(() => null);
        const unseenFor = (id: string): number | null => {
          if (summaries === null) return null;
          const summary = summaries.projects.find((candidate) => candidate.projectId === id);
          return summary === undefined ? 0 : needsYouFromSummary(summary).unseenVersions;
        };
        const projects = await mapReviewItems(scope, (id) => loadProjectAttention(id, principalId, visits, now, unseenFor(id)));
        if (!current) return;
        setAttention({
          addressed: projects.flatMap((project) => project.addressed),
          failed: projects.flatMap((project) => project.failed),
          held: projects.flatMap((project) => project.held),
          open: projects.flatMap((project) => project.open),
          versions: summaries === null ? null : projects.flatMap((project) => project.versions ?? []),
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
  {kind: "held", label: text.held},
] as const;

export type AttentionKind = (typeof attentionGroups)[number]["kind"];
