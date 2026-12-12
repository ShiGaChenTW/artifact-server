// Before every module that builds a zod schema: the CSP forbids the eval zod would probe for.
import "@/lib/zod-jitless";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {CSPProvider} from "@base-ui/react/csp-provider";

import { installDraftGuard } from "@/components/comments/comment-drafts";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";

import { htmlLang } from "@/i18n/locale";

import {applyReviewPalette, readReviewPalette} from "./review-palette.ts";
import {readReviewTheme} from "./review-theme.ts";
import { ReviewApp } from "./review-app.tsx";
import "../index.css";
// Shared shell first, then each page's styles, then the component standard,
// which applies to every page and palette (ARTSV-40, audit UI-44 and UI-45).
import "./styles/shell.css";
import "./styles/review-page.css";
import "./styles/files.css";
import "./styles/home.css";
import "./styles/projects.css";
import "./styles/settings.css";
import "./styles/component-standard.css";
import "./styles/quiet-review.css";
// Page-level corrections load last, so they win on equal weight.
import "../themes/review-pages.css";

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

createRoot(rootElement).render(
  <StrictMode>
    {/* The page's CSP allows no inline style element, so Base UI's popups
        (selects, menus) skip the one they would inject; their scrollbar rule
        lives in component-standard.css. */}
    <CSPProvider disableStyleElements>
      <TooltipProvider>
        <ToastProvider>
          <ReviewApp />
        </ToastProvider>
      </TooltipProvider>
    </CSPProvider>
  </StrictMode>,
);
