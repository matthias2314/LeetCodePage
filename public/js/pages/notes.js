/**
 * notes.js — "My Notes": a searchable list on the left, a rendered preview on the right.
 * The selected note is kept in the URL (notes.html?id=two-sum) so it survives reloads.
 */
import { initApp } from "../core/app.js";
import { getProblem, getProblems } from "../core/api.js";
import { $, debounce, el } from "../core/dom.js";
import { levelClass, timeAgo } from "../core/format.js";
import { renderMarkdown } from "../core/markdown.js";
import { showToast } from "../core/toast.js";
import { detailUrl, difficultyBadge } from "../components/problem-ui.js";

initApp();

const list = $("[data-notes-list]");
const search = $("[data-search]");
const preview = {
  title: $("[data-preview-title]"),
  meta: $("[data-preview-meta]"),
  open: $("[data-preview-open]"),
  content: $("[data-preview-content]"),
};

let notes = [];
let selectedId = new URLSearchParams(location.search).get("id");
const noteCache = new Map(); // id -> markdown, so re-selecting doesn't refetch

try {
  const { problems } = await getProblems();
  notes = problems
    .filter((p) => p.hasNotes)
    .toSorted((a, b) => (b.notesUpdatedAt ?? "").localeCompare(a.notesUpdatedAt ?? ""));
  $("[data-summary]").textContent = `${notes.length} problems with notes`;

  selectedId ??= notes[0]?.id; // ??= assigns only if selectedId is null/undefined
  renderList();
  if (selectedId) select(selectedId);
} catch (error) {
  $("[data-summary]").textContent = "Couldn't load notes.";
  showToast(error.message, { type: "error", duration: 8000 });
}

search.addEventListener("input", debounce(renderList, 150));

// One listener for the whole list (event delegation)
list.addEventListener("click", (event) => {
  const button = event.target.closest("[data-note-id]");
  if (button) select(button.dataset.noteId);
});

function renderList() {
  const query = search.value.trim().toLowerCase();
  const visible = notes.filter(
    (n) => !query || n.title.toLowerCase().includes(query) || n.tags.some((t) => t.toLowerCase().includes(query)),
  );

  if (visible.length === 0) {
    list.replaceChildren(el("li", { class: "notes-empty" }, "No notes match."));
    return;
  }

  list.replaceChildren(
    ...visible.map((note) =>
      el(
        "li",
        {},
        el(
          "button",
          {
            class: `note-item ${levelClass(note.difficulty)}`,
            type: "button",
            "aria-current": note.id === selectedId ? "true" : false,
            dataset: { noteId: note.id },
          },
          el("span", { class: "note-item-title" }, note.title),
          el(
            "span",
            { class: "note-item-meta" },
            note.tags[0] ?? "",
            " · ",
            el("span", { class: "note-item-level" }, note.difficulty),
          ),
          el("span", { class: "note-item-date" }, `Updated ${timeAgo(note.notesUpdatedAt)}`),
        ),
      ),
    ),
  );
}

async function select(id) {
  const note = notes.find((n) => n.id === id);
  if (!note) return;

  selectedId = id;
  history.replaceState(null, "", `?id=${encodeURIComponent(id)}`);
  for (const button of list.querySelectorAll("[data-note-id]")) {
    button.setAttribute("aria-current", String(button.dataset.noteId === id));
  }

  preview.title.textContent = `${note.number}. ${note.title}`;
  preview.meta.replaceChildren(
    difficultyBadge(note.difficulty),
    el("span", { class: "muted" }, note.tags.join(" · ")),
    el("span", { class: "muted" }, `Updated ${timeAgo(note.notesUpdatedAt)}`),
  );
  preview.open.href = detailUrl(id, "notes");
  preview.open.hidden = false;

  if (!noteCache.has(id)) {
    preview.content.replaceChildren(el("span", { class: "skeleton", style: "width: 60%" }));
    try {
      const { content } = await getProblem(id);
      noteCache.set(id, content.notes);
    } catch (error) {
      showToast(error.message, { type: "error" });
      return;
    }
  }
  // The user may have clicked another note while this one was loading
  if (selectedId === id) renderMarkdown(preview.content, noteCache.get(id));
}
