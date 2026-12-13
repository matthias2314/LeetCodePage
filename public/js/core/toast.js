/**
 * toast.js — small temporary messages in the corner ("Saved", "Error: ...").
 * The container has aria-live="polite", so screen readers announce them too.
 */
import { el, icon } from "./dom.js";

export function showToast(message, { type = "success", duration = 3200 } = {}) {
  const region = document.querySelector("[data-toast-region]");
  if (!region) return;

  const toast = el(
    "div",
    { class: `toast toast-${type}`, role: type === "error" ? "alert" : "status" },
    icon(type === "error" ? "close" : "check", "icon icon-sm"),
    message,
  );
  region.append(toast);
  setTimeout(() => toast.remove(), duration);
}
