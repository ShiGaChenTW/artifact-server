import type {Project, Session} from "@/api/client";
import {EmptyState, ForbiddenState} from "@/components/product";
import {ButtonLink} from "@/components/ui/button";
import {TabLink, TabLinks} from "@/components/ui/tabs";
import {settingsText} from "@/i18n/messages/settings";
import {useEffect} from "react";

import {AppTopBar, TopBarProjectSelect} from "./app-shell.tsx";
import {parseSettingsRoute, projectSettingsHref, type SettingsRoute} from "./review-routes.ts";
import {ApiKeysScreen} from "./settings-api-keys.tsx";
import {McpScreen} from "./settings-mcp.tsx";
import {MembersScreen} from "./settings-members.tsx";
import {SettingsProject, SettingsProjects} from "./settings-projects.tsx";
import {PublicLinksScreen} from "./settings-public-links.tsx";
import {WebmcpScreen} from "./settings-webmcp.tsx";

interface ReviewSettingsProps {
  readonly onProjectsChanged: () => Promise<readonly Project[]>;
  readonly onThemeChange: () => void;
  readonly projects: readonly Project[];
  readonly session: Session;
  readonly theme: "dawn" | "moon";
}

/** Render project and installation administration inside the canonical application. */
export function ReviewSettings({
  onProjectsChanged,
  onThemeChange,
  projects,
  session,
  theme,
}: ReviewSettingsProps) {
  const route = parseSettingsRoute(window.location.pathname);
  const principal = session.principal;
  const directHuman = principal.kind === "human"
    && principal.authorizedByPrincipalId === null;
  const canManageProjects = directHuman
    || principal.capabilities.includes("project:manage");
  const administrator = directHuman
    && principal.membershipRole === "administrator";
  const reviewHref = readReturnToReview();
  const projectId = route.kind === "project" ? route.projectId : reviewProjectId(reviewHref);
  // The projects list is the Projects area until its own page exists (ARTSV-18); the rest is Settings (UXR-022).
  const area = route.kind === "projects" ? "projects" : "settings";
  // The project selector shows only where a project is the subject (ARTSV-34 decision 7);
  // MCP, WebMCP, members, API keys and public links are installation-wide.
  const projectScoped = route.kind === "projects" || route.kind === "project";
  const chooseProject = (next: string | null): void => {
    if (next === null) return;
    if (route.kind === "projects") {
      window.sessionStorage.setItem("artifact-review-return-url", `/review?${new URLSearchParams({project: next})}`);
    }
    window.location.assign(projectSettingsHref(next));
  };
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".as-settings__nav");
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav === null || active === null || active === undefined) return;
    nav.scrollLeft = Math.max(0, active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.clientWidth) / 2);
  }, [route.kind]);

  return (
    <div className="as-settings">
      <div className="as-settings__topbar">
        <AppTopBar
          area={area}
          capabilities={session.capabilities}
          onThemeChange={onThemeChange}
          projectControl={projectScoped
            ? <TopBarProjectSelect allowAllProjects={false} onChange={chooseProject} projects={projects} value={projectId} />
            : undefined}
          projectId={projectId}
          reviewHref={projectId === reviewProjectId(reviewHref) ? reviewHref : `/review?${new URLSearchParams({project: projectId ?? ""})}`}
          theme={theme}
        />
      </div>
      <div className="as-settings__layout">
        {/* The same page head as Home and Files (ARTSV-31): the area title, its tabs, one rule. */}
        <div className="as-page-head as-settings__head">
          <h1>{area === "projects" ? settingsText.shell.navProjects : settingsText.shell.navHeading}</h1>
          <TabLinks className="as-settings__nav" label={settingsText.shell.navLabel}>
            {canManageProjects ? (
              <SettingsLink active={route.kind === "projects" || route.kind === "project"} href="/review/settings/projects">
                {settingsText.shell.navProjects}
              </SettingsLink>
            ) : null}
            <SettingsLink active={route.kind === "mcp"} href="/review/settings/mcp" title={settingsText.shell.navMcpHint}>
              MCP
            </SettingsLink>
            <SettingsLink active={route.kind === "webmcp"} href="/review/settings/webmcp" title={settingsText.shell.navWebmcpHint}>
              WebMCP
            </SettingsLink>
            {administrator ? (
              <>
                <SettingsLink active={route.kind === "members"} href="/review/settings/members">{settingsText.shell.navMembers}</SettingsLink>
                <SettingsLink active={route.kind === "apiKeys"} href="/review/settings/api-keys">{settingsText.shell.navApiKeys}</SettingsLink>
                <SettingsLink active={route.kind === "publicLinks"} href="/review/settings/public-links">{settingsText.shell.navPublicLinks}</SettingsLink>
              </>
            ) : null}
          </TabLinks>
        </div>
        <main className="as-settings__content" id="main-content">
          <SettingsContent
            administrator={administrator}
            canManageProjects={canManageProjects}
            onProjectsChanged={onProjectsChanged}
            projects={projects}
            route={route}
            session={session}
          />
        </main>
      </div>
    </div>
  );
}

function SettingsContent({
  administrator,
  canManageProjects,
  onProjectsChanged,
  projects,
  route,
  session,
}: {
  readonly administrator: boolean;
  readonly canManageProjects: boolean;
  readonly onProjectsChanged: () => Promise<readonly Project[]>;
  readonly projects: readonly Project[];
  readonly route: SettingsRoute;
  readonly session: Session;
}) {
  if (route.kind === "notFound") {
    return (
      <EmptyState
        action={(
          <ButtonLink href="/review/settings/projects" variant="outline">
            {settingsText.shell.notFoundAction}
          </ButtonLink>
        )}
        description={settingsText.shell.notFoundDescription}
        title={settingsText.shell.notFoundTitle}
      />
    );
  }
  if (route.kind === "projects" || route.kind === "project") {
    if (!canManageProjects) return <ProjectPermissionRequired />;
    if (route.kind === "projects") {
      return (
        <SettingsProjects
          canManage={canManageProjects}
          gitHistory={session.capabilities.gitHistory}
          onProjectsChanged={onProjectsChanged}
          projects={projects}
        />
      );
    }
    return (
      <SettingsProject
        canManage={canManageProjects}
        gitHistory={session.capabilities.gitHistory}
        onProjectsChanged={onProjectsChanged}
        projectId={route.projectId}
        projects={projects}
      />
    );
  }
  if (route.kind === "mcp") return <McpScreen administrator={administrator} />;
  if (route.kind === "webmcp") return <WebmcpScreen />;
  if (!administrator) return <AdministratorPermissionRequired />;
  switch (route.kind) {
    case "members":
      return <MembersScreen />;
    case "apiKeys":
      return <ApiKeysScreen />;
    case "publicLinks":
      return <PublicLinksScreen />;
  }
  return <AdministratorPermissionRequired />;
}

function SettingsLink({
  active,
  children,
  href,
  title,
}: {
  readonly active: boolean;
  readonly children: React.ReactNode;
  readonly href: string;
  readonly title?: string;
}) {
  return (
    <TabLink current={active} href={href} title={title}>
      {children}
    </TabLink>
  );
}

function ProjectPermissionRequired() {
  return (
    <ForbiddenState
      description={settingsText.shell.projectPermissionDescription}
      title={settingsText.shell.projectPermissionTitle}
    />
  );
}

function AdministratorPermissionRequired() {
  return (
    <ForbiddenState
      description={settingsText.shell.administratorPermissionDescription}
      title={settingsText.shell.administratorPermissionTitle}
    />
  );
}

/** The project of the Review this visit came from, so Dashboard and Files keep it. */
function reviewProjectId(reviewHref: string): string | null {
  return new URL(reviewHref, window.location.origin).searchParams.get("project");
}

function readReturnToReview(): string {
  const stored = window.sessionStorage.getItem("artifact-review-return-url");
  return stored?.startsWith("/review") && !stored.startsWith("/review/settings")
    ? stored
    : "/review";
}
