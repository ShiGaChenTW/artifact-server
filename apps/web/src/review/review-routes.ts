/** One canonical settings destination inside the Artifact Server application. */
export type SettingsRoute =
  | {readonly kind: "projects"}
  | {readonly kind: "project"; readonly projectId: string}
  | {readonly kind: "mcp"}
  | {readonly kind: "webmcp"}
  | {readonly kind: "members"}
  | {readonly kind: "apiKeys"}
  | {readonly kind: "publicLinks"}
  | {readonly kind: "notFound"};

/** The dashboard's one canonical path inside the application. */
export const dashboardPath = "/review/dashboard";

/** The linked-folders page's one canonical path inside the application. */
export const linkedFoldersPath = "/review/linked-folders";

/** Return whether the current document path is the linked-folders page. */
export function isLinkedFoldersPath(pathname: string): boolean {
  return pathname === linkedFoldersPath || pathname === `${linkedFoldersPath}/`;
}

/** The Home tabs that the dashboard data fills, each at its own refresh-safe path. */
export const dashboardOverviewPath = "/review/dashboard/overview";
export const dashboardStoragePath = "/review/dashboard/storage";

/** The dashboard tab a path names, or null when the path is not a dashboard tab. */
export function dashboardTabFor(pathname: string): "activity" | "overview" | "storage" | null {
  const path = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === dashboardPath) return "activity";
  if (path === dashboardOverviewPath) return "overview";
  if (path === dashboardStoragePath) return "storage";
  return null;
}

/** Return whether the current document path is one of the dashboard tabs. */
export function isDashboardPath(pathname: string): boolean {
  return dashboardTabFor(pathname) !== null;
}

/** The Files page: the cross-project overview beside Dashboard and Settings. */
export const filesPath = "/review/files";

/** Return whether the current document path is the Files page. */
export function isFilesPath(pathname: string): boolean {
  return pathname === filesPath || pathname === `${filesPath}/`;
}

/** The Trash view's canonical path, beside the Files page. */
export const trashPath = "/review/files/trash";

/** Return whether the current document path is the Trash view. */
export function isTrashPath(pathname: string): boolean {
  return pathname === trashPath || pathname === `${trashPath}/`;
}

/** The projects page (ARTSV-18, prototype screen 13): every project's status and one project's files. */
export const projectsPagePath = "/review/projects";

/** Return whether the current document path is the projects page. */
export function isProjectsPagePath(pathname: string): boolean {
  return pathname === projectsPagePath || pathname === `${projectsPagePath}/`;
}

/**
 * Return whether a path is one this application answers: Review itself, the
 * Home tabs, Files, Trash, linked folders, the projects page or Settings.
 * Anything else renders the not-found screen.
 */
export function isKnownApplicationPath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return path === "/review"
    || isDashboardPath(path)
    || isFilesPath(path)
    || isTrashPath(path)
    || isLinkedFoldersPath(path)
    || isProjectsPagePath(path)
    || isSettingsPath(path);
}

/** Return whether the current document path belongs to the settings mode. */
export function isSettingsPath(pathname: string): boolean {
  return pathname === "/review/settings"
    || pathname.startsWith("/review/settings/");
}

/** Parse one refresh-safe settings URL without guessing a missing identity. */
export function parseSettingsRoute(pathname: string): SettingsRoute {
  if (pathname === "/review/settings" || pathname === "/review/settings/") {
    return {kind: "projects"};
  }
  const segments = pathname.split("/").filter((segment) => segment !== "");
  if (segments[0] !== "review" || segments[1] !== "settings") {
    return {kind: "notFound"};
  }
  if (segments.length === 3) {
    switch (segments[2]) {
      case "projects":
        return {kind: "projects"};
      case "mcp":
        return {kind: "mcp"};
      case "webmcp":
        return {kind: "webmcp"};
      case "members":
        return {kind: "members"};
      case "api-keys":
        return {kind: "apiKeys"};
      case "public-links":
        return {kind: "publicLinks"};
      default:
        return {kind: "notFound"};
    }
  }
  if (segments.length === 4 && segments[2] === "projects") {
    const projectId = parsePathSegment(segments[3]);
    return projectId === null
      ? {kind: "notFound"}
      : {kind: "project", projectId};
  }
  return {kind: "notFound"};
}

/** Build the canonical settings URL for one project. */
export function projectSettingsHref(projectId: string): string {
  return `/review/settings/projects/${encodeURIComponent(projectId)}`;
}

function parsePathSegment(segment: string | undefined): string | null {
  if (segment === undefined || segment === "") return null;
  try {
    const decoded = decodeURIComponent(segment);
    return decoded === "" || decoded.includes("/") ? null : decoded;
  } catch {
    return null;
  }
}
