## Idea

Reverse only **half** of the number and compare it with the other half, without converting
to a string.

## Observations

- Negative numbers and numbers ending in `0` (except `0`) can never be palindromes.
- For an odd number of digits, drop the middle digit with `reversed_half // 10`.
