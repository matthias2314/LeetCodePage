```python
class Solution:
    def reverse(self, x: int) -> int:
        sign = -1 if x < 0 else 1
        x = abs(x)
        result = 0
        while x:
            x, digit = divmod(x, 10)
            result = result * 10 + digit
        result *= sign
        return result if -2**31 <= result <= 2**31 - 1 else 0
```
