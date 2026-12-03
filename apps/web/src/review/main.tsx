import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

import { installDraftGuard } from "@/components/comments/comment-drafts";

import { htmlLang } from "@/i18n/locale";

import {applyReviewPalette, readReviewPalette} from "./review-palette.ts";
import {readReviewTheme} from "./review-theme.ts";
import { ReviewApp } from "./review-app.tsx";
import { isProjectsPagePath } from "./review-routes.ts";
import "../index.css";
import "./review.css";

// Transient controls (focus-mode chrome, the shortcuts sheet) hide at rest
// only once script is running; without it they stay visible.
document.documentElement.classList.add("js");
// The interface language is fixed for the page; screen readers follow it.
document.documentElement.lang = htmlLang;

// Lives for the whole session, above every route: the leave prompt and the
// logout purge must not depend on which screen is mounted.
installDraftGuard();

const initialTheme = readReviewTheme();
document.documentElement.dataset["reviewTheme"] = initialTheme;
// Apply the stored palette before React renders any application area.
applyReviewPalette(readReviewPalette(), false);
document.documentElement.classList.toggle("dark", initialTheme === "moon");

const rootElement = document.querySelector("#review-root");

if (!(rootElement instanceof HTMLElement)) {
  throw new Error("Artifact Server could not find its root element.");
}

// The projects page (ARTSV-18.5) starts on its own, beside Review's areas.
const ProjectsEntry = lazy(async () => ({
  default: (await import("./projects-entry.tsx")).ProjectsEntry,
}));

createRoot(rootElement).render(
  <StrictMode>
    {isProjectsPagePath(window.location.pathname)
      ? <Suspense fallback={null}><ProjectsEntry /></Suspense>
      : <ReviewApp />}
  </StrictMode>,
);
