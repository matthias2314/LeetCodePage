/**
 * format.js — pure functions that turn data into display text.
 * "Pure" = same input, same output, no DOM, no side effects. Easy to test in the console.
 */

export const DIFFICULTIES = ["Easy", "Medium", "Hard"];

/** "Easy" -> "level-easy": the CSS class that sets --level colours. */
export function levelClass(difficulty) {
  return `level-${difficulty.toLowerCase()}`;
}

const dateFormatter = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * "2026-07-03" -> "Jul 3, 2026".
 * new Date("2026-07-03") would be read as UTC midnight and can show the day
 * BEFORE in Chile (UTC-3), so the parts are passed explicitly (local time).
 */
export function formatDate(isoDate) {
  if (!isoDate) return "—";
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number);
  return dateFormatter.format(new Date(year, month - 1, day));
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** ISO timestamp -> "2 days ago", "yesterday", "3 weeks ago"... */
export function timeAgo(isoString) {
  if (!isoString) return "";
  const seconds = (new Date(isoString) - Date.now()) / 1000;
  const units = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/** Time-of-day greeting. */
export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 19) return "Good afternoon";
  return "Good evening";
}

/** "python" -> "Python", "cpp" -> "C++" (full list in languages.js) */
export { languageLabel as languageName } from "./languages.js";

/** Count how many items fall into each group: countBy(problems, p => p.difficulty) */
export function countBy(items, keyFn) {
  const counts = {};
  for (const item of items) {
    const key = keyFn(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
