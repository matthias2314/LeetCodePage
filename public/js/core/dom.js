/**
 * dom.js — tiny helpers for creating and finding elements.
 *
 * Why not just use innerHTML = `<div>${title}</div>`?
 * Because if `title` ever contains "<img onerror=...>", innerHTML would run it.
 * Building elements and setting .textContent is always safe: text stays text.
 */

/** document.querySelector, but throws a clear error if the element is missing. */
export function $(selector, root = document) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Element not found: ${selector}`);
  return element;
}

/** document.querySelectorAll, returned as a real Array (so .map/.filter work). */
export function $$(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

/**
 * Create an element in one line.
 *
 *   el("a", { class: "tag", href: "/x" }, "Hello")
 *   el("ul", {}, items.map((i) => el("li", {}, i)))
 *
 * Strings become text nodes (never parsed as HTML). null/false children are skipped.
 */
export function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value == null) continue;
    if (name === "dataset") Object.assign(element.dataset, value);
    else if (name.startsWith("on") && typeof value === "function") {
      element.addEventListener(name.slice(2).toLowerCase(), value);
    } else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat().filter((c) => c != null && c !== false));
  return element;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** An icon from the sprite: <svg class="icon"><use href="...#name"></use></svg> */
export function icon(name, className = "icon") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `assets/icons/sprite.svg#${name}`);
  svg.append(use);
  return svg;
}

/** Create an SVG element (charts). SVG needs createElementNS, not createElement. */
export function svgEl(tag, attributes = {}, ...children) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value != null) element.setAttribute(name, value);
  }
  element.append(...children.flat().filter(Boolean));
  return element;
}

/** Wait until the user stops typing for `delay` ms before running `fn`. */
export function debounce(fn, delay = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
