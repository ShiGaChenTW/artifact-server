import type {AgentDispatchState} from "@/api/client";
import {StatusBadge} from "@/components/product";
import {componentsText} from "@/i18n/messages/components";

const stateLabels = componentsText.dispatch.state satisfies Record<AgentDispatchState, string>;

/** True while a send can still be called back from its agent. */
export function dispatchIsCancelable(state: AgentDispatchState): boolean {
  return state === "queued" || state === "claimed";
}

/**
 * Delivery state of the send that carried one annotation away. A surface may
 * name a state in its own words (the board reads claimed and delivered as
 * Working, UXR-046) without changing what the state means elsewhere.
 */
export function DispatchStateChip({label, state}: {readonly label?: string | undefined; readonly state: AgentDispatchState}) {
  return (
    <StatusBadge
      tone={state === "failed" || state === "canceled"
        ? "danger"
        : state === "addressed"
          ? "neutral"
          : "primary"}
    >
      {label ?? stateLabels[state]}
    </StatusBadge>
  );
}
