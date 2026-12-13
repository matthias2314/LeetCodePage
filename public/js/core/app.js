/**
 * app.js — behaviour shared by EVERY page: theme toggle and mobile menu.
 * Each page script starts with:  import { initApp } from "../core/app.js"; initApp();
 */
import { initTheme } from "./theme.js";
import { canEdit } from "./api.js";
import { initSignIn } from "../components/signin.js";

export function initApp() {
  // .can-edit on <html> shows the edit buttons (CSS hides [data-owner-only] otherwise)
  document.documentElement.classList.toggle("can-edit", canEdit());
  initTheme();
  initSignIn();
  initMobileNav();
}

function initMobileNav() {
  const toggle = document.querySelector("[data-nav-toggle]");
  if (!toggle) return;

  const setOpen = (open) => {
    document.body.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };

  toggle.addEventListener("click", () => setOpen(!document.body.classList.contains("nav-open")));
  document.querySelector("[data-nav-close]")?.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
}
