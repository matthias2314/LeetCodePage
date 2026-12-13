/**
 * signin.js — the 🔒 button in the rail and its dialog (online version only).
 *
 * Signing in = pasting a GitHub fine-grained token that can write to THIS repo.
 * github.js checks the token with GitHub before keeping it. It's stored only
 * in this browser (localStorage), so you sign in once per device.
 * Visitors who aren't signed in see the site read-only.
 */
import { MODE } from "../core/api.js";
import { getToken, signIn, signOut } from "../core/github.js";
import { el, icon } from "../core/dom.js";
import { GITHUB } from "../config.js";

const NAME_KEY = "github-user";

export function initSignIn() {
  if (MODE !== "github") return; // on your Mac (python app.py) there's nothing to sign in to

  const signedIn = Boolean(getToken());
  const button = el(
    "button",
    {
      class: "rail-link rail-signin",
      type: "button",
      "data-label": signedIn ? "Signed in · editing on" : "Sign in to edit",
      "aria-label": signedIn ? "Account: signed in" : "Sign in to edit",
      "data-signed-in": String(signedIn),
    },
    icon(signedIn ? "unlock" : "lock"),
  );
  document.querySelector("[data-theme-toggle]")?.before(button);

  const dialog = buildDialog();
  document.body.append(dialog);
  button.addEventListener("click", () => dialog.showModal());
}

function buildDialog() {
  const dialog = el("dialog", { class: "dialog dialog-sm", "aria-labelledby": "signin-title" });
  const close = () => dialog.close();
  const header = el(
    "header",
    { class: "dialog-header" },
    el("h2", { id: "signin-title" }, getToken() ? "Editing is on" : "Sign in to edit"),
    el("button", { class: "btn btn-ghost btn-icon", type: "button", onclick: close }, icon("close"),
      el("span", { class: "visually-hidden" }, "Close")),
  );

  // ---- Already signed in: show who, and a sign-out button -------------------
  if (getToken()) {
    let name = "you";
    try { name = localStorage.getItem(NAME_KEY) || name; } catch {}
    dialog.append(
      el("div", { class: "dialog-form" },
        header,
        el("div", { class: "dialog-body" },
          el("p", {}, "Signed in as ", el("strong", {}, name), ". Your edits are saved as commits to ",
            el("code", {}, `${GITHUB.owner}/${GITHUB.repo}`), "."),
          el("p", { class: "muted" }, "The public site updates about a minute after each save. You see your changes right away."),
        ),
        el("footer", { class: "dialog-footer" },
          el("button", { class: "btn btn-secondary", type: "button", onclick: () => { signOut(); location.reload(); } },
            "Sign out on this device"),
        ),
      ),
    );
    return dialog;
  }

  // ---- Signed out: paste a token ------------------------------------------
  const error = el("p", { class: "form-error", role: "alert", hidden: true });
  const input = el("input", {
    class: "input", type: "password", name: "token", required: true, autocomplete: "off",
    spellcheck: "false", placeholder: "github_pat_…",
  });
  const submit = el("button", { class: "btn btn-primary", type: "submit" }, "Sign in");

  const form = el("form", { class: "dialog-form" },
    header,
    el("div", { class: "dialog-body" },
      el("p", {}, "Only the owner of this site can edit it. Paste your GitHub token to turn editing on in this browser."),
      el("ol", { class: "signin-steps" },
        el("li", {}, el("a", { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener" },
          "Create a fine-grained token"), " on GitHub."),
        el("li", {}, "Repository access: ", el("strong", {}, "Only select repositories"), " → ", el("code", {}, GITHUB.repo), "."),
        el("li", {}, "Permissions: ", el("strong", {}, "Contents → Read and write"), ". Nothing else."),
        el("li", {}, "Copy the token and paste it here."),
      ),
      el("label", { class: "field" }, el("span", { class: "field-label" }, "Token"), input),
      error,
      el("p", { class: "field-hint" }, "It's stored only in this browser. Never share it: it can change your repo."),
    ),
    el("footer", { class: "dialog-footer" }, submit),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    submit.textContent = "Checking…";
    try {
      const name = await signIn(input.value);
      try { localStorage.setItem(NAME_KEY, name); } catch {}
      location.reload(); // simplest way to show every edit button
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      submit.disabled = false;
      submit.textContent = "Sign in";
    }
  });

  dialog.append(form);
  return dialog;
}
