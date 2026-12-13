/**
 * api.js — the ONLY file that talks to the Flask server.
 *
 * Pages never call fetch() directly. They call these functions, so if a URL
 * or the error handling changes, there's one place to edit.
 *
 * Every function is async: it returns a Promise. Use it with `await`:
 *     const { problems } = await getProblems();
 */

const API_BASE = "/api";

/** An Error that also carries the HTTP status (0 = server unreachable). */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * Shared wrapper around fetch():
 *  - sends/receives JSON
 *  - turns network failures and 4xx/5xx answers into ApiError
 *    (fetch() itself only rejects when the network fails, NOT on a 404!)
 */
async function request(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(API_BASE + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the server. Is `python app.py` running?", 0);
  }

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(data?.error ?? `Request failed (${response.status})`, response.status);
  }
  return data;
}

/** @returns {Promise<{goal: number, problems: Problem[]}>} */
export function getProblems() {
  return request("/problems");
}

/** @returns {Promise<{problem: Problem, content: {description: string, solution: string, notes: string}}>} */
export function getProblem(id) {
  return request(`/problems/${encodeURIComponent(id)}`);
}

/** Create a problem. `data` is the object built from the Add-problem form. */
export function createProblem(data) {
  return request("/problems", { method: "POST", body: data });
}

/** Overwrite one Markdown file: section is "description" | "solution" | "notes". */
export function updateSection(id, section, markdown) {
  return request(`/problems/${encodeURIComponent(id)}/content/${section}`, {
    method: "PUT",
    body: { markdown },
  });
}

/** Save the solution in one language ("c", "python"…). Empty markdown removes it. */
export function updateSolution(id, language, markdown) {
  return request(`/problems/${encodeURIComponent(id)}/solutions/${encodeURIComponent(language)}`, {
    method: "PUT",
    body: { markdown },
  });
}

/**
 * @typedef {Object} Problem
 * @property {string}  id          URL-safe slug, e.g. "two-sum"
 * @property {number}  number      LeetCode number
 * @property {string}  title
 * @property {"Easy"|"Medium"|"Hard"} difficulty
 * @property {string[]} tags
 * @property {"solved"|"attempted"} status
 * @property {number}  myRating    1–5, how hard it felt to me
 * @property {string}  language    "python", "c", ...
 * @property {string}  runtime
 * @property {string}  memory
 * @property {?number} beats       % of submissions beaten (runtime)
 * @property {string}  solvedAt    ISO date "2026-07-03"
 * @property {string}  url         link to the problem on leetcode.com
 * @property {boolean} hasNotes
 * @property {?string} notesUpdatedAt
 * @property {string[]} languages  languages that have a solution, e.g. ["c", "python"]
 */
