## Idea

Pop the last digit with `divmod(x, 10)` and push it onto the result.

## Observations

- Python integers never overflow, so I check the range at the end. In **C** the check has
  to happen *before* `result * 10`, or it is undefined behaviour.
- Handle the sign separately: `-123 % 10` is `7` in Python but `-3` in C.
