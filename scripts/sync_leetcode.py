"""
sync_leetcode.py — add the problems you solved on LeetCode to data/problems.json.

Runs every day in a GitHub Action (.github/workflows/sync-leetcode.yml), and
you can also run it yourself:

    LEETCODE_USERNAME=your-name python scripts/sync_leetcode.py

How it works
------------
LeetCode has a GraphQL API (https://leetcode.com/graphql). Without logging in,
it tells anyone the LAST 20 problems a public profile got "Accepted" on. Run
daily, that catches everything (nobody solves 20+ problems in a day).
For each NEW problem we ask for its number, difficulty and tags, then add it.

It also records every LANGUAGE you got accepted in ("solvedLanguages"), so
solving a problem again in Python adds Python to it.

What it can't see without your login: your code, runtime and memory. Those
stay for you to fill in on the site. (No password or cookie is used here.)

Only the Python standard library is used: nothing to install.
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
INDEX_FILE = ROOT / "data" / "problems.json"
PROBLEMS_DIR = ROOT / "data" / "problems"
GRAPHQL = "https://leetcode.com/graphql"
TIMEZONE = ZoneInfo(os.environ.get("TIMEZONE", "America/Santiago"))  # dates in YOUR day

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


def graphql(query: str, variables: dict) -> dict:
    """POST a GraphQL query and return its "data" part."""
    body = json.dumps({"query": query, "variables": variables}).encode()
    request = urllib.request.Request(
        GRAPHQL,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Referer": "https://leetcode.com/",
            "User-Agent": "Mozilla/5.0 (LeetCodeLog sync)",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.load(response)
    if payload.get("errors"):
        raise RuntimeError(f"LeetCode answered with an error: {payload['errors']}")
    return payload["data"]


def main() -> int:
    username = os.environ.get("LEETCODE_USERNAME", "").strip()
    if not username:
        print("Set LEETCODE_USERNAME (in GitHub: Settings → Secrets and variables → Actions → Variables).")
        return 1

    index = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    problems = index["problems"]
    by_id = {p["id"]: p for p in problems}
    by_number = {p["number"]: p for p in problems}

    recent = graphql(RECENT_QUERY, {"username": username, "limit": 20})["recentAcSubmissionList"]
    if recent is None:
        print(f"LeetCode user '{username}' not found (or the profile is private).")
        return 1
    print(f"{len(recent)} recent accepted submissions for {username}")

    added, updated = [], []

    # Problems from before this feature: their main language counts as solved
    for problem in problems:
        if "solvedLanguages" not in problem and problem.get("status") == "solved":
            problem["solvedLanguages"] = [problem["language"]] if problem.get("language") else []
            updated.append(f"{problem['id']}: languages recorded")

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
                updated.append(f"{slug} is now solved")
            languages = existing.setdefault("solvedLanguages", [])
            if language not in languages:               # solved again in a NEW language
                languages.append(language)
                updated.append(f"{slug}: + {language}")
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
            "languages": [],           # languages that have CODE here (none yet)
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
        added.append(f"{number}. {problem['title']}")

    if not added and not updated:
        print("Nothing new.")
        return 0

    problems.sort(key=lambda p: p["number"])
    INDEX_FILE.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for line in added:
        print(f"  + {line}")
    for line in updated:
        print(f"  ✓ {line}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
