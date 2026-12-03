import {useCallback, useEffect, useRef, useState} from "react";
import type {ReactNode} from "react";

import {api, ApiError, type AccessContext, type Project, type Session} from "@/api/client";
import {reviewAppText} from "@/i18n/messages/review-app";
import {displayError} from "@/lib/presentation";
import {ProjectsPage} from "./projects-page.tsx";
import {readReviewTheme, type ReviewTheme} from "./review-theme.ts";

type Boot =
  | {readonly status: "loading"}
  | {readonly status: "unauthenticated"}
  | {readonly status: "failed"; readonly error: Error}
  | {readonly status: "ready"; readonly session: Session; readonly projects: readonly Project[]};

function Gate({action, description, title}: {readonly action?: ReactNode; readonly description: string; readonly title: string}) {
  return (
    <main className="as-gate">
      <section>
        <span aria-hidden="true" className="as-gate__mark">A</span>
        <h1>{title}</h1>
        <p>Artifact Server</p>
        <small>{description}</small>
        {action}
      </section>
    </main>
  );
}

/**
 * The projects page's own start: the same session, local-owner sign-in and
 * theme as Review, so `/review/projects` opens directly and survives a reload.
 */
export function ProjectsEntry() {
  const [boot, setBoot] = useState<Boot>({status: "loading"});
  const [theme, setTheme] = useState<ReviewTheme>(readReviewTheme);
  const accessRef = useRef<AccessContext | null>(null);

  const start = useCallback(async (): Promise<void> => {
    setBoot({status: "loading"});
    try {
      const [access, first] = await Promise.all([
        api.accessContext(),
        api.session().then(
          (value) => ({kind: "authenticated" as const, value}),
          (cause: unknown) => ({cause, kind: "failed" as const}),
        ),
      ]);
      accessRef.current = access;
      let session: Session;
      if (first.kind === "authenticated") {
        session = first.value;
      } else if (access.accessMode === "local_owner" && first.cause instanceof ApiError && first.cause.status === 401) {
        await api.localOwnerSession();
        session = await api.session();
      } else {
        throw first.cause;
      }
      setBoot({status: "ready", session, projects: await api.projects()});
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) setBoot({status: "unauthenticated"});
      else setBoot({status: "failed", error: caught instanceof Error ? caught : new Error(reviewAppText.gate.startFailed)});
    }
  }, []);

  useEffect(() => {
    void start();
    const expire = () => {
      if (accessRef.current?.accessMode === "local_owner") void start();
      else setBoot({status: "unauthenticated"});
    };
    window.addEventListener("artifact-session-expired", expire);
    return () => window.removeEventListener("artifact-session-expired", expire);
  }, [start]);

  useEffect(() => {
    document.documentElement.dataset["reviewTheme"] = theme;
    document.documentElement.classList.toggle("dark", theme === "moon");
    try {
      window.localStorage.setItem("artifact-review-theme", theme);
    } catch {
      // The active theme still applies when storage is blocked.
    }
  }, [theme]);

  if (boot.status === "loading") {
    return <Gate description={reviewAppText.gate.loadingDescription} title={reviewAppText.gate.loadingTitle} />;
  }
  if (boot.status === "unauthenticated") {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    return (
      <Gate
        action={<a className="as-button as-button--primary" href={`/auth/login?returnTo=${encodeURIComponent(returnTo)}`}>{reviewAppText.gate.signIn}</a>}
        description={reviewAppText.gate.signInDescription}
        title={reviewAppText.gate.signInTitle}
      />
    );
  }
  if (boot.status === "failed") {
    return (
      <Gate
        action={<button className="as-button" onClick={() => void start()} type="button">{reviewAppText.gate.tryAgain}</button>}
        description={displayError(boot.error)}
        title={reviewAppText.gate.unavailableTitle}
      />
    );
  }
  return (
    <ProjectsPage
      onThemeChange={() => setTheme((current) => current === "moon" ? "dawn" : "moon")}
      projects={boot.projects}
      session={boot.session}
      theme={theme}
    />
  );
}
