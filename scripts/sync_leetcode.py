"""
sync_leetcode.py — add the problems you solved on LeetCode to data/problems.json.

Runs every day in a GitHub Action (.github/workflows/sync-leetcode.yml), and
you can also run it yourself:

    LEETCODE_USERNAME=your-name python scripts/sync_leetcode.py

How it works
------------
LeetCode has a GraphQL API (https://leetcode.com/graphql).

Part 1 (public, always runs): without logging in, LeetCode tells anyone the
LAST 20 problems a public profile got "Accepted" on. Run daily, that catches
everything (nobody solves 20+ problems in a day). For each NEW problem we ask
for its number, difficulty and tags, then add it. It also records every
LANGUAGE you got accepted in ("solvedLanguages").

Part 2 (logged in, only if LEETCODE_SESSION is set): for every problem, read
ALL your accepted submissions and keep, per language:
  - the best runtime (with its "beats %") and the CODE of that submission,
    saved to data/problems/<id>/solutions/<lang>.md
  - the best memory (with its "beats %")
Ties go to the newest submission. The results live in problem["stats"][lang].
If the cookie is missing, expired or blocked, part 2 is skipped with a warning
and part 1 still works.

LEETCODE_SESSION comes from a GitHub secret. It is only sent to leetcode.com
and never printed.

Only the Python standard library is used: nothing to install.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import string
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
INDEX_FILE = ROOT / "data" / "problems.json"
PROBLEMS_DIR = ROOT / "data" / "problems"
GRAPHQL = "https://leetcode.com/graphql/"
TIMEZONE = ZoneInfo(os.environ.get("TIMEZONE", "America/Santiago"))  # dates in YOUR day
BROWSER_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)

# LeetCode's language names → the keys used by this site (public/js/core/languages.js)
LANG_MAP = {
    "c": "c", "cpp": "cpp", "java": "java", "python": "python", "python3": "python",
    "csharp": "csharp", "javascript": "javascript", "typescript": "typescript",
    "php": "php", "swift": "swift", "kotlin": "kotlin", "dart": "dart",
    "golang": "go", "ruby": "ruby", "scala": "scala", "rust": "rust",
    "racket": "racket", "erlang": "erlang", "elixir": "elixir",
    "bash": "bash", "mysql": "mysql", "mssql": "mssql", "oraclesql": "oraclesql",
    "postgresql": "postgresql", "pythondata": "pandas",
}
# The site's languages, in the order the site shows them (same as app.py LANGUAGES)
SITE_LANGUAGES = [
    "c", "cpp", "java", "python", "csharp", "javascript", "typescript", "php",
    "swift", "kotlin", "dart", "go", "ruby", "scala", "rust", "racket", "erlang",
    "elixir", "bash", "mysql", "mssql", "oraclesql", "postgresql", "pandas",
]
# Word used after ``` so the site colors the code (highlight.js names)
FENCE_NAME = {"csharp": "csharp", "pandas": "python", "mysql": "sql", "mssql": "sql",
              "oraclesql": "sql", "postgresql": "sql", "racket": "scheme"}

RECENT_QUERY = """
query recent($username: String!, $limit: Int!) {
  recentAcSubmissionList(username: $username, limit: $limit) {
    title
    titleSlug
    timestamp
    lang
  }
}"""

QUESTION_QUERY = """
query question($titleSlug: String!) {
  question(titleSlug: $titleSlug) {
    questionFrontendId
    title
    titleSlug
    difficulty
    topicTags { name }
  }
}"""

# --- logged-in queries -------------------------------------------------------
STATUS_QUERY = """
query { userStatus { isSignedIn username } }"""

SUBMISSIONS_QUERY = """
query submissions($offset: Int!, $limit: Int!, $lastKey: String, $questionSlug: String!) {
  submissionList(offset: $offset, limit: $limit, lastKey: $lastKey, questionSlug: $questionSlug) {
    lastKey
    hasNext
    submissions { id statusDisplay lang runtime memory timestamp }
  }
}"""

DETAILS_QUERY = """
query details($submissionId: Int!) {
  submissionDetails(submissionId: $submissionId) {
    runtimeDisplay
    runtimePercentile
    memoryDisplay
    memoryPercentile
    code
  }
}"""


class AuthProblem(Exception):
    """The cookie didn't work (expired, wrong, or LeetCode blocked the request)."""


def graphql(query: str, variables: dict, cookie: dict | None = None) -> dict:
    """POST a GraphQL query and return its "data" part."""
    headers = {
        "Content-Type": "application/json",
        "Referer": "https://leetcode.com/",
        "User-Agent": "Mozilla/5.0 (LeetCodeLog sync)",
    }
    if cookie:
        headers.update({
            "User-Agent": BROWSER_UA,
            "Origin": "https://leetcode.com",
            "Cookie": f"LEETCODE_SESSION={cookie['session']}; csrftoken={cookie['csrf']}",
            "x-csrftoken": cookie["csrf"],
        })
    body = json.dumps({"query": query, "variables": variables}).encode()
    request = urllib.request.Request(GRAPHQL, data=body, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = json.load(response)
    except urllib.error.HTTPError as error:
        if cookie and error.code in (401, 403, 429):
            raise AuthProblem(f"LeetCode answered HTTP {error.code}") from None
        raise
    if payload.get("errors"):
        raise RuntimeError(f"LeetCode answered with an error: {payload['errors']}")
    return payload["data"]


def warn(message: str) -> None:
    """A yellow warning in the GitHub Actions summary (plain text elsewhere)."""
    print(f"::warning::{message}" if os.environ.get("GITHUB_ACTIONS") else f"WARNING: {message}")


def parse_number(text: str | None) -> float | None:
    """'52 ms' → 52.0, '17.8 MB' → 17.8, 'N/A' → None."""
    match = re.search(r"[\d.]+", text or "")
    return float(match.group()) if match else None


def round_percent(value) -> float | None:
    return None if value is None else round(float(value), 1)


def code_markdown(lang: str, code: str) -> str:
    fence = "~~~~" if "```" in code else "```"
    return f"{fence}{FENCE_NAME.get(lang, lang)}\n{code.rstrip()}\n{fence}\n"


def files_with_code(problem_id: str) -> list[str]:
    """Languages that have a non-empty solutions/<lang>.md (site order)."""
    folder = PROBLEMS_DIR / problem_id / "solutions"
    found = {
        path.stem for path in folder.glob("*.md")
        if path.stem in SITE_LANGUAGES and path.read_text(encoding="utf-8").strip()
    } if folder.is_dir() else set()
    return [lang for lang in SITE_LANGUAGES if lang in found]


# ---------------------------------------------------------------------------
# Part 1: public — new problems and languages
# ---------------------------------------------------------------------------
def sync_public(username: str, problems: list, log: list) -> bool:
    by_id = {p["id"]: p for p in problems}
    by_number = {p["number"]: p for p in problems}

    recent = graphql(RECENT_QUERY, {"username": username, "limit": 20})["recentAcSubmissionList"]
    if recent is None:
        print(f"LeetCode user '{username}' not found (or the profile is private).")
        return False
    print(f"{len(recent)} recent accepted submissions for {username}")

    # Problems from before this feature: their main language counts as solved
    for problem in problems:
        if "solvedLanguages" not in problem and problem.get("status") == "solved":
            problem["solvedLanguages"] = [problem["language"]] if problem.get("language") else []
            log.append(f"✓ {problem['id']}: languages recorded")

    # Oldest first, so if you solved a problem twice we keep the FIRST date
    for submission in sorted(recent, key=lambda s: int(s["timestamp"])):
        slug = submission["titleSlug"]
        solved_on = datetime.fromtimestamp(int(submission["timestamp"]), TIMEZONE).date().isoformat()
        # Unknown names are kept as LeetCode wrote them (the site shows them as-is)
        language = LANG_MAP.get(submission["lang"], submission["lang"])

        existing = by_id.get(slug)
        if existing:
            if existing.get("status") != "solved":      # you'd marked it "attempted"
                existing["status"] = "solved"
                existing["solvedAt"] = solved_on
                log.append(f"✓ {slug} is now solved")
            languages = existing.setdefault("solvedLanguages", [])
            if language not in languages:               # solved again in a NEW language
                languages.append(language)
                log.append(f"✓ {slug}: + {language}")
            continue

        question = graphql(QUESTION_QUERY, {"titleSlug": slug})["question"]
        time.sleep(0.5)  # be polite to LeetCode's API
        number = int(question["questionFrontendId"])
        if number in by_number:  # same problem logged under another id
            continue

        problem = {
            "id": slug,
            "number": number,
            "title": question["title"],
            "difficulty": question["difficulty"],
            "tags": [t["name"] for t in question["topicTags"]][:10],
            "status": "solved",
            "myRating": None,          # you rate it later on the site
            "language": language,
            "runtime": "",
            "memory": "",
            "beats": None,
            "solvedAt": solved_on,
            "url": f"https://leetcode.com/problems/{slug}/",
            "solvedLanguages": [language],  # languages accepted on LeetCode
            "languages": [],           # languages that have CODE here
            "hasNotes": False,
            "notesUpdatedAt": None,
            "syncedFromLeetCode": True,
        }
        folder = PROBLEMS_DIR / slug
        folder.mkdir(parents=True, exist_ok=True)
        # We link to the statement instead of copying it (it's LeetCode's text)
        (folder / "description.md").write_text(
            f"Read the full statement on [LeetCode]({problem['url']}).\n", encoding="utf-8"
        )
        (folder / "notes.md").write_text("", encoding="utf-8")

        problems.append(problem)
        by_id[slug] = by_number[number] = problem
        log.append(f"+ {number}. {problem['title']}")
    return True


# ---------------------------------------------------------------------------
# Part 2: logged in — best runtime / memory / code per language
# ---------------------------------------------------------------------------
def accepted_submissions(slug: str, cookie: dict) -> list[dict]:
    """Every accepted submission of one problem (all pages)."""
    found, offset, last_key = [], 0, None
    while True:
        data = graphql(SUBMISSIONS_QUERY, {
            "offset": offset, "limit": 20, "lastKey": last_key, "questionSlug": slug,
        }, cookie)["submissionList"]
        time.sleep(0.4)
        if data is None:
            raise AuthProblem("LeetCode didn't return the submission list (not logged in?)")
        page = data.get("submissions") or []
        found += [s for s in page if s.get("statusDisplay") == "Accepted"]
        if not data.get("hasNext") or not page:
            return found
        offset += len(page)
        last_key = data.get("lastKey")


def best(submissions: list[dict], field: str) -> dict | None:
    """Lowest value of `field`; on a tie the NEWEST submission wins."""
    scored = [(parse_number(s.get(field)), s) for s in submissions]
    scored = [(value, s) for value, s in scored if value is not None]
    if not scored:
        return None
    return min(scored, key=lambda pair: (pair[0], -int(pair[1]["timestamp"])))[1]


def sync_stats(problem: dict, cookie: dict, details_cache: dict, log: list) -> None:
    by_lang: dict[str, list] = {}
    for submission in accepted_submissions(problem["id"], cookie):
        lang = LANG_MAP.get(submission["lang"], submission["lang"])
        by_lang.setdefault(lang, []).append(submission)

    def details(submission_id: str) -> dict:
        if submission_id not in details_cache:
            details_cache[submission_id] = graphql(
                DETAILS_QUERY, {"submissionId": int(submission_id)}, cookie
            )["submissionDetails"] or {}
            time.sleep(0.4)
        return details_cache[submission_id]

    stats = problem.setdefault("stats", {})
    solved = problem.setdefault("solvedLanguages", [])
    for lang, submissions in by_lang.items():
        if lang not in solved:
            solved.append(lang)
            log.append(f"✓ {problem['id']}: + {lang}")
        fast, small = best(submissions, "runtime"), best(submissions, "memory")
        old = stats.get(lang, {})
        new = dict(old)

        code_file = PROBLEMS_DIR / problem["id"] / "solutions" / f"{lang}.md"
        if fast and (str(fast["id"]) != old.get("runtimeSubmission") or not code_file.exists()):
            info = details(str(fast["id"]))
            new.update({
                "runtime": info.get("runtimeDisplay") or fast["runtime"],
                "runtimeBeats": round_percent(info.get("runtimePercentile")),
                "runtimeSubmission": str(fast["id"]),
            })
            if info.get("code") and lang in SITE_LANGUAGES:
                code_file.parent.mkdir(parents=True, exist_ok=True)
                code_file.write_text(code_markdown(lang, info["code"]), encoding="utf-8")
        if small and str(small["id"]) != old.get("memorySubmission"):
            info = details(str(small["id"]))
            new.update({
                "memory": info.get("memoryDisplay") or small["memory"],
                "memoryBeats": round_percent(info.get("memoryPercentile")),
                "memorySubmission": str(small["id"]),
            })
        if new != old:
            stats[lang] = new
            log.append(f"✓ {problem['id']} [{lang}]: {new.get('runtime')} · {new.get('memory')}")

    if not stats:
        problem.pop("stats", None)
    problem["languages"] = files_with_code(problem["id"])


def sync_logged_in(username: str, problems: list, log: list) -> str:
    """Returns how the cookie did: "ok", "expired", "blocked", "unreachable" or "none"."""
    session = os.environ.get("LEETCODE_SESSION", "").strip()
    if not session:
        print("No LEETCODE_SESSION secret: skipping runtime, memory and code.")
        return "none"
    # Any matching csrftoken cookie + header pair works for reading.
    csrf = os.environ.get("LEETCODE_CSRFTOKEN", "").strip() or "".join(
        secrets.choice(string.ascii_letters + string.digits) for _ in range(32)
    )
    cookie = {"session": session, "csrf": csrf}

    try:
        status = graphql(STATUS_QUERY, {}, cookie)["userStatus"]
        if not status or not status.get("isSignedIn"):
            warn("Runtime/memory/code skipped: the cookie is not logged in (expired, or you "
                 "logged out). Paste a fresh LEETCODE_SESSION into the repo's secrets.")
            return "expired"
        if username and status.get("username", "").lower() != username.lower():
            warn(f"The cookie belongs to '{status.get('username')}', not '{username}'.")
        print(f"Logged in as {status.get('username')}: reading runtimes, memory and code")

        details_cache: dict = {}
        for problem in problems:
            if problem.get("status") == "solved":
                sync_stats(problem, cookie, details_cache, log)
        return "ok"
    except AuthProblem as error:
        warn(f"Runtime/memory/code skipped: {error}. "
             "If this keeps happening, paste a fresh LEETCODE_SESSION into the repo's secrets.")
        return "blocked"
    except (urllib.error.URLError, TimeoutError) as error:
        warn(f"Runtime/memory/code skipped: couldn't reach LeetCode ({error}). Will retry next run.")
        return "unreachable"


def report_cookie(state: str) -> None:
    """Tell the workflow how the cookie did (it opens/closes the alert issue)."""
    output = os.environ.get("GITHUB_OUTPUT")
    if output:
        with open(output, "a", encoding="utf-8") as file:
            file.write(f"cookie={state}\n")


def main() -> int:
    username = os.environ.get("LEETCODE_USERNAME", "").strip()
    if not username:
        print("Set LEETCODE_USERNAME (in GitHub: Settings → Secrets and variables → Actions → Variables).")
        return 1

    index = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    before = json.dumps(index, sort_keys=True)
    problems = index["problems"]
    log: list[str] = []

    if not sync_public(username, problems, log):
        return 1
    report_cookie(sync_logged_in(username, problems, log))

    if json.dumps(index, sort_keys=True) == before:
        print("Nothing new.")
        return 0

    problems.sort(key=lambda p: p["number"])
    INDEX_FILE.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for line in log:
        print(f"  {line}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
