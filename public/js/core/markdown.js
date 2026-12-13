/**
 * markdown.js — turn a Markdown string into safe, highlighted HTML.
 *
 * Pipeline:
 *   Markdown text --marked--> HTML string --DOMPurify--> safe HTML string
 *   --> inserted into the page --highlight.js--> coloured code blocks
 *
 * The three libraries live in /vendor as ES modules (no CDN needed, works offline).
 */
import { marked } from "../../vendor/marked/marked.esm.js";
import DOMPurify from "../../vendor/dompurify/purify.es.mjs";
import hljs from "../../vendor/highlight/highlight.min.js";
import { el, icon } from "./dom.js";

marked.setOptions({ gfm: true, breaks: false }); // GitHub-flavoured Markdown (tables, etc.)

/**
 * Render `markdown` into `container`, replacing what was there.
 * @param {HTMLElement} container usually a <div class="prose">
 * @param {string} markdown
 * @param {{ emptyText?: string }} options
 */
export function renderMarkdown(container, markdown, { emptyText = "Nothing here yet." } = {}) {
  if (!markdown?.trim()) {
    container.replaceChildren(el("p", { class: "muted" }, emptyText));
    return;
  }

  // marked does NOT sanitize. DOMPurify removes <script>, onerror=..., javascript: links…
  const unsafeHtml = marked.parse(markdown);
  container.innerHTML = DOMPurify.sanitize(unsafeHtml);

  // Links in notes open in a new tab
  for (const link of container.querySelectorAll("a[href^='http']")) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }

  for (const pre of container.querySelectorAll("pre")) {
    enhanceCodeBlock(pre);
  }
}

/** Wrap a <pre> in a card with a header (language + copy button) and highlight it. */
function enhanceCodeBlock(pre) {
  const code = pre.querySelector("code") ?? pre;
  const language = [...code.classList]
    .find((c) => c.startsWith("language-"))
    ?.replace("language-", "");

  if (language && hljs.getLanguage(language)) {
    hljs.highlightElement(code); // adds <span class="hljs-keyword"> etc.
  }

  const copyButton = el(
    "button",
    { class: "btn btn-ghost btn-icon btn-sm", type: "button", "aria-label": "Copy code" },
    icon("copy", "icon icon-sm"),
  );
  copyButton.addEventListener("click", () => copyToClipboard(code.textContent, copyButton));

  const wrapper = el(
    "div",
    { class: "code-block" },
    el("div", { class: "code-block-header" }, el("span", {}, language ?? "text"), copyButton),
  );
  pre.replaceWith(wrapper);
  wrapper.append(pre);
}

async function copyToClipboard(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.replaceChildren(icon("check", "icon icon-sm"));
    button.setAttribute("aria-label", "Copied");
    setTimeout(() => {
      button.replaceChildren(icon("copy", "icon icon-sm"));
      button.setAttribute("aria-label", "Copy code");
    }, 1500);
  } catch {
    /* Clipboard needs https or localhost; silently ignore elsewhere */
  }
}

/** First non-heading line of a Markdown file, as plain text (for previews). */
export function markdownExcerpt(markdown, maxLength = 110) {
  const line = markdown
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("#") && !l.startsWith("```"));
  if (!line) return "";
  const text = line.replace(/[*_`>#-]/g, "").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}
