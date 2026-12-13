"""
reset_problems.py — remove EVERY problem, so the LeetCode sync can rebuild the
list from your real submissions. Your goal (in problems.json) is kept.

    python3 scripts/reset_problems.py

Then on GitHub: Actions → Sync LeetCode → Run workflow.

Careful: notes, code and ratings you wrote are deleted too (they're still in
git history, so `git log` / `git checkout <commit> -- data` can bring them back).
"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "data" / "problems.json"
FOLDER = ROOT / "data" / "problems"

index = json.loads(INDEX.read_text(encoding="utf-8"))
count = len(index["problems"])
answer = input(f"Delete all {count} problems and their notes/code? Type yes: ")
if answer.strip().lower() != "yes":
    print("Cancelled. Nothing changed.")
    sys.exit(0)

for problem in index["problems"]:
    shutil.rmtree(FOLDER / problem["id"], ignore_errors=True)
index["problems"] = []
INDEX.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Removed {count} problems. Now push, then run the 'Sync LeetCode' workflow.")
