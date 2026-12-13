/**
 * problem-detail.js — shared by the three detail pages:
 *   problems-detail-description.html?id=two-sum
 *   problems-detail-solution.html?id=two-sum&lang=c
 *   problems-detail-notes.html?id=two-sum
 *
 * Which tab we're on comes from <body data-tab="...">, which problem from ?id=.
 * One script + one HTML layout serves every problem: the files on disk don't
 * multiply when you add problems, only the data does.
 *
 * The Solution tab has one extra level: a row of language tabs (C, Python…).
 * Each language is its own file: data/problems/<id>/solutions/<lang>.md
 */
import { initApp } from "../core/app.js";
import { canEdit, getProblem, updateRating, updateSection, updateSolution } from "../core/api.js";
import { $, $$, el } from "../core/dom.js";
import { formatDate } from "../core/format.js";
import { DEFAULT_LANGUAGE, LANGUAGES, languageLabel, problemLanguages } from "../core/languages.js";
import { languageChips } from "../components/problem-ui.js";
import { renderMarkdown } from "../core/markdown.js";
import { showToast } from "../core/toast.js";
import { difficultyBadge, ratingBars, ratingPicker, statusLabel, tagList } from "../components/problem-ui.js";

initApp();

const tab = document.body.dataset.tab; // "description" | "solution" | "notes"
const params = new URLSearchParams(location.search);
const id = params.get("id");

const contentBox = $("[data-content]");
const editor = $("[data-editor]");
const editButton = $("[data-edit-button]");

let problem;
let content;
let language = params.get("lang"); // Solution tab only: the language being shown

if (!id) {
  showError("No problem selected", "Open a problem from the Problems page.");
} else {
  // Keep ?id= on every tab link so switching tabs stays on this problem
  for (const link of $$("[data-tab-link]")) {
    link.href = `problems-detail-${link.dataset.tabLink}.html?id=${encodeURIComponent(id)}`;
  }
  await load();
}

async function load() {
  try {
    ({ problem, content } = await getProblem(id)); // destructuring into existing variables
  } catch (error) {
    if (error.status === 404) showError("Problem not found", `There's no problem with id “${id}”.`);
    else showError("Couldn't load this problem", error.message);
    return;
  }

  document.title = `${problem.number}. ${problem.title} · LeetCode Log`;
  renderHeader();
  renderAside();
  if (tab === "solution") {
    language = pickLanguage(language);
    renderSolution();
  } else {
    renderMarkdown(contentBox, content[tab], { emptyText: `No ${tab} written yet. Press Edit to add one.` });
  }
  initEditor();
}

function renderHeader() {
  $("[data-title]").textContent = `${problem.number}. ${problem.title}`;
  $("[data-meta]").replaceChildren(
    difficultyBadge(problem.difficulty),
    tagList(problem.tags),
  );
  $("[data-leetcode-link]").href = problem.url;
}

/**
 * Runtime / Memory of ONE language: the one open on the Solution tab,
 * otherwise the main one (C first). The daily sync stores your best
 * numbers per language in problem.stats; older problems have one
 * problem.runtime / problem.memory, shown when there are no stats.
 */
function renderMetrics() {
  const lang = tab === "solution" ? language : pickLanguage(language);
  const stats = problem.stats?.[lang];
  const beats = (value) => (value != null ? `Beats ${value}%` : null);

  // <dl> = description list: pairs of <dt> (term) and <dd> (value)
  const metric = (label, value, note) =>
    el("div", { class: "metric" },
      el("dt", {}, label),
      el("dd", {}, value || "—", note ? el("span", { class: "metric-note" }, note) : null),
    );

  const box = $("[data-metrics]");
  if (stats) {
    box.replaceChildren(
      metric(`Best runtime · ${languageLabel(lang)}`, stats.runtime, beats(stats.runtimeBeats)),
      metric(`Best memory · ${languageLabel(lang)}`, stats.memory, beats(stats.memoryBeats)),
    );
  } else {
    box.replaceChildren(
      metric("Runtime", problem.runtime, beats(problem.beats)),
      metric("Memory", problem.memory),
    );
  }
}

/** Your rating: clickable bars when you can edit, plain bars for visitors. */
function ratingRow() {
  const text = (rating) => (rating ? `${rating}/5` : "Not rated");
  if (!canEdit()) {
    return el("span", { class: "detail-rating" }, ratingBars(problem.myRating), text(problem.myRating));
  }
  const label = el("span", {}, text(problem.myRating));
  const picker = ratingPicker(problem.myRating, async (rating) => {
    try {
      await updateRating(problem.id, rating);
      problem.myRating = rating;
      label.textContent = text(rating);
      showToast(rating ? `Rated ${rating}/5` : "Rating cleared");
    } catch (error) {
      showToast(error.message, { type: "error" });
      throw error; // the picker puts the old value back
    }
  });
  return el("span", { class: "detail-rating" }, picker, label);
}

function renderAside() {
  renderMetrics();

  const written = Object.keys(content.solutions ?? {});
  const detail = (label, value) => el("div", { class: "detail-row" }, el("dt", {}, label), el("dd", {}, value));
  $("[data-details]").replaceChildren(
    detail("Status", statusLabel(problem.status)),
    detail("Date", formatDate(problem.solvedAt)),
    detail("Languages", languageChips(problem, written)),
    detail("My rating", ratingRow()),
  );

  const asideSolution = document.querySelector("[data-aside-solution]");
  if (asideSolution) renderMarkdown(asideSolution, content.solution, { emptyText: "No solution yet." });
}

// ---------------------------------------------------------------------------
// Solution tab: language tabs
// ---------------------------------------------------------------------------

/** Which language to open: the one in the URL, else C, else one with code, else one you solved. */
function pickLanguage(wanted) {
  const written = Object.keys(content.solutions);
  const solved = problemLanguages(problem, written);
  if (wanted && (wanted in LANGUAGES || solved.includes(wanted))) return wanted;
  if (solved.includes(DEFAULT_LANGUAGE)) return DEFAULT_LANGUAGE;
  return written[0] ?? solved[0] ?? DEFAULT_LANGUAGE;
}

function renderSolution() {
  renderLanguageBar();
  renderMetrics();
  const solvedHere = (problem.solvedLanguages ?? []).includes(language);
  renderMarkdown(contentBox, content.solutions[language], {
    emptyText: solvedHere
      ? `Solved in ${languageLabel(language)} on LeetCode, but no code is saved here yet.`
      : `No ${languageLabel(language)} solution yet.`,
  });

  // Keep ?lang= in the URL so a reload (or a bookmark) opens the same language
  const url = new URL(location.href);
  url.searchParams.set("lang", language);
  history.replaceState(null, "", url);
}

function renderLanguageBar() {
  const written = Object.keys(content.solutions);
  // One tab per language you solved in (on LeetCode or with code here).
  // A language you just picked from "+ Add" also gets a tab before it's saved.
  const tabs = problemLanguages(problem, [...written, language]);

  $("[data-lang-tabs]").replaceChildren(
    ...tabs.map((key) =>
      el(
        "button",
        {
          class: "lang-tab",
          type: "button",
          role: "tab",
          "aria-selected": String(key === language),
          "data-draft": !written.includes(key), // dashed = no code saved yet
          title: written.includes(key) ? null : "No code saved yet",
          onclick: () => {
            if (key === language || !editor.hidden) return;
            language = key;
            renderSolution();
          },
        },
        languageLabel(key),
      ),
    ),
  );

  const addSelect = $("[data-lang-add]");
  addSelect.replaceChildren(
    el("option", { value: "" }, "+ Add language"),
    ...Object.entries(LANGUAGES)
      .filter(([key]) => !tabs.includes(key))
      .map(([key, label]) => el("option", { value: key }, label)),
  );
  addSelect.value = "";
}

// ---------------------------------------------------------------------------
// Editor (all tabs)
// ---------------------------------------------------------------------------
function initEditor() {
  const textarea = editor.elements.markdown;
  const label = $("[data-editor-file]");

  // What the editor reads and writes depends on the tab
  const current = () =>
    tab === "solution"
      ? content.solutions[language] ?? `\`\`\`${language}\n\n\`\`\`\n`
      : content[tab];

  const save = async (markdown) => {
    if (tab !== "solution") {
      await updateSection(problem.id, tab, markdown);
      content[tab] = markdown;
      renderMarkdown(contentBox, markdown);
      return;
    }
    await updateSolution(problem.id, language, markdown);
    if (markdown.trim()) {
      content.solutions[language] = markdown;
      problem.solvedLanguages ??= [];
      if (!problem.solvedLanguages.includes(language)) problem.solvedLanguages.push(language);
    }
    else delete content.solutions[language]; // saved empty = language removed
    renderAside();
    renderSolution();
  };

  const setEditing = (editing) => {
    editor.hidden = !editing;
    contentBox.hidden = editing;
    editButton.disabled = editing;
    document.body.classList.toggle("is-editing", editing);
    if (editing) {
      label.textContent = tab === "solution" ? `solutions/${language}.md` : `${tab}.md`;
      textarea.value = current();
      textarea.focus();
    }
  };

  editButton.addEventListener("click", () => setEditing(true));
  $("[data-cancel-edit]").addEventListener("click", () => {
    setEditing(false);
    if (tab === "solution") renderSolution(); // drops an unsaved "draft" tab
  });

  // "+ Add language": switch to it and open the editor straight away
  document.querySelector("[data-lang-add]")?.addEventListener("change", (event) => {
    if (!event.target.value) return;
    language = event.target.value;
    renderSolution();
    setEditing(true);
  });

  // Cmd/Ctrl + S saves while editing
  textarea.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "s") {
      event.preventDefault();
      editor.requestSubmit();
    }
  });

  editor.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await save(textarea.value);
      setEditing(false);
      showToast("Saved");
    } catch (error) {
      showToast(error.message, { type: "error" });
    }
  });
}

function showError(title, message) {
  $("[data-title]").textContent = title;
  editButton.hidden = true;
  $("[data-leetcode-link]").hidden = true;
  contentBox.replaceChildren(
    el("p", {}, message),
    el("p", {}, el("a", { class: "btn btn-secondary", href: "problems.html" }, "Back to problems")),
  );
}
