## Idea

Walk the array once and remember every number I have already seen in a hash map
(`value -> index`). For each number, the partner I need is `target - num`; if it is
already in the map, I am done.

## Complexity

- **Time:** O(n), one pass with O(1) lookups.
- **Space:** O(n) for the map.

## Observations

- Check the map **before** inserting the current number, so an element is never paired
  with itself.
- The brute-force O(n²) double loop also passes, but the hash map is the pattern to remember.
- If the array were sorted, two pointers would work in O(1) extra space.
