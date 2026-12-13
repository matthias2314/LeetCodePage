/**
 * theme.js — Day / Dusk / Night.
 *
 * The real work is done by CSS: tokens.css redefines every colour under
 * :root[data-theme="dusk"] and :root[data-theme="night"]. JS only changes that
 * ONE attribute and remembers the choice in localStorage (a small key/value
 * store that survives reloads).
 *
 * The first theme is applied by the tiny inline <script> in each page's <head>,
 * before anything is drawn, so there's no flash of the wrong colours.
 *
 * To remove a theme later: take it out of THEMES here and delete its block in tokens.css.
 */

const STORAGE_KEY = "theme";
const root = document.documentElement; // the <html> element

/** Order the theme button cycles through, and the label shown for each. */
export const THEMES = [
  { name: "light", label: "Day", icon: "sun" },
  { name: "dusk", label: "Dusk", icon: "sunset" },
  { name: "night", label: "Night", icon: "moon" },
];

export function getTheme() {
  return THEMES.some((t) => t.name === root.dataset.theme) ? root.dataset.theme : "light";
}

export function setTheme(theme) {
  root.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* storage can be disabled (private mode); the theme still works for this page */
  }
  syncToggles();
  // Let other code react (e.g. charts that need to redraw with new colours)
  window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
}

/** Next theme in the cycle: Day → Dusk → Night → Day */
export function cycleTheme() {
  const index = THEMES.findIndex((t) => t.name === getTheme());
  setTheme(THEMES[(index + 1) % THEMES.length].name);
}

function syncToggles() {
  const current = THEMES.find((t) => t.name === getTheme());
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  for (const button of document.querySelectorAll("[data-theme-toggle]")) {
    button.dataset.label = `${current.label} theme`;
    button.setAttribute("aria-label", `Theme: ${current.label}. Switch to ${next.label}`);
    button.querySelector("use")?.setAttribute("href", `assets/icons/sprite.svg#${current.icon}`);
  }
}

export function initTheme() {
  syncToggles();
  for (const button of document.querySelectorAll("[data-theme-toggle]")) {
    button.addEventListener("click", cycleTheme);
  }
}
