## Idea

Classic **stack**: push openers, and every closer must match the most recent opener.

## Observations

- Return `not stack` at the end: leftover openers like `"(("` mean invalid.
- Same structure as matching `{}` in C or `begin`/`end` in LaTeX.
