import {api, type AgentDispatch} from "@/api/client";

const dispatchPageSize = 100;

async function loadDispatchIndexPage(
  projectId: string,
  wanted: Set<string>,
  index: Map<string, AgentDispatch>,
  cursor: string | null,
): Promise<ReadonlyMap<string, AgentDispatch>> {
  if (wanted.size === 0) return index;
  const listed = await api.agentDispatches(projectId, {
    agentId: null,
    cursor,
    limit: dispatchPageSize,
    state: null,
  });
  for (const dispatch of listed.items) {
    for (const threadId of dispatch.threadIds) {
      if (wanted.delete(threadId)) index.set(threadId, dispatch);
    }
  }
  return listed.nextCursor === null
    ? index
    : loadDispatchIndexPage(projectId, wanted, index, listed.nextCursor);
}

/** The newest send that carried each named thread away. */
export function loadDispatchIndex(
  projectId: string,
  threadIds: readonly string[],
): Promise<ReadonlyMap<string, AgentDispatch>> {
  return loadDispatchIndexPage(
    projectId,
    new Set(threadIds),
    new Map<string, AgentDispatch>(),
    null,
  );
}

async function loadDispatchesByIdPage(
  projectId: string,
  agentId: string,
  wanted: Set<string>,
  found: Map<string, AgentDispatch>,
  cursor: string | null,
): Promise<ReadonlyMap<string, AgentDispatch>> {
  if (wanted.size === 0) return found;
  const listed = await api.agentDispatches(projectId, {
    agentId,
    cursor,
    limit: dispatchPageSize,
    state: null,
  });
  for (const dispatch of listed.items) {
    if (wanted.delete(dispatch.id)) found.set(dispatch.id, dispatch);
  }
  return listed.nextCursor === null
    ? found
    : loadDispatchesByIdPage(projectId, agentId, wanted, found, listed.nextCursor);
}

/**
 * The current state of named dispatches to one agent, read through the
 * existing dispatch list, so a notice can ask before calling back one the
 * agent has claimed since it was sent (UXR-048). A dispatch the list no
 * longer names is left out.
 */
export function loadDispatchesById(
  projectId: string,
  agentId: string,
  dispatchIds: readonly string[],
): Promise<ReadonlyMap<string, AgentDispatch>> {
  return loadDispatchesByIdPage(
    projectId,
    agentId,
    new Set(dispatchIds),
    new Map<string, AgentDispatch>(),
    null,
  );
}
