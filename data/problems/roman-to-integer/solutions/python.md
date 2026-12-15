```python
class Solution:
    def romanToInt(self, s: str) -> int:
        roman_map = {"M": 1000, "D": 500, "C": 100, "L": 50, "X": 10, "V": 5, "I": 1}

        sum = 0
        for i in range(len(s)):
            if i + 1 < len(s) and roman_map[s[i]] < roman_map[s[i + 1]]:
                sum -= roman_map[s[i]]
            else:
                sum += roman_map[s[i]]
        return sum
```
