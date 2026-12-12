import {useCallback, useEffect, useState} from "react";

import {api, type AgentPresence} from "@/api/client";
import {useCommentPoll} from "@/components/comments/comment-poll";

/**
 * Which agents are registered, read from the server and kept fresh. The title
 * bar's send position reads it so its label follows the agent state alone, the
 * same in Reading and Annotate: `registered` is null until the first answer.
 */
export function useAgentPresence(active: boolean) {
  const [agents, setAgents] = useState<readonly AgentPresence[] | null>(null);
  const load = useCallback(async (): Promise<void> => {
    try {
      setAgents(await api.agentPresence());
    } catch {
      // The comments panel reports a failed read; the title bar keeps its last answer.
    }
  }, []);
  useEffect(() => {
    if (active) void load();
  }, [active, load]);
  useCommentPoll(load, active);
  return {agents, registered: agents === null ? null : agents.length > 0} as const;
}
