import {useEffect, useState} from "react";

import {api, type FileItem, type Project} from "@/api/client";
import {EmptyState, ErrorState, LoadingState} from "@/components/product";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {dashboardText} from "@/i18n/messages/dashboard";
import {filesText} from "@/i18n/messages/files";
import {folderText} from "@/i18n/messages/folders";
import {intlLocale} from "@/i18n/locale";
import {formatBytes, formatTimestamp} from "@/lib/presentation";
import {homeTabHref, type HomeScope} from "../home/home-head.tsx";
import {FileDescriptionLine} from "../review/file-description.tsx";
import {visibleArtifactName} from "../review/review-folders.tsx";
import {filesPath} from "../review/review-routes.ts";
import {artifactReviewHref} from "./dashboard-format.ts";
import {SectionCard} from "./dashboard-sections.tsx";

const text = dashboardText.projectFiles;

/**
 * The complete moment behind a table time, for its hover title. Tables show
 * the same absolute time Files shows; relative times stay in the activity
 * summary (ARTSV-34 decision 3).
 */
function formatFullTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(intlLocale, {dateStyle: "full", timeStyle: "long"}).format(date);
}

/** How many of the latest files the Overview tab lists (ARTSV-17). */
export const overviewFileCount = 5;

type Loaded =
  | {readonly status: "loading"}
  | {readonly error: Error; readonly status: "failed"}
  | {readonly items: readonly FileItem[]; readonly status: "ready"; readonly total: number};

/**
 * The top-bar project's most recently updated live files at the foot of the
 * Overview tab, with a link to all of them on Files (UXR-024). With All
 * projects chosen it lists the latest files across every project and names
 * each file's project. It reads the same file list and facet count the Files
 * page reads, so the figures agree with that page.
 */
export function ProjectFilesSection({
  projects, scope,
}: {
  readonly projects: readonly Project[];
  readonly scope: HomeScope;
}) {
  const [loaded, setLoaded] = useState<Loaded>({status: "loading"});
  const [attempt, setAttempt] = useState(0);
  const {projectId} = scope;

  useEffect(() => {
    let current = true;
    setLoaded({status: "loading"});
    const query = new URLSearchParams({direction: "desc", sort: "updated"});
    if (projectId !== null) query.set("projectId", projectId);
    void (async () => {
      try {
        const [page, facets] = await Promise.all([
          api.files(new URLSearchParams([...query, ["limit", String(overviewFileCount)]])),
          api.fileFacets(query),
        ]);
        if (current) setLoaded({items: page.items.slice(0, overviewFileCount), status: "ready", total: facets.total});
      } catch (caught) {
        if (current) setLoaded({error: caught instanceof Error ? caught : new Error(text.loading), status: "failed"});
      }
    })();
    return () => {
      current = false;
    };
  }, [attempt, projectId]);

  const allProjects = projectId === null;
  const projectName = (id: string, fallback: string) => projects.find((project) => project.id === id)?.name ?? fallback;
  const title = allProjects ? text.allProjectsTitle : text.title(projectName(projectId, projectId));

  return (
    <SectionCard description={text.description} id="dashboard-project-files-title" title={title}>
      {loaded.status === "loading" ? <LoadingState description={text.loading} /> : null}
      {loaded.status === "failed" ? <ErrorState error={loaded.error} onRetry={() => setAttempt((value) => value + 1)} /> : null}
      {loaded.status === "ready" && loaded.items.length === 0
        ? <EmptyState description={allProjects ? text.emptyAll : text.empty} title={text.emptyTitle} />
        : null}
      {loaded.status === "ready" && loaded.items.length > 0 ? (
        <>
          <Table className="as-page-table as-files-table as-project-files">
            <caption className="as-visually-hidden">{text.caption}</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{filesText.columns.name}</TableHead>
                {allProjects ? <TableHead className="as-files-col-project" scope="col">{text.project}</TableHead> : null}
                <TableHead scope="col">{text.version}</TableHead>
                <TableHead className="as-files-col-optional" scope="col">{filesText.columns.kind}</TableHead>
                <TableHead className="as-files-col-optional" scope="col">{filesText.columns.tags}</TableHead>
                <TableHead className="as-files-col-optional text-right" scope="col">{filesText.columns.comments}</TableHead>
                <TableHead className="as-files-col-optional text-right" scope="col">{filesText.columns.size}</TableHead>
                <TableHead className="text-right" scope="col">{filesText.columns.updated}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loaded.items.map((item) => (
                <TableRow data-artifact-id={item.id} key={item.id}>
                  <TableCell className="as-files-name">
                    <a href={artifactReviewHref(item.projectId, item.id)} title={filesText.openInReview}>
                      {visibleArtifactName(item.name)}
                    </a>
                    <FileDescriptionLine description={item.description} />
                  </TableCell>
                  {allProjects ? <TableCell className="as-files-col-project">{projectName(item.projectId, item.projectName)}</TableCell> : null}
                  <TableCell><span className="as-files-version">v{item.currentVersionNumber}</span></TableCell>
                  <TableCell className="as-files-col-optional">{folderText.kinds[item.fileKind]}</TableCell>
                  <TableCell className="as-files-col-optional max-w-[12rem] truncate">
                    {item.tags.map((tag) => <span className="as-files-tag" key={tag}>{tag}</span>)}
                  </TableCell>
                  <TableCell className="as-files-col-optional as-files-num">{item.commentCount}</TableCell>
                  <TableCell className="as-files-col-optional as-files-num">{formatBytes(item.size)}</TableCell>
                  {/* On a phone the project column steps aside as on Files and the time may wrap. */}
                  <TableCell className="as-files-num max-[760px]:whitespace-normal!">
                    <time dateTime={item.updatedAt} title={formatFullTimestamp(item.updatedAt)}>
                      {formatTimestamp(item.updatedAt)}
                    </time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <a className="as-dashboard-link as-project-files__all" href={homeTabHref(filesPath, scope)}>
            {text.viewAll(loaded.total)}
          </a>
        </>
      ) : null}
    </SectionCard>
  );
}
