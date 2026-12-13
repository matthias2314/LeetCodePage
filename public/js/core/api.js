/**
 * api.js — the ONLY file pages use to load and save data.
 *
 * It works in two places, with the same functions:
 *
 *   • On your Mac (localhost)   → talks to the Flask server (python app.py)
 *   • On GitHub Pages (online)  → reads the published files; saves by making
 *                                 commits through GitHub's API (github.js),
 *                                 but ONLY when you're signed in (🔒).
 *
 * Pages never call fetch() directly. They call these functions, so the rest
 * of the site doesn't care where it's running.
 *
 * Every function is async: use it with `await`.
 */
import { getToken, readText, commitFiles } from "./github.js";
import { LANGUAGES } from "./languages.js";

/** "server" when served by `python app.py` on this computer, otherwise "github" */
export const MODE = ["localhost", "127.0.0.1"].includes(location.hostname) ? "server" : "github";

/** Can this visitor edit? Locally: always. Online: only when signed in. */
export function canEdit() {
  return MODE === "server" || Boolean(getToken());
}

/** An Error that also carries the HTTP status (0 = server unreachable). */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// ===========================================================================
// Public functions (what the pages call)
// ===========================================================================

/** @returns {Promise<{goal: number, problems: Problem[]}>} */
export function getProblems() {
  return MODE === "server" ? request("/problems") : gh.getProblems();
}

/** @returns {Promise<{problem: Problem, content: {description, notes, solution, solutions}}>} */
export function getProblem(id) {
  return MODE === "server" ? request(`/problems/${encodeURIComponent(id)}`) : gh.getProblem(id);
}

/** Create a problem. `data` is the object built from the Add-problem form. */
export function createProblem(data) {
  return MODE === "server" ? request("/problems", { method: "POST", body: data }) : gh.createProblem(data);
}

/** Overwrite one Markdown file: section is "description" | "notes". */
export function updateSection(id, section, markdown) {
  return MODE === "server"
    ? request(`/problems/${encodeURIComponent(id)}/content/${section}`, { method: "PUT", body: { markdown } })
    : gh.updateSection(id, section, markdown);
}

/** Save the solution in one language ("c", "python"…). Empty markdown removes it. */
export function updateSolution(id, language, markdown) {
  return MODE === "server"
    ? request(`/problems/${encodeURIComponent(id)}/solutions/${encodeURIComponent(language)}`, {
        method: "PUT",
        body: { markdown },
      })
    : gh.updateSolution(id, language, markdown);
}

/** Set your personal rating: 1-5, or null to clear it. */
export function updateRating(id, rating) {
  return MODE === "server"
    ? request(`/problems/${encodeURIComponent(id)}/rating`, { method: "PUT", body: { rating } })
    : gh.updateRating(id, rating);
}

// ===========================================================================
// Server mode: the Flask API
// ===========================================================================
async function request(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch("/api" + path, {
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

// ===========================================================================
// GitHub mode: the same operations, on the files in the repo
// ===========================================================================
const INDEX = "data/problems.json";
const dir = (id) => `data/problems/${id}`;
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_MARKDOWN = 100_000;

const gh = {
  async getProblems() {
    return readIndex();
  },

  async getProblem(id) {
    const { problems } = await readIndex();
    const problem = problems.find((p) => p.id === id);
    if (!problem) throw new ApiError(`Problem '${id}' not found.`, 404);

    const languages = problem.languages ?? [];
    // Read every file in parallel: Promise.all waits for all of them
    const [description, notes, ...codes] = await Promise.all([
      readText(`${dir(id)}/description.md`),
      readText(`${dir(id)}/notes.md`),
      ...languages.map((lang) => readText(`${dir(id)}/solutions/${lang}.md`)),
    ]);

    const solutions = {};
    languages.forEach((lang, i) => {
      if (codes[i]?.trim()) solutions[lang] = codes[i];
    });

    return {
      problem,
      content: {
        description: description ?? "",
        notes: notes ?? "",
        solutions,
        solution: solutions[problem.language] ?? Object.values(solutions)[0] ?? "",
      },
      languages: LANGUAGES,
    };
  },

  async createProblem(data) {
    const problem = cleanProblem(data);
    const description = cleanMarkdown(data.description);
    const notes = cleanMarkdown(data.notes);
    const solution = cleanMarkdown(data.solution);

    await commitFiles(async () => {
      const index = await readIndex();
      if (index.problems.some((p) => p.id === problem.id)) {
        throw new ApiError(`A problem with id '${problem.id}' already exists.`, 409);
      }
      if (index.problems.some((p) => p.number === problem.number)) {
        throw new ApiError(`Problem #${problem.number} is already logged.`, 409);
      }

      const record = {
        ...problem,
        languages: solution.trim() ? [problem.language] : [],
        hasNotes: Boolean(notes.trim()),
        notesUpdatedAt: notes.trim() ? new Date().toISOString() : null,
      };
      index.problems.push(record);
      index.problems.sort((a, b) => a.number - b.number);

      const files = {
        [INDEX]: formatIndex(index),
        [`${dir(problem.id)}/description.md`]: description,
        [`${dir(problem.id)}/notes.md`]: notes,
      };
      if (solution.trim()) files[`${dir(problem.id)}/solutions/${problem.language}.md`] = solution;
      return files;
    }, `Add ${problem.number}. ${problem.title}`);

    return { problem: { ...problem, languages: solution.trim() ? [problem.language] : [] } };
  },

  async updateSection(id, section, markdown) {
    if (!["description", "notes"].includes(section)) throw new ApiError("Unknown section.", 404);
    markdown = cleanMarkdown(markdown);

    await commitFiles(async () => {
      const index = await readIndex();
      const problem = findProblem(index, id);
      const files = { [`${dir(id)}/${section}.md`]: markdown };
      if (section === "notes") {
        problem.hasNotes = Boolean(markdown.trim());
        problem.notesUpdatedAt = new Date().toISOString();
        files[INDEX] = formatIndex(index);
      }
      return files;
    }, `Update ${section}: ${id}`);

    return { ok: true, section };
  },

  async updateSolution(id, language, markdown) {
    if (!(language in LANGUAGES)) throw new ApiError(`Unknown language '${language}'.`, 400);
    markdown = cleanMarkdown(markdown);
    let languages = [];

    await commitFiles(async () => {
      const index = await readIndex();
      const problem = findProblem(index, id);
      const had = new Set(problem.languages ?? []);
      const path = `${dir(id)}/solutions/${language}.md`;
      const files = {};

      if (markdown.trim()) {
        files[path] = markdown;
        had.add(language);
        // Writing code in a language = you solved it in that language
        problem.solvedLanguages ??= [];
        if (!problem.solvedLanguages.includes(language)) problem.solvedLanguages.push(language);
      } else if (had.has(language)) {
        files[path] = null; // saved empty = remove this language
        had.delete(language);
      }
      // Keep the same order as the tabs (LANGUAGES order: C first)
      problem.languages = Object.keys(LANGUAGES).filter((key) => had.has(key));
      languages = problem.languages;
      files[INDEX] = formatIndex(index);
      return files;
    }, `${markdown.trim() ? "Update" : "Remove"} ${LANGUAGES[language]} solution: ${id}`);

    return { ok: true, language, languages };
  },

  async updateRating(id, rating) {
    if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) {
      throw new ApiError("Rating must be a whole number from 1 to 5.", 400);
    }
    await commitFiles(async () => {
      const index = await readIndex();
      findProblem(index, id).myRating = rating;
      return { [INDEX]: formatIndex(index) };
    }, `Rate ${id}: ${rating ?? "none"}`);
    return { ok: true, rating };
  },
};

// ---- helpers ---------------------------------------------------------------
async function readIndex() {
  const text = await readText(INDEX);
  if (text === null) throw new ApiError("problems.json not found.", 404);
  return JSON.parse(text);
}

function findProblem(index, id) {
  const problem = index.problems.find((p) => p.id === id);
  if (!problem) throw new ApiError(`Problem '${id}' not found.`, 404);
  return problem;
}

/** Same format as app.py writes (2-space indent + newline), so git diffs stay small */
function formatIndex(index) {
  return JSON.stringify(index, null, 2) + "\n";
}

function cleanMarkdown(value) {
  const text = value == null ? "" : String(value);
  if (text.length > MAX_MARKDOWN) throw new ApiError("Markdown is too long.", 400);
  return text.replace(/\r\n/g, "\n");
}

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Same checks as clean_problem() in app.py */
function cleanProblem(data) {
  const fail = (message) => {
    throw new ApiError(message, 400);
  };

  const title = String(data.title ?? "").trim();
  if (title.length < 1 || title.length > 120) fail("Title is required (max 120 characters).");

  const id = String(data.id || slugify(title));
  if (!ID_PATTERN.test(id)) fail("The id may only contain lowercase letters, digits and single hyphens.");

  const number = Number(data.number);
  if (!Number.isInteger(number)) fail("Problem number must be an integer.");
  if (number < 1 || number > 10_000) fail("Problem number must be between 1 and 10000.");

  if (!["Easy", "Medium", "Hard"].includes(data.difficulty)) fail("Difficulty must be Easy, Medium or Hard.");

  const status = data.status ?? "solved";
  if (!["solved", "attempted"].includes(status)) fail("Status must be 'solved' or 'attempted'.");

  const rating = Number(data.myRating ?? 3);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail("Rating must be an integer from 1 to 5.");

  let tags = data.tags ?? [];
  if (typeof tags === "string") tags = tags.split(",");
  tags = tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10);

  const solvedAt = String(data.solvedAt || new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(solvedAt) || Number.isNaN(Date.parse(solvedAt))) {
    fail("solvedAt must be a date like 2026-12-12.");
  }

  let beats = data.beats;
  if (beats === "" || beats == null) beats = null;
  else {
    beats = Number(beats);
    if (Number.isNaN(beats)) fail("'Beats' must be a number.");
    beats = Math.round(beats * 10) / 10;
  }

  const language = String(data.language || "c");
  if (!(language in LANGUAGES)) fail("Unknown language.");

  return {
    id,
    number,
    title,
    difficulty: data.difficulty,
    tags,
    status,
    myRating: rating,
    language,
    solvedLanguages: status === "solved" ? [language] : [],
    runtime: String(data.runtime ?? "").trim().slice(0, 20),
    memory: String(data.memory ?? "").trim().slice(0, 20),
    beats,
    solvedAt,
    url: `https://leetcode.com/problems/${id}/`,
  };
}

/**
 * @typedef {Object} Problem
 * @property {string}  id          URL-safe slug, e.g. "two-sum"
 * @property {number}  number      LeetCode number
 * @property {string}  title
 * @property {"Easy"|"Medium"|"Hard"} difficulty
 * @property {string[]} tags
 * @property {"solved"|"attempted"} status
 * @property {?number} myRating    1–5, how hard it felt to me (null = not rated yet)
 * @property {string}  language    main language, "c", "python", ...
 * @property {string}  runtime
 * @property {string}  memory
 * @property {?number} beats       % of submissions beaten (runtime)
 * @property {string}  solvedAt    ISO date "2026-07-03"
 * @property {string}  url         link to the problem on leetcode.com
 * @property {boolean} hasNotes
 * @property {?string} notesUpdatedAt
 * @property {string[]} languages        languages that have CODE saved here, e.g. ["c"]
 * @property {string[]} solvedLanguages  languages accepted on LeetCode, e.g. ["c", "python"]
 */
