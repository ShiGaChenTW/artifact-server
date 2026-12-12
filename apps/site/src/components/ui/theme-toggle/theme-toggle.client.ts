/**
 * theme-toggle.client.ts — light/dark toggle. Writes pref to localStorage
 * ("ui-mode"); BaseLayout's pre-paint script owns DOM application so view
 * transitions, OS changes, and cross-tab edits stay in sync.
 */

import { mount } from "@cloudflare/nimbus-docs/client";

declare global {
  interface Window {
    __nbApplyTheme?: () => void;
  }
}

function initThemeToggle(button: HTMLElement): () => void {
  function handleClick() {
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    try {
      localStorage.setItem("ui-mode", isDark ? "light" : "dark");
    } catch {
      // Ignore storage errors (private mode / restricted contexts).
    }
    window.__nbApplyTheme?.();
  }

  // Reflect the applied theme: pressed means dark mode is on.
  function syncState() {
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    button.setAttribute("aria-pressed", String(isDark));
  }

  window.__nbApplyTheme?.();
  syncState();
  const observer = new MutationObserver(syncState);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  button.addEventListener("click", handleClick);
  return () => {
    observer.disconnect();
    button.removeEventListener("click", handleClick);
  };
}

mount("[data-nb-theme-toggle]", initThemeToggle);
