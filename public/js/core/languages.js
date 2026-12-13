/**
 * languages.js — every language LeetCode accepts.
 * key   = file name on disk (data/problems/<id>/solutions/<key>.md)
 *         and the Markdown fence (```c), which highlight.js uses for colours.
 * label = what the tabs show.
 * Keep in sync with LANGUAGES in app.py. The order here is the tab order.
 */
export const LANGUAGES = {
  c: "C",
  cpp: "C++",
  java: "Java",
  python: "Python",
  csharp: "C#",
  javascript: "JavaScript",
  typescript: "TypeScript",
  php: "PHP",
  swift: "Swift",
  kotlin: "Kotlin",
  dart: "Dart",
  go: "Go",
  ruby: "Ruby",
  scala: "Scala",
  rust: "Rust",
  racket: "Racket",
  erlang: "Erlang",
  elixir: "Elixir",
  // Shell, database and pandas problems use these:
  bash: "Bash",
  mysql: "MySQL",
  mssql: "MS SQL Server",
  oraclesql: "Oracle",
  postgresql: "PostgreSQL",
  pandas: "Pandas",
};

/** The language a solution opens in when none is chosen. */
export const DEFAULT_LANGUAGE = "c";

export function languageLabel(key) {
  return LANGUAGES[key] ?? key;
}
