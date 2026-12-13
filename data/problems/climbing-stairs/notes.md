## Idea

`ways(n) = ways(n - 1) + ways(n - 2)`: the last move was either 1 or 2 steps. That is the
Fibonacci sequence.

## Observations

- My first DP problem. The tuple swap `a, b = b, a + b` keeps it O(1) space.
