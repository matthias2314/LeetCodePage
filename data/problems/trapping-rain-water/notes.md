## Idea

Water above bar `i` is `min(max_left, max_right) - height[i]`. Two pointers let me know
which side is the limiting one without precomputing both arrays.

## Complexity

- **Time:** O(n)
- **Space:** O(1). The prefix-max version uses O(n).

## Observations

- Solved it first with two prefix arrays, then optimised. Both are worth knowing.
