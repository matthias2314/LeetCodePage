## Status

Attempted. I understand the merge approach (O(m + n)) but the binary-search partition still
needs another pass.

## Idea

Binary search on **how many elements** the left half takes from the shorter array. A
partition is valid when every element on the left is <= every element on the right.

## To review

- Why searching the *shorter* array keeps `j` in range.
- The `±inf` sentinels for empty sides.
