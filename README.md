# LeetCode Log

A personal website that logs my LeetCode practice. Each problem has a description,
a solution and notes, all written in Markdown. The site shows a difficulty rating,
filters by tag and difficulty, and draws statistics.

This folder is the **reference version**. It is built to show how a small,
professional, framework-free website is organised. It uses plain HTML, CSS and
JavaScript, with a small Python (Flask) server.

---

## Run it

```bash
cd LeetCodePage
python3 -m venv .venv            # once: create an isolated Python environment
source .venv/bin/activate        # every time: activate it (Windows: .venv\Scripts\activate)
pip install -r requirements.txt  # once: install Flask
python app.py                    # start the server
```

Then open **http://localhost:8000**.

> Why not just double-click `index.html`? A page opened as `file://` can't use
> `fetch()` to load data (the browser blocks it), and the browser can't write files.
> The Flask server serves the pages **and** reads and writes `data/`.
>
> Why port 8000 and not Flask's usual 5000? On macOS, port 5000 is taken by AirPlay Receiver.

---

## Folder structure

```
LeetCodePage/
├── app.py                 Flask server: serves /public and the JSON API
├── requirements.txt       Python dependencies (pip install -r ...)
├── README.md
│
├── data/                  YOUR CONTENT: never served directly, only through the API
│   ├── problems.json      the index: one record per problem (+ the goal)
│   └── problems/
│       └── two-sum/
│           ├── description.md
│           ├── solution.md
│           └── notes.md
│
└── public/                EVERYTHING THE BROWSER DOWNLOADS
    ├── index.html                         Home
    ├── problems.html                      Problems table
    ├── problems-detail-description.html   ┐
    ├── problems-detail-solution.html      ├ one problem, 3 tabs (?id=two-sum)
    ├── problems-detail-notes.html         ┘
    ├── notes.html                         All notes
    ├── statistics.html                    Charts
    ├── 404.html
    │
    ├── css/
    │   ├── tokens.css        design tokens: colours, fonts, spacing (+ dark theme)
    │   ├── base.css          reset + element defaults (body, h1, a…)
    │   ├── layout.css        app shell: sidebar, main area, mobile drawer
    │   ├── components.css    reusable pieces: card, button, badge, table, dialog…
    │   └── pages/            styles that only one page uses
    │       ├── home.css
    │       ├── problems.css
    │       ├── problem-detail.css
    │       ├── notes.css
    │       └── statistics.css
    │
    ├── js/
    │   ├── core/             shared logic, no page-specific code
    │   │   ├── api.js        the ONLY place that calls fetch()
    │   │   ├── app.js        initApp(): theme toggle + mobile menu, used by every page
    │   │   ├── dom.js        $(), el(), icon() helpers
    │   │   ├── format.js     dates, greetings, counting (pure functions)
    │   │   ├── markdown.js   Markdown → safe HTML + syntax highlighting
    │   │   ├── theme.js      dark mode
    │   │   └── toast.js      small pop-up messages
    │   ├── components/       functions that build a piece of UI
    │   │   ├── problem-ui.js badge, rating bars, status, tags
    │   │   └── charts.js     hand-made SVG charts
    │   └── pages/            ONE entry script per HTML page
    │       ├── home.js
    │       ├── problems.js
    │       ├── problem-detail.js   (shared by the 3 detail pages)
    │       ├── notes.js
    │       ├── statistics.js
    │       └── not-found.js
    │
    ├── assets/
    │   ├── images/           mount-fuji.png (+ .webp, 15× smaller, used first)
    │   └── icons/            sprite.svg (all icons in one file), favicon.svg
    │
    └── vendor/               third-party code, copied in (works offline)
        ├── marked/           Markdown parser
        ├── dompurify/        removes dangerous HTML
        └── highlight/        syntax highlighting
```

### Why it's organised like this

**`public/` vs `data/`.** This is the most important split. The server only serves
what is inside `public/`. Your Markdown and JSON live outside it and can only be
reached through the API, which validates every request. A request for
`/../app.py` gets nothing.

**HTML pages stay at the root of `public/`, not in a `pages/` folder.** Each HTML
file *is* a URL (`/problems.html`). With only 8 pages, a flat root keeps the URLs
short, and every page links `css/…` and `js/…` the same way, with no `../`. Put them
in folders only once there are many, and group them by URL section, e.g. `blog/`.

**CSS goes from general to specific.** Each page loads files in this order:
`tokens → base → layout → components → pages/<page>`. That's the cascade working
for you: later, more specific files override earlier ones. Shared files are cached
by the browser, so they're downloaded once for the whole site.

**JS is split by role, not by size.** `core/` knows nothing about any page,
`components/` builds pieces of UI, and `pages/` wires everything together for one
HTML file. Dependencies only point "down": pages → components → core. Core never
imports a page.

**ES modules** (`<script type="module">`, `import`/`export`) give every file its
own scope, like Python modules. There are no globals leaking between files, and
dependencies are explicit at the top of each file.

---

## API

| Method | URL                                        | Does                                 |
| ------ | ------------------------------------------ | ------------------------------------ |
| GET    | `/api/problems`                            | list of all problems + goal          |
| GET    | `/api/problems/<id>`                       | one problem + its three `.md` files  |
| POST   | `/api/problems`                            | create a problem (folder + files)    |
| PUT    | `/api/problems/<id>/content/<section>`     | overwrite description/solution/notes |

Try them in the terminal while the server runs:

```bash
curl http://localhost:8000/api/problems
curl http://localhost:8000/api/problems/two-sum
```

---

## Adding a problem

Use the **Add problem** button on the Problems page. It creates
`data/problems/<id>/` with the three Markdown files and adds an entry to
`problems.json`. You can also add one by hand: create the folder and files,
then add a record to `problems.json` with the same `id`.

The **Edit** button on a detail page edits that tab's Markdown file in place.
Press ⌘S / Ctrl+S to save.

---

## Concepts to look for in the code

| Where                         | Concept                                                     |
| ----------------------------- | ----------------------------------------------------------- |
| `css/tokens.css`              | CSS custom properties; theming by redefining them           |
| `css/components.css` §4       | one variable (`--level`) driving several components         |
| `css/pages/problems.css`      | the stretched-link trick (whole row clickable, no JS)       |
| `css/pages/notes.css`         | `min-height: 0` so a flex child can scroll                  |
| `css/pages/home.css`          | `mask-image` to fade the painting into the page             |
| `js/pages/problems.js`        | state → render() pattern, event delegation, URL state       |
| `js/core/api.js`              | `async`/`await`, why `fetch` doesn't throw on 404           |
| `js/core/dom.js`              | why `textContent` instead of `innerHTML`                    |
| `js/core/markdown.js`         | sanitising untrusted HTML                                   |
| `js/components/charts.js`     | SVG coordinates, `viewBox`, scales                          |
| `problems.html` `<template>`  | cloning HTML templates from JS                              |
| `problems.html` `<dialog>`    | native modal: focus trap and Esc for free                   |
| `app.py`                      | routes, validation, path-traversal defence, atomic writes   |

## Solutions in several languages

Each problem can have one solution per language. They live in
`data/problems/<id>/solutions/<language>.md` (for example `solutions/c.md`).

- On the **Solution** tab, the row of tabs shows every language you've written.
  C opens first when it exists.
- **+ Add language** lists every language LeetCode accepts. Pick one, write
  the code, then Save.
- Saving a solution **empty** removes that language.
- Older problems with a single `solution.md` still work: that file is shown
  under the problem's `language`, and moves to `solutions/` the first time you
  save it.

The language list is in two places that must match: `LANGUAGES` in `app.py`
and `public/js/core/languages.js`.

## Online version (GitHub Pages) — only you can edit

The site also runs online, with no computer of yours switched on:

- **Everyone** can read it at `https://matthias2314.github.io/LeetCodePage/`.
- **Only you** can edit. Click 🔒 in the left bar and paste a GitHub token.
  Each save becomes a commit in this repo (`public/js/core/github.js`).
  Without the token the edit buttons are hidden, and GitHub itself refuses writes.
- **Every day** a GitHub Action adds the problems you solved on LeetCode
  (`scripts/sync_leetcode.py`).

On your Mac, `python app.py` still works exactly as before (no sign-in needed).
After editing locally, `git push` and the online site updates.

### One-time setup

1. **Make the repo public:** Settings → General → Danger Zone → Change visibility.
2. **Turn on Pages:** Settings → Pages → Source: **GitHub Actions**.
3. **Tell the sync who you are:** Settings → Secrets and variables → Actions →
   **Variables** tab → New variable: `LEETCODE_USERNAME` = your LeetCode username.
   Your LeetCode profile must be public.
4. **Run it once:** Actions → *Sync LeetCode* → Run workflow. When it finishes,
   *Deploy site* runs and the site is online.
5. **Create your token** (to edit online):
   github.com/settings/personal-access-tokens/new →
   Repository access: *Only select repositories* → `LeetCodePage` →
   Permissions: *Contents: Read and write* → Generate.
   Open the site, click 🔒, paste it. Do this once per device/browser.

### About the token

- It's stored only in that browser (localStorage). "Sign out on this device" deletes it.
- It can only touch this one repo. Give it an expiration date and make a new one when it expires.
- Treat it like a password. If you think it leaked, delete it on GitHub
  (Settings → Developer settings → Personal access tokens) and make a new one.

### What the sync can and can't do

It uses LeetCode's public data (no password or cookie): the last 20 accepted
submissions. For each new problem it saves the number, title, difficulty, tags,
date and language. It can't see your code, runtime or memory; add those on the
site. Problems it adds have no rating yet: rate them when you review them.
