```python
class Solution:
    def intToRoman(self, num: int) -> str:
        numbers = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1]
        symbols = ["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"]

        value = 0
        our_numbers = [0] * 5
        roman = ""
        i = 4
        place = 1
        while i > 0:
            value = num % 10
            num = num // 10
            our_numbers[i] = value * place
            place *= 10
            i -= 1

        for k in range(len(our_numbers)):
            if our_numbers[k] == 0:
                continue
            else:
                for j in range(len(numbers)):
                    while our_numbers[k] >= numbers[j]:
                        roman += symbols[j]
                        our_numbers[k] -= numbers[j]

        return roman
```
