import {ArrowRight01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useEffect, useState} from "react";

import {api, type InsightActivityEvent, type InsightWindow} from "@/api/client";
import {EmptyState, ErrorState, LoadingState} from "@/components/product";
import {Button} from "@/components/ui/button";
import {intlLocale, locale} from "@/i18n/locale";
import {dashboardText} from "@/i18n/messages/dashboard";
import {formatTimestamp} from "@/lib/presentation";
import {activityActorLabel, activityGroupLabel, activityLabel, artifactReviewHref} from "./dashboard-format.ts";

const text = dashboardText.activity;

type ActivityState =
  | {readonly status: "loading"}
  | {readonly error: Error; readonly status: "failed"}
  | {
    readonly events: readonly InsightActivityEvent[];
    readonly loadingMore: boolean;
    readonly nextCursor: string | null;
    readonly status: "ready";
  };

/** Newest-first durable changes for the selected scope and window. */
export function ActivitySection({
  now,
  onSettled,
  ownerId,
  projectId,
  projectNames,
  window,
  windowLabel,
}: {
  readonly now: number;
  /** Called once the first page of activity has loaded or failed, so Home can draw its columns at once. */
  readonly onSettled?: () => void;
  /** The signed-in principal, shown as 你 where it acted. */
  readonly ownerId: string;
  readonly projectId: string | null;
  readonly projectNames: ReadonlyMap<string, string>;
  readonly window: InsightWindow;
  readonly windowLabel: string;
}) {
  const [state, setState] = useState<ActivityState>({status: "loading"});
  const [attempt, setAttempt] = useState(0);
  const settled = state.status !== "loading";

  useEffect(() => {
    if (settled) onSettled?.();
  }, [onSettled, settled]);

  useEffect(() => {
    let current = true;
    setState({status: "loading"});
    const load = async () => {
      try {
        const page = await api.insightActivity(projectId, window, null);
        if (!current) return;
        setState({
          events: page.items,
          loadingMore: false,
          nextCursor: page.nextCursor,
          status: "ready",
        });
      } catch (caught) {
        if (current) setState({error: caught instanceof Error ? caught : new Error("The activity could not be loaded."), status: "failed"});
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [attempt, projectId, window]);

  const loadMore = async (cursor: string, events: readonly InsightActivityEvent[]) => {
    setState({events, loadingMore: true, nextCursor: cursor, status: "ready"});
    try {
      const page = await api.insightActivity(projectId, window, cursor);
      setState({
        events: [...events, ...page.items],
        loadingMore: false,
        nextCursor: page.nextCursor,
        status: "ready",
      });
    } catch (caught) {
      setState({error: caught instanceof Error ? caught : new Error("The activity could not be loaded."), status: "failed"});
    }
  };

  return (
    <section aria-labelledby="dashboard-activity-title" className="as-dashboard-section">
      <div className="as-dashboard-section__head">
        <h2 id="dashboard-activity-title">{text.title} <span className="as-dashboard-section__count">{windowLabel}</span></h2>
      </div>
      <div>
        {state.status === "loading"
          ? <LoadingState description={text.loading} />
          : null}
        {state.status === "failed"
          ? <ErrorState error={state.error} onRetry={() => setAttempt((value) => value + 1)} />
          : null}
        {state.status === "ready"
          ? (
            <div className="grid gap-4">
              {state.events.length === 0
                ? <EmptyState description={text.empty} title={text.emptyTitle} />
                : (
                  <ol aria-label={text.trail} className="as-activity as-activity--timeline">
                    {groupByDay(state.events, now).map(({day, events}) => (
                      <li aria-labelledby={`dashboard-activity-${day}`} className="as-activity__day" key={day}>
                        <h3 className="as-activity__day-title" id={`dashboard-activity-${day}`}>{text.days[day]}</h3>
                        <ol className="as-activity">
                          {groupActivity(events).map(([first, ...repeated]) => {
                            const row = (event: InsightActivityEvent) => (
                              <ActivityRow
                                day={day}
                                event={event}
                                key={event.id}
                                ownerId={ownerId}
                                projectName={projectId === null ? projectNames.get(event.projectId) ?? null : null}
                              />
                            );
                            if (repeated.length === 0) return row(first);
                            return (
                              <li className="as-activity__group" key={first.id}>
                                <details className="group">
                                  <summary className="as-activity__summary">
                                    <ActorAvatar actor={first.actor} ownerId={ownerId} />
                                    <span className="as-activity__summary-label">
                                      <HugeiconsIcon
                                        aria-hidden="true"
                                        className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
                                        icon={ArrowRight01Icon}
                                        strokeWidth={2}
                                      />
                                      {activityGroupLabel(first.kind, activityActorLabel(first.actor, ownerId) ?? "", repeated.length + 1)}
                                    </span>
                                    <ActivityTime day={day} occurredAt={first.occurredAt} />
                                  </summary>
                                  <ol className="as-activity as-activity--nested">{[first, ...repeated].map(row)}</ol>
                                </details>
                              </li>
                            );
                          })}
                        </ol>
                      </li>
                    ))}
                  </ol>
                )}
              {state.nextCursor === null
                ? null
                : (
                  <Button
                    className="justify-self-end"
                    disabled={state.loadingMore}
                    onClick={() => {
                      if (state.nextCursor !== null) void loadMore(state.nextCursor, state.events);
                    }}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {state.loadingMore ? text.loading : text.showOlder}
                  </Button>
                )}
            </div>
          )
          : null}
      </div>
    </section>
  );
}

type ActivityDay = "earlier" | "today" | "yesterday";

/**
 * Splits newest-first events into Today, Yesterday and Earlier by the
 * reader's own calendar day (ARTSV-59.17). Empty days are left out.
 */
function groupByDay(
  events: readonly InsightActivityEvent[],
  now: number,
): {readonly day: ActivityDay; readonly events: InsightActivityEvent[]}[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const days: {readonly day: ActivityDay; readonly events: InsightActivityEvent[]}[] = [];
  for (const event of events) {
    const at = Date.parse(event.occurredAt);
    const day: ActivityDay = at >= today.getTime() ? "today" : at >= yesterday.getTime() ? "yesterday" : "earlier";
    const last = days.at(-1);
    if (last?.day === day) last.events.push(event);
    else days.push({day, events: [event]});
  }
  return days;
}

/** The actor's initial in a small disc; an agent's reads in the dispatch blue. */
function ActorAvatar({actor, ownerId}: {readonly actor: InsightActivityEvent["actor"]; readonly ownerId: string}) {
  const [first = "?"] = Array.from((activityActorLabel(actor, ownerId) ?? "?").trim());
  return (
    <span aria-hidden="true" className="as-activity__avatar" data-kind={actor?.kind ?? "unknown"}>
      {first.toLocaleUpperCase()}
    </span>
  );
}

const clockTime = new Intl.DateTimeFormat(intlLocale, {timeStyle: "short"});

/**
 * One time style under the day headings (design critique round 3, Q34): the
 * heading names the day, so Today and Yesterday rows give the clock time and
 * Earlier rows the date and time. A relative "3 hours ago" under Yesterday
 * read as a contradiction.
 */
function ActivityTime({day, occurredAt}: {readonly day: ActivityDay; readonly occurredAt: string}) {
  const date = new Date(occurredAt);
  const label = day === "earlier" || Number.isNaN(date.getTime()) ? formatTimestamp(occurredAt) : clockTime.format(date);
  return (
    <time className="as-activity__when" dateTime={occurredAt} title={formatTimestamp(occurredAt)}>
      {label}
    </time>
  );
}

function groupActivity(events: readonly InsightActivityEvent[]): [InsightActivityEvent, ...InsightActivityEvent[]][] {
  const groups: [InsightActivityEvent, ...InsightActivityEvent[]][] = [];
  for (const event of events) {
    const previous = groups.at(-1);
    if (previous !== undefined && event.actor !== null
      && previous[0].actor?.principalId === event.actor.principalId && previous[0].kind === event.kind) {
      previous.push(event);
    } else {
      groups.push([event]);
    }
  }
  return groups;
}

function ActivityRow({
  day,
  event,
  ownerId,
  projectName,
}: {
  readonly day: ActivityDay;
  readonly event: InsightActivityEvent;
  readonly ownerId: string;
  readonly projectName: string | null;
}) {
  const actor = activityActorLabel(event.actor, ownerId);
  const label = activityLabel(event.kind);
  // Reader palette: an agent (a service principal) is an instrument and reads
  // in the dispatch blue; a person and an unknown actor read in ink.
  const actorTone = event.actor?.kind === "service" ? "as-activity__actor--agent" : "";
  return (
    <li className="as-activity__row">
      <ActorAvatar actor={event.actor} ownerId={ownerId} />
      <p className="as-activity__what">
        {actor === null ? null : <span className={`as-activity__actor ${actorTone}`}>{actor}{actor === text.actor.you && locale !== "en" ? "" : " "}</span>}
        {label.lead === "" ? null : <span>{label.lead}</span>}
        {event.artifactId === null || event.artifactName === null
          // Every phrase has a place for its artifact; an unreadable one is named generically.
          ? <span>{`${label.lead === "" ? "" : " "}${text.unknownArtifact}${label.trail}`}</span>
          : (
            <>
              {" "}
              <a className="as-dashboard-link" href={artifactReviewHref(event.projectId, event.artifactId)}>
                {event.artifactName}
              </a>
              {event.versionNumber === null
                ? null
                : <span className="as-version-number"> v{event.versionNumber}</span>}
              {label.trail === "" ? null : <span>{label.trail}</span>}
            </>
          )}
        {projectName === null
          ? null
          : <span className="as-activity__project">{projectName}</span>}
      </p>
      <ActivityTime day={day} occurredAt={event.occurredAt} />
    </li>
  );
}
