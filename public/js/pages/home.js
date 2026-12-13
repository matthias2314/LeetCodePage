/**
 * home.js — Home page: greeting, counters, goal ring, recently solved cards.
 */
import { initApp } from "../core/app.js";
import { getProblems } from "../core/api.js";
import { $, el } from "../core/dom.js";
import { countBy, formatDate, greeting } from "../core/format.js";
import { showToast } from "../core/toast.js";
import { detailUrl, difficultyLabel } from "../components/problem-ui.js";

initApp();
$("[data-greeting]").textContent = greeting();
$("[data-today]").textContent = new Date().toLocaleDateString("en", { day: "numeric", month: "long" });

try {
  const { goal, problems } = await getProblems(); // top-level await works in modules
  renderStats(problems);
  renderGoal(problems, goal);
  renderRecent(problems);
} catch (error) {
  showToast(error.message, { type: "error", duration: 8000 });
  $("[data-recent]").replaceChildren(el("li", { class: "recent-card muted" }, "Couldn't load problems."));
}

function renderStats(problems) {
  const solved = problems.filter((p) => p.status === "solved");
  const byDifficulty = countBy(solved, (p) => p.difficulty);

  $('[data-stat="total"]').textContent = solved.length;
  for (const level of ["Easy", "Medium", "Hard"]) {
    $(`[data-stat="${level}"]`).textContent = byDifficulty[level] ?? 0;
  }
}

function renderGoal(problems, goal) {
  const solved = problems.filter((p) => p.status === "solved").length;
  const percent = goal ? Math.min(100, Math.round((solved / goal) * 100)) : 0;

  $("[data-goal]").textContent = goal;
  $("[data-progress-percent]").textContent = `${percent}%`;

  const ring = $("[data-progress-bar]");
  ring.setAttribute("aria-valuenow", percent);
  // Set on the next frame so the CSS transition draws the ring from 0
  requestAnimationFrame(() => ring.style.setProperty("--value", percent));
}

function renderRecent(problems) {
  const recent = problems
    .filter((p) => p.status === "solved")
    .toSorted((a, b) => b.solvedAt.localeCompare(a.solvedAt)) // newest first; ISO dates sort as text
    .slice(0, 4);

  $("[data-recent]").replaceChildren(
    ...recent.map((p) =>
      el(
        "li",
        { class: "recent-card" },
        el("span", { class: "recent-card-number" }, `No. ${p.number}`),
        el("a", { class: "recent-card-title", href: detailUrl(p.id) }, p.title),
        el(
          "span",
          { class: "recent-card-meta" },
          difficultyLabel(p.difficulty),
          el("span", {}, formatDate(p.solvedAt)),
        ),
      ),
    ),
  );
}
