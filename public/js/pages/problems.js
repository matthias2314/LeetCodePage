/**
 * problems.js — the Problems table: filter, search, sort, paginate, add.
 *
 * The pattern used here (worth learning, it's how most UI code is organised):
 *
 *   state  ──render()──▶  DOM
 *     ▲                    │
 *     └──── events ◀───────┘
 *
 * 1. All the page's data lives in ONE object: `state`.
 * 2. Event handlers only CHANGE state, then call render().
 * 3. render() rebuilds the visible part of the page from state.
 * The DOM is never the source of truth, so it can't get out of sync.
 */
import { initApp } from "../core/app.js";
import { createProblem, getProblems } from "../core/api.js";
import { $, $$, debounce, el, icon } from "../core/dom.js";
import { DIFFICULTIES, countBy, formatDate } from "../core/format.js";
import { showToast } from "../core/toast.js";
import { detailUrl, difficultyLabel, ratingBars, statusIcon } from "../components/problem-ui.js";
import { languageLabel } from "../core/languages.js";

initApp();

const PAGE_SIZE = 10;

const state = {
  problems: [],
  difficulty: "all",
  search: "",
  tag: "",
  status: "",
  sortKey: "number",
  sortDir: "asc",
  page: 1,
};

// Cache the elements we touch often
const rows = $("[data-rows]");
const rowTemplate = $("#problem-row-template");
const searchInput = $("[data-search]");
const tagSelect = $("[data-tag-filter]");
const statusSelect = $("[data-status-filter]");
const pagination = $("[data-pagination]");
const emptyState = $("[data-empty]");

readStateFromUrl();
bindEvents();
initAddDialog();
await load();

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------
async function load() {
  try {
    const data = await getProblems();
    state.problems = data.problems;
    fillTagOptions();
    render();
  } catch (error) {
    $("[data-summary]").textContent = "Couldn't load problems.";
    showToast(error.message, { type: "error", duration: 8000 });
  }
}

/** Apply filters + search + sort. Returns a NEW array; state.problems is untouched. */
function visibleProblems() {
  const query = state.search.trim().toLowerCase();
  const difficultyOrder = { Easy: 0, Medium: 1, Hard: 2 };

  const filtered = state.problems.filter(
    (p) =>
      (state.difficulty === "all" || p.difficulty === state.difficulty) &&
      (!state.tag || p.tags.includes(state.tag)) &&
      (!state.status || p.status === state.status) &&
      (!query || p.title.toLowerCase().includes(query) || String(p.number).startsWith(query)),
  );

  const direction = state.sortDir === "asc" ? 1 : -1;
  return filtered.toSorted((a, b) => {
    let x = a[state.sortKey];
    let y = b[state.sortKey];
    if (state.sortKey === "difficulty") [x, y] = [difficultyOrder[x], difficultyOrder[y]];
    if (typeof x === "string") return x.localeCompare(y) * direction;
    return (x - y) * direction;
  });
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function render() {
  const list = visibleProblems();
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(state.page, pageCount);
  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = list.slice(start, start + PAGE_SIZE);

  rows.replaceChildren(...pageItems.map(renderRow));
  emptyState.hidden = list.length > 0;

  renderCounts();
  renderSortHeaders();
  renderPagination(list.length, pageCount, start, pageItems.length);
  writeStateToUrl();

  const solved = state.problems.filter((p) => p.status === "solved").length;
  $("[data-summary]").textContent =
    `${state.problems.length} logged · ${solved} solved · showing ${list.length}`;
}

/** Clone the <template> and fill it in. */
function renderRow(problem) {
  const row = rowTemplate.content.firstElementChild.cloneNode(true);
  const field = (name) => row.querySelector(`[data-field="${name}"]`);

  field("status").append(statusIcon(problem.status));
  field("number").textContent = problem.number;

  const link = field("title");
  link.href = detailUrl(problem.id);
  link.textContent = problem.title;

  field("tags").textContent = problem.tags.slice(0, 3).join(" · ");
  field("difficulty").replaceWith(difficultyLabel(problem.difficulty));
  field("rating").replaceWith(ratingBars(problem.myRating));
  field("languages").replaceChildren(
    ...(problem.languages ?? []).map((lang) => el("span", { class: "lang-chip" }, languageLabel(lang))),
  );
  field("date").textContent = formatDate(problem.solvedAt);

  if (problem.hasNotes) {
    const notesLink = el(
      "a",
      { class: "notes-link", href: detailUrl(problem.id, "notes"), title: "Open notes" },
      icon("file"),
      el("span", { class: "visually-hidden" }, `Notes for ${problem.title}`),
    );
    field("notes").append(notesLink);
  }
  return row;
}

function renderCounts() {
  const counts = countBy(state.problems, (p) => p.difficulty);
  $('[data-count="all"]').textContent = state.problems.length;
  for (const level of DIFFICULTIES) {
    $(`[data-count="${level}"]`).textContent = counts[level] ?? 0;
  }
  for (const pill of $$("[data-difficulty]")) {
    pill.setAttribute("aria-pressed", String(pill.dataset.difficulty === state.difficulty));
  }
  searchInput.value = state.search;
  tagSelect.value = state.tag;
  statusSelect.value = state.status;
}

function renderSortHeaders() {
  for (const th of $$("th[data-sort-key]")) {
    if (th.dataset.sortKey === state.sortKey) {
      th.setAttribute("aria-sort", state.sortDir === "asc" ? "ascending" : "descending");
    } else {
      th.removeAttribute("aria-sort");
    }
  }
}

function renderPagination(total, pageCount, start, shown) {
  pagination.hidden = total === 0;
  if (total === 0) return;

  const pageButton = (label, page, { disabled = false, current = false, ariaLabel } = {}) =>
    el(
      "button",
      {
        class: "page-button",
        type: "button",
        disabled,
        "aria-current": current ? "page" : false,
        "aria-label": ariaLabel ?? `Page ${page}`,
        onclick: () => {
          state.page = page;
          render();
          rows.closest("section").scrollIntoView({ behavior: "smooth", block: "start" });
        },
      },
      label,
    );

  const numbers = Array.from({ length: pageCount }, (_, i) =>
    pageButton(String(i + 1), i + 1, { current: i + 1 === state.page }),
  );

  pagination.replaceChildren(
    el("span", {}, `${start + 1}–${start + shown} of ${total}`),
    el(
      "div",
      { class: "pagination-pages" },
      pageButton(icon("chevron-left", "icon icon-sm"), state.page - 1, {
        disabled: state.page === 1,
        ariaLabel: "Previous page",
      }),
      numbers,
      pageButton(icon("chevron-right", "icon icon-sm"), state.page + 1, {
        disabled: state.page === pageCount,
        ariaLabel: "Next page",
      }),
    ),
  );
}

function fillTagOptions() {
  const tags = [...new Set(state.problems.flatMap((p) => p.tags))].sort();
  tagSelect.replaceChildren(
    el("option", { value: "" }, "All tags"),
    ...tags.map((t) => el("option", { value: t }, t)),
  );
  $("[data-tag-suggestions]").replaceChildren(...tags.map((t) => el("option", { value: t })));
}

// ---------------------------------------------------------------------------
// Events: change state, then render
// ---------------------------------------------------------------------------
function bindEvents() {
  // Event delegation: ONE listener on the group instead of one per pill
  $("[data-difficulty-pills]").addEventListener("click", (event) => {
    const pill = event.target.closest("[data-difficulty]");
    if (!pill) return;
    state.difficulty = pill.dataset.difficulty;
    state.page = 1;
    render();
  });

  searchInput.addEventListener(
    "input",
    debounce(() => {
      state.search = searchInput.value;
      state.page = 1;
      render();
    }, 150),
  );

  tagSelect.addEventListener("change", () => {
    state.tag = tagSelect.value;
    state.page = 1;
    render();
  });

  statusSelect.addEventListener("change", () => {
    state.status = statusSelect.value;
    state.page = 1;
    render();
  });

  for (const th of $$("th[data-sort-key]")) {
    th.querySelector("button").addEventListener("click", () => {
      const key = th.dataset.sortKey;
      state.sortDir = state.sortKey === key && state.sortDir === "asc" ? "desc" : "asc";
      state.sortKey = key;
      render();
    });
  }

  // Click anywhere on a row = open that problem. One listener on <tbody>.
  // Real links inside the row (title, notes icon) keep working on their own,
  // and so do Cmd/Ctrl-click (new tab) and selecting text.
  rows.addEventListener("click", (event) => {
    if (event.target.closest("a, button")) return;
    if (getSelection().toString()) return;
    const link = event.target.closest(".problem-row")?.querySelector(".row-link");
    if (!link) return;
    if (event.metaKey || event.ctrlKey) window.open(link.href, "_blank");
    else location.href = link.href;
  });

  // Browser back/forward restores the filters from the URL
  window.addEventListener("popstate", () => {
    readStateFromUrl();
    render();
  });
}

// ---------------------------------------------------------------------------
// URL <-> state: filters survive reloads and can be bookmarked/shared
// ---------------------------------------------------------------------------
function readStateFromUrl() {
  const params = new URLSearchParams(location.search);
  state.difficulty = params.get("difficulty") ?? "all";
  state.search = params.get("q") ?? "";
  state.tag = params.get("tag") ?? "";
  state.status = params.get("status") ?? "";
  state.sortKey = params.get("sort") ?? "number";
  state.sortDir = params.get("dir") === "desc" ? "desc" : "asc";
  state.page = Number(params.get("page")) || 1;
}

function writeStateToUrl() {
  const params = new URLSearchParams();
  if (state.difficulty !== "all") params.set("difficulty", state.difficulty);
  if (state.search) params.set("q", state.search);
  if (state.tag) params.set("tag", state.tag);
  if (state.status) params.set("status", state.status);
  if (state.sortKey !== "number") params.set("sort", state.sortKey);
  if (state.sortDir !== "asc") params.set("dir", state.sortDir);
  if (state.page > 1) params.set("page", state.page);

  const query = params.toString();
  const url = query ? `?${query}` : location.pathname;
  if (url !== location.search) history.replaceState(null, "", url);
}

// ---------------------------------------------------------------------------
// Add-problem dialog
// ---------------------------------------------------------------------------
function initAddDialog() {
  const dialog = $("#add-dialog");
  const form = $("[data-add-form]");
  const errorBox = $("[data-form-error]");
  const submit = $("[data-submit]");

  $("[data-open-add]").addEventListener("click", () => {
    form.reset();
    form.elements.solvedAt.value = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
    errorBox.hidden = true;
    dialog.showModal();
    form.elements.number.focus();
  });

  for (const button of $$("[data-close-dialog]", dialog)) {
    button.addEventListener("click", () => dialog.close());
  }

  // Click on the dark backdrop (outside the form) closes the dialog
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault(); // stop the browser's own page-reloading submit

    if (!form.checkValidity()) {
      form.reportValidity(); // show the browser's built-in messages
      return;
    }

    const data = Object.fromEntries(new FormData(form)); // {number: "1", title: "Two Sum", ...}
    const code = data.code.trim();
    delete data.code;
    data.tags = data.tags.split(",").map((t) => t.trim()).filter(Boolean);
    data.solution = code ? `\`\`\`${data.language}\n${code}\n\`\`\`\n` : ""; // saved as solutions/<language>.md

    submit.disabled = true;
    submit.textContent = "Saving…";
    try {
      const { problem } = await createProblem(data);
      state.problems = [...state.problems, problem];
      fillTagOptions();
      render();
      dialog.close();
      showToast(`Added “${problem.title}”`);
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
      errorBox.scrollIntoView({ block: "nearest" });
    } finally {
      submit.disabled = false;
      submit.textContent = "Save problem";
    }
  });
}
