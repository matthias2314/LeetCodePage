"""
LeetCode Log — local server.

Run:   python app.py      then open http://localhost:8000

This one file does two jobs:
  1. Serves the website in /public (HTML, CSS, JS, images) like any static server.
  2. Exposes a small JSON API so the browser can read and write problems in /data.
     The browser cannot touch your disk (it is sandboxed), so every write goes through here.

API
  GET  /api/problems                         -> {"goal": int, "problems": [ ... ]}
  GET  /api/problems/<id>                    -> one problem + its three Markdown files
  POST /api/problems                         -> create a problem (folder + .md files)
  PUT  /api/problems/<id>/content/<section>  -> overwrite description | notes
  PUT  /api/problems/<id>/solutions/<lang>   -> save the solution in one language
  PUT  /api/problems/<id>/rating             -> set your rating (1-5 or null)
                                               (empty text removes that language)
"""
from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from datetime import date, datetime, timezone
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"          # everything the browser is allowed to download
DATA_DIR = ROOT / "data"              # your content; only reachable through the API
PROBLEMS_DIR = DATA_DIR / "problems"
INDEX_FILE = DATA_DIR / "problems.json"

# ---------------------------------------------------------------------------
# Validation rules
# ---------------------------------------------------------------------------
ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")   # "two-sum", never "../secret"
DIFFICULTIES = {"Easy", "Medium", "Hard"}
STATUSES = {"solved", "attempted"}
SECTIONS = ("description", "solution", "notes")

# Every language LeetCode accepts. Key = file name in data/problems/<id>/solutions/,
# value = label shown on the tabs. Keep in sync with public/js/core/languages.js.
LANGUAGES = {
    "c": "C", "cpp": "C++", "java": "Java", "python": "Python", "csharp": "C#",
    "javascript": "JavaScript", "typescript": "TypeScript", "php": "PHP",
    "swift": "Swift", "kotlin": "Kotlin", "dart": "Dart", "go": "Go",
    "ruby": "Ruby", "scala": "Scala", "rust": "Rust", "racket": "Racket",
    "erlang": "Erlang", "elixir": "Elixir",
    # Shell, database and pandas problems use these:
    "bash": "Bash", "mysql": "MySQL", "mssql": "MS SQL Server", "oraclesql": "Oracle",
    "postgresql": "PostgreSQL", "pandas": "Pandas",
}
MAX_MARKDOWN_CHARS = 100_000

# Flask's dev server handles requests in threads; one lock keeps two
# simultaneous writes from corrupting problems.json.
write_lock = threading.Lock()

app = Flask(__name__, static_folder=str(PUBLIC_DIR), static_url_path="")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
class ApiError(Exception):
    """Raised inside a route to answer with a JSON error and a status code."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def read_index() -> dict:
    with INDEX_FILE.open(encoding="utf-8") as f:
        return json.load(f)


def write_atomic(path: Path, text: str) -> None:
    """Write to a temp file, then rename it over the target.

    A rename is atomic, so a crash mid-write never leaves a half-written file.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def write_index(index: dict) -> None:
    write_atomic(INDEX_FILE, json.dumps(index, indent=2, ensure_ascii=False) + "\n")


def problem_dir(problem_id: str) -> Path:
    """Return data/problems/<id>, refusing anything that could escape that folder."""
    if not ID_PATTERN.fullmatch(problem_id):
        raise ApiError("Invalid problem id.", 400)
    folder = (PROBLEMS_DIR / problem_id).resolve()
    if not folder.is_relative_to(PROBLEMS_DIR.resolve()):   # defence in depth
        raise ApiError("Invalid problem id.", 400)
    return folder


def find_problem(index: dict, problem_id: str) -> dict:
    for problem in index["problems"]:
        if problem["id"] == problem_id:
            return problem
    raise ApiError(f"Problem '{problem_id}' not found.", 404)


def solutions_dir(problem_id: str) -> Path:
    return problem_dir(problem_id) / "solutions"


def check_language(language: str) -> str:
    if language not in LANGUAGES:
        raise ApiError(f"Unknown language '{language}'.", 400)
    return language


def read_solutions(problem: dict) -> dict[str, str]:
    """{language: markdown} for every non-empty solution of a problem.

    Older problems kept ONE solution in solution.md; it's read as a solution
    written in the problem's "language", so nothing old gets lost.
    """
    solutions = {}
    folder = solutions_dir(problem["id"])
    if folder.is_dir():
        for path in folder.glob("*.md"):
            text = path.read_text(encoding="utf-8")
            if path.stem in LANGUAGES and text.strip():
                solutions[path.stem] = text
    legacy = problem_dir(problem["id"]) / "solution.md"
    legacy_language = problem.get("language")
    if legacy.exists() and legacy_language in LANGUAGES and legacy_language not in solutions:
        text = legacy.read_text(encoding="utf-8")
        if text.strip():
            solutions[legacy_language] = text
    # Stable order: the order of LANGUAGES (C first)
    return {lang: solutions[lang] for lang in LANGUAGES if lang in solutions}


def file_mtime_iso(path: Path) -> str | None:
    if not path.exists():
        return None
    return datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).isoformat()


def with_file_info(problem: dict) -> dict:
    """Add hasNotes / notesUpdatedAt, read from the file system, to a problem."""
    notes = problem_dir(problem["id"]) / "notes.md"
    has_notes = notes.exists() and notes.stat().st_size > 0
    return {
        **problem,
        "hasNotes": has_notes,
        "notesUpdatedAt": file_mtime_iso(notes),
        "languages": list(read_solutions(problem)),
    }


def store_file_info(index: dict) -> None:
    """Save languages / hasNotes / notesUpdatedAt INTO problems.json.

    The online version (GitHub Pages) has no server to look at the folders,
    so problems.json itself has to say which solution files exist.
    Call before write_index() whenever a file changes.
    """
    for i, problem in enumerate(index["problems"]):
        info = with_file_info(problem)
        index["problems"][i] = {
            **problem,
            "languages": info["languages"],
            "hasNotes": info["hasNotes"],
            "notesUpdatedAt": info["notesUpdatedAt"],
        }


def slugify(text: str) -> str:
    text = re.sub(r"[^a-z0-9]+", "-", text.lower())
    return text.strip("-")


def clean_problem(payload: dict) -> dict:
    """Validate the JSON body of POST /api/problems and return a clean record."""
    if not isinstance(payload, dict):
        raise ApiError("Expected a JSON object.")

    title = str(payload.get("title", "")).strip()
    if not 1 <= len(title) <= 120:
        raise ApiError("Title is required (max 120 characters).")

    problem_id = str(payload.get("id") or slugify(title))
    if not ID_PATTERN.fullmatch(problem_id):
        raise ApiError("The id may only contain lowercase letters, digits and single hyphens.")

    try:
        number = int(payload.get("number"))
    except (TypeError, ValueError):
        raise ApiError("Problem number must be an integer.")
    if not 1 <= number <= 10_000:
        raise ApiError("Problem number must be between 1 and 10000.")

    difficulty = payload.get("difficulty")
    if difficulty not in DIFFICULTIES:
        raise ApiError("Difficulty must be Easy, Medium or Hard.")

    status = payload.get("status", "solved")
    if status not in STATUSES:
        raise ApiError("Status must be 'solved' or 'attempted'.")

    try:
        rating = int(payload.get("myRating", 3))
    except (TypeError, ValueError):
        raise ApiError("Rating must be an integer from 1 to 5.")
    if not 1 <= rating <= 5:
        raise ApiError("Rating must be an integer from 1 to 5.")

    tags = payload.get("tags", [])
    if isinstance(tags, str):
        tags = tags.split(",")
    tags = [str(t).strip() for t in tags if str(t).strip()][:10]

    solved_at = str(payload.get("solvedAt") or date.today().isoformat())
    try:
        date.fromisoformat(solved_at)
    except ValueError:
        raise ApiError("solvedAt must be a date like 2026-12-12.")

    beats = payload.get("beats")
    if beats in ("", None):
        beats = None
    else:
        try:
            beats = round(float(beats), 1)
        except (TypeError, ValueError):
            raise ApiError("'Beats' must be a number.")

    language = str(payload.get("language") or "c")
    if language not in LANGUAGES:
        raise ApiError("Unknown language.")

    return {
        "id": problem_id,
        "number": number,
        "title": title,
        "difficulty": difficulty,
        "tags": tags,
        "status": status,
        "myRating": rating,
        "language": language,
        "solvedLanguages": [language] if status == "solved" else [],
        "runtime": str(payload.get("runtime", "")).strip()[:20],
        "memory": str(payload.get("memory", "")).strip()[:20],
        "beats": beats,
        "solvedAt": solved_at,
        "url": f"https://leetcode.com/problems/{problem_id}/",
    }


def clean_markdown(value) -> str:
    text = "" if value is None else str(value)
    if len(text) > MAX_MARKDOWN_CHARS:
        raise ApiError("Markdown is too long.")
    return text.replace("\r\n", "\n")


# ---------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------
@app.get("/")
def home():
    return send_from_directory(PUBLIC_DIR, "index.html")


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------
@app.get("/api/problems")
def list_problems():
    index = read_index()
    problems = sorted(index["problems"], key=lambda p: p["number"])
    return jsonify(goal=index.get("goal", 0), problems=[with_file_info(p) for p in problems])


@app.get("/api/problems/<problem_id>")
def get_problem(problem_id: str):
    index = read_index()
    problem = with_file_info(find_problem(index, problem_id))
    folder = problem_dir(problem_id)
    content = {}
    for section in SECTIONS:
        path = folder / f"{section}.md"
        content[section] = path.read_text(encoding="utf-8") if path.exists() else ""
    content["solutions"] = read_solutions(problem)
    # "solution" = the main one (the problem's language, else the first), for the Notes tab
    solutions = content["solutions"]
    content["solution"] = solutions.get(problem.get("language")) or next(iter(solutions.values()), "")
    return jsonify(problem=problem, content=content, languages=LANGUAGES)


@app.post("/api/problems")
def create_problem():
    payload = request.get_json(silent=True)
    problem = clean_problem(payload)

    with write_lock:
        index = read_index()
        if any(p["id"] == problem["id"] for p in index["problems"]):
            raise ApiError(f"A problem with id '{problem['id']}' already exists.", 409)
        if any(p["number"] == problem["number"] for p in index["problems"]):
            raise ApiError(f"Problem #{problem['number']} is already logged.", 409)

        folder = problem_dir(problem["id"])
        for section in ("description", "notes"):
            write_atomic(folder / f"{section}.md", clean_markdown(payload.get(section)))
        solution = clean_markdown(payload.get("solution"))
        if solution.strip():
            write_atomic(solutions_dir(problem["id"]) / f"{problem['language']}.md", solution)

        index["problems"].append(problem)
        index["problems"].sort(key=lambda p: p["number"])
        store_file_info(index)
        write_index(index)

    return jsonify(problem=with_file_info(problem)), 201


@app.put("/api/problems/<problem_id>/content/<section>")
def update_content(problem_id: str, section: str):
    if section not in SECTIONS:
        raise ApiError("Section must be description, solution or notes.", 404)
    payload = request.get_json(silent=True) or {}
    markdown = clean_markdown(payload.get("markdown"))

    with write_lock:
        find_problem(read_index(), problem_id)          # 404 if it doesn't exist
        write_atomic(problem_dir(problem_id) / f"{section}.md", markdown)
        index = read_index()
        store_file_info(index)
        write_index(index)

    return jsonify(ok=True, section=section, updatedAt=datetime.now(timezone.utc).isoformat())


@app.put("/api/problems/<problem_id>/solutions/<language>")
def update_solution(problem_id: str, language: str):
    """Save the solution in one language. Saving it empty removes that language."""
    check_language(language)
    payload = request.get_json(silent=True) or {}
    markdown = clean_markdown(payload.get("markdown"))

    with write_lock:
        problem = find_problem(read_index(), problem_id)
        path = solutions_dir(problem_id) / f"{language}.md"
        if markdown.strip():
            write_atomic(path, markdown)
        else:
            path.unlink(missing_ok=True)
        # The old single solution.md now lives in solutions/<language>.md
        legacy = problem_dir(problem_id) / "solution.md"
        if language == problem.get("language") and legacy.exists():
            legacy.unlink()
        index = read_index()
        if markdown.strip():  # writing code in a language = you solved it in that language
            saved = find_problem(index, problem_id)
            if language not in saved.setdefault("solvedLanguages", []):
                saved["solvedLanguages"].append(language)
        store_file_info(index)
        write_index(index)

    return jsonify(ok=True, language=language, languages=list(read_solutions(problem)))


@app.put("/api/problems/<problem_id>/rating")
def update_rating(problem_id: str):
    """Set your personal rating (1-5), or null to clear it."""
    payload = request.get_json(silent=True) or {}
    rating = payload.get("rating")
    if rating is not None and (not isinstance(rating, int) or isinstance(rating, bool) or not 1 <= rating <= 5):
        raise ApiError("Rating must be a whole number from 1 to 5, or null.")

    with write_lock:
        index = read_index()
        find_problem(index, problem_id)["myRating"] = rating
        write_index(index)

    return jsonify(ok=True, rating=rating)


# ---------------------------------------------------------------------------
# Errors: the API always answers with JSON, never an HTML error page
# ---------------------------------------------------------------------------
@app.errorhandler(ApiError)
def handle_api_error(error: ApiError):
    return jsonify(error=error.message), error.status


@app.errorhandler(HTTPException)
def handle_http_error(error: HTTPException):
    if request.path.startswith("/api/"):
        return jsonify(error=error.description), error.code
    if error.code == 404:
        return send_from_directory(PUBLIC_DIR, "404.html"), 404
    return error


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    print(f"\n  LeetCode Log running at http://localhost:{port}\n")
    app.run(debug=True, port=port)
