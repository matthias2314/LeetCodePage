/**
 * github.js — reading and writing the repo through GitHub's REST API.
 *
 * Used when the site runs on GitHub Pages (there's no Python server there).
 *
 * WHO CAN SAVE?
 *   Only someone holding a token with write access to the repo. The token is
 *   pasted once in the 🔒 dialog and kept in this browser's localStorage.
 *   Visitors don't have it, so the page hides every edit button for them, and
 *   even a tampered page couldn't save: GitHub itself rejects the request.
 *
 * HOW A SAVE WORKS (one commit, however many files change):
 *   1. read the branch → its latest commit and that commit's file tree
 *   2. create a new tree = old tree + the changed files
 *   3. create a commit pointing at that tree
 *   4. move the branch to the new commit
 *   Pushing that commit triggers the deploy workflow, which republishes the site.
 */
import { GITHUB } from "../config.js";

const API = "https://api.github.com";
const TOKEN_KEY = "github-token";
const repoPath = `/repos/${GITHUB.owner}/${GITHUB.repo}`;

// ---- Token ----------------------------------------------------------------
export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function signOut() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

/**
 * Check a token BEFORE saving it: it must be able to push to this repo.
 * Returns the GitHub user name on success; throws a readable Error otherwise.
 */
export async function signIn(token) {
  token = token.trim();
  const repo = await call(repoPath, { token });
  if (!repo.permissions?.push) {
    throw new Error("This token can read the repo but can't write to it. Give it “Contents: Read and write”.");
  }
  const user = await call("/user", { token }).catch(() => ({ login: GITHUB.owner }));
  localStorage.setItem(TOKEN_KEY, token);
  return user.login;
}

// ---- Low-level request ------------------------------------------------------
async function call(path, { method = "GET", body, token = getToken(), raw = false } = {}) {
  let response;
  try {
    response = await fetch(API + path, {
      method,
      cache: "no-store", // always the latest version, never a cached copy
      headers: {
        Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error("Can't reach GitHub. Check your connection."), { status: 0 });
  }

  if (!response.ok) {
    const message =
      response.status === 401 ? "Your GitHub token is invalid or expired. Sign in again (🔒)."
      : response.status === 403 ? "GitHub refused: the token doesn't have permission (or the rate limit was hit)."
      : response.status === 404 ? "Not found on GitHub."
      : `GitHub error (${response.status}).`;
    throw Object.assign(new Error(message), { status: response.status });
  }
  if (response.status === 204) return null;
  return raw ? response.text() : response.json();
}

// ---- Reading ----------------------------------------------------------------
/**
 * Read a text file. Signed in: straight from the repo (always fresh, even
 * seconds after a save). Visitors: the copy published on GitHub Pages.
 * Returns null if the file doesn't exist.
 */
export async function readText(path) {
  if (getToken()) {
    try {
      return await call(`${repoPath}/contents/${encodePath(path)}?ref=${GITHUB.branch}`, { raw: true });
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }
  const response = await fetch(path, { cache: "no-cache" }).catch(() => null);
  if (!response) throw Object.assign(new Error("Can't load the data."), { status: 0 });
  if (response.status === 404) return null;
  if (!response.ok) throw Object.assign(new Error(`Couldn't load ${path}.`), { status: response.status });
  return response.text();
}

// ---- Writing ----------------------------------------------------------------
/**
 * Commit several files at once, as ONE commit.
 *
 * `buildFiles` is a function, not a plain object, because of conflicts: if the
 * branch moved while we worked (e.g. the daily sync committed), GitHub refuses
 * to move it (422). Then we call buildFiles() AGAIN, so it re-reads the latest
 * problems.json and re-applies only our change on top. Nothing gets overwritten.
 *
 * @param {() => Promise<Record<string, string|null>>} buildFiles
 *        returns path → new text, or null to delete that file
 * @param {string} message  commit message
 */
export async function commitFiles(buildFiles, message) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await call(`${repoPath}/git/ref/heads/${GITHUB.branch}`);
    const parent = await call(`${repoPath}/git/commits/${ref.object.sha}`);
    const files = await buildFiles();

    const tree = await call(`${repoPath}/git/trees`, {
      method: "POST",
      body: {
        base_tree: parent.tree.sha,
        tree: Object.entries(files).map(([path, content]) =>
          content === null
            ? { path, mode: "100644", type: "blob", sha: null } // sha: null = delete
            : { path, mode: "100644", type: "blob", content },
        ),
      },
    });

    const commit = await call(`${repoPath}/git/commits`, {
      method: "POST",
      body: { message, tree: tree.sha, parents: [parent.sha] },
    });

    try {
      await call(`${repoPath}/git/refs/heads/${GITHUB.branch}`, {
        method: "PATCH",
        body: { sha: commit.sha }, // not forced: fails if the branch moved meanwhile
      });
      return commit.sha;
    } catch (error) {
      if (error.status !== 422 || attempt === 2) throw error;
    }
  }
}

/** "data/problems/two-sum/notes.md" → each segment URL-encoded, slashes kept */
function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}
