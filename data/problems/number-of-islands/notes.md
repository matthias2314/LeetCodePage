## Idea

Scan the grid; every time I find land, count one island and **flood-fill** it (DFS) so it
is not counted again.

## Complexity

- **Time:** O(rows × cols)
- **Space:** O(rows × cols) recursion depth in the worst case.

## Observations

- Mutating the grid replaces a separate `visited` set.
- For huge grids, switch to an explicit stack or BFS to avoid Python's recursion limit.
