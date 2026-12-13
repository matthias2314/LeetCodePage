/**
 * problem-ui.js — small pieces of UI that show a problem's attributes.
 * Used by the Problems table, the detail pages, the notes list and Home.
 * Each function returns a DOM element; the caller decides where to put it.
 */
import { languageLabel, problemLanguages } from "../core/languages.js";
import { el, icon } from "../core/dom.js";
import { levelClass } from "../core/format.js";

/** <span class="badge level-easy">Easy</span> */
export function difficultyBadge(difficulty) {
  return el("span", { class: `badge ${levelClass(difficulty)}` }, difficulty);
}

/** Quieter version for lists: coloured dot + text, no pill background. */
export function difficultyLabel(difficulty) {
  return el(
    "span",
    { class: `level-text ${levelClass(difficulty)}` },
    el("span", { class: "dot" }),
    difficulty,
  );
}

/** Five little bars, the first `rating` filled. */
export function ratingBars(rating, max = 5) {
  // Problems added by the LeetCode sync have no rating yet (null)
  const label = rating ? `My rating: ${rating} of ${max}` : "Not rated yet";
  const bars = Array.from({ length: max }, (_, i) =>
    el("span", { class: `rating-bar${i < (rating ?? 0) ? " is-filled" : ""}` }),
  );
  return el("span", { class: "rating", role: "img", "aria-label": label, title: rating ? `${rating}/${max}` : label }, bars);
}

/** Solved ✓ / Attempted ◔ */
export function statusLabel(status) {
  const solved = status === "solved";
  return el(
    "span",
    { class: `status status-${status}` },
    icon(solved ? "check-circle" : "half-circle", "icon icon-sm"),
    solved ? "Solved" : "Attempted",
  );
}

/** Icon only (for tables): ✓ solved, ◔ attempted. The word is kept for screen readers. */
export function statusIcon(status) {
  const solved = status === "solved";
  return el(
    "span",
    { class: `status status-${status}`, title: solved ? "Solved" : "Attempted" },
    icon(solved ? "check-circle" : "half-circle", "icon icon-sm"),
    el("span", { class: "visually-hidden" }, solved ? "Solved" : "Attempted"),
  );
}

export function tagList(tags) {
  return el("div", { class: "tag-list" }, tags.map((tag) => el("span", { class: "tag" }, tag)));
}

/** URL of a detail page: detailUrl("two-sum", "notes") -> "problems-detail-notes.html?id=two-sum" */
export function detailUrl(id, tab = "description") {
  return `problems-detail-${tab}.html?id=${encodeURIComponent(id)}`;
}

/**
 * One small label per language a problem was solved in.
 * Solid = code saved here. Dashed = solved on LeetCode, no code saved yet.
 */
export function languageChips(problem, written = problem.languages ?? []) {
  const languages = problemLanguages(problem, written);
  if (!languages.length) return el("span", { class: "muted" }, "—");
  return el(
    "span",
    { class: "lang-chips" },
    languages.map((lang) => {
      const hasCode = written.includes(lang);
      return el(
        "span",
        {
          class: `lang-chip${hasCode ? "" : " is-missing"}`,
          title: hasCode ? `${languageLabel(lang)}: code saved` : `${languageLabel(lang)}: solved, no code saved yet`,
        },
        languageLabel(lang),
      );
    }),
  );
}
