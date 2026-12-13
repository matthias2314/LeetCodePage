## Idea

It is grade-school addition. Because the digits are already reversed, I can add from the
head of both lists and carry to the next node.

## Complexity

- **Time:** O(max(m, n))
- **Space:** O(max(m, n)) for the output list.

## Observations

- A **dummy head** removes the special case for the first node.
- Keep looping while `carry` is non-zero: `5 + 5` must produce `0 -> 1`.
- `divmod(total, 10)` returns the carry and the digit in one step.
