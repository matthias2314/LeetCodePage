/**
 * statistics.js — turns problems.json into numbers, then hands them to charts.js.
 * Data work (counting, grouping) is kept separate from drawing.
 */
import { initApp } from "../core/app.js";
import { getProblems } from "../core/api.js";
import { $, el } from "../core/dom.js";
import { DIFFICULTIES, countBy } from "../core/format.js";
import { showToast } from "../core/toast.js";
import { donutChart, donutLegend, lineChart, stackedColumns, topicBars } from "../components/charts.js";

initApp();

try {
  const { problems } = await getProblems();
  const solved = problems.filter((p) => p.status === "solved");

  renderKpis(problems, solved);

  const byDifficulty = countBy(solved, (p) => p.difficulty);
  const segments = DIFFICULTIES.map((d) => ({ label: d, value: byDifficulty[d] ?? 0 }));
  $('[data-chart="donut"]').replaceChildren(donutChart(segments));
  $('[data-legend="donut"]').replaceChildren(...donutLegend(segments));

  $('[data-chart="line"]').replaceChildren(lineChart(cumulativeByMonth(solved)));
  $('[data-chart="topics"]').replaceChildren(...topicBars(topTopics(problems, 6)));
  $('[data-chart="rating"]').replaceChildren(...ratingChart(problems));
} catch (error) {
  showToast(error.message, { type: "error", duration: 8000 });
}

function renderKpis(problems, solved) {
  const rated = problems.filter((p) => p.myRating); // synced problems may not be rated yet
  const average = rated.length
    ? (rated.reduce((sum, p) => sum + p.myRating, 0) / rated.length).toFixed(1)
    : "–";
  const thisMonth = new Date().toLocaleDateString("en-CA").slice(0, 7); // "2026-12"
  const solvedThisMonth = solved.filter((p) => p.solvedAt.startsWith(thisMonth)).length;

  const kpi = (label, value) =>
    el("article", { class: "card kpi" }, el("p", { class: "stat-label" }, label), el("p", { class: "stat-value" }, String(value)));

  $("[data-kpis]").replaceChildren(
    kpi("Solved", solved.length),
    kpi("Attempted", problems.length - solved.length),
    kpi("This month", solvedThisMonth),
    kpi("Avg. rating", average),
  );
}

/** [{label: "Jul", value: 2}, {label: "Aug", value: 6}, ...] running total per month. */
function cumulativeByMonth(solved) {
  if (solved.length === 0) return [{ label: "–", value: 0 }];

  const perMonth = countBy(solved, (p) => p.solvedAt.slice(0, 7)); // {"2026-07": 3, ...}
  const months = Object.keys(perMonth).sort();
  const [startYear, startMonth] = months[0].split("-").map(Number);
  const now = new Date();
  const monthName = new Intl.DateTimeFormat("en", { month: "short" });

  const points = [];
  let total = 0;
  // Walk month by month so empty months still appear on the axis
  for (let d = new Date(startYear, startMonth - 1); d <= now; d.setMonth(d.getMonth() + 1)) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    total += perMonth[key] ?? 0;
    points.push({ label: monthName.format(d), value: total });
  }
  return points;
}

function topTopics(problems, limit) {
  const counts = countBy(problems.flatMap((p) => p.tags), (tag) => tag);
  return Object.entries(counts)
    .map(([label, value]) => ({ label, value }))
    .toSorted((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/** Columns = my rating 1..5, stacked by official difficulty. */
function ratingChart(problems) {
  const categories = ["1", "2", "3", "4", "5"];
  const series = DIFFICULTIES.map((difficulty) => ({
    label: difficulty,
    values: categories.map(
      (r) => problems.filter((p) => p.difficulty === difficulty && p.myRating === Number(r)).length,
    ),
  }));
  const legend = el(
    "ul",
    { class: "legend legend-inline", role: "list" },
    DIFFICULTIES.map((d) => el("li", { class: `legend-item level-${d.toLowerCase()}` }, el("span", { class: "dot" }), d)),
  );
  return [stackedColumns(categories, series, { xLabel: "My rating (1 = easy for me, 5 = very hard)" }), legend];
}
