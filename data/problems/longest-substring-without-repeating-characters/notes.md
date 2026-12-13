## Idea

Sliding window `[left, right]` that never contains a duplicate. When `s[right]` was already
seen **inside** the window, jump `left` to one past its previous position.

## Complexity

- **Time:** O(n)
- **Space:** O(k), where k is the alphabet size.

## Observations

- The check `last_seen[ch] >= left` matters: an old occurrence outside the window must not
  move `left` backwards.
- This is the template for many "longest window with property X" problems.
