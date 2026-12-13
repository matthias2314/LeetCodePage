```python
class Solution:
    def removeElement(self, nums: list[int], val: int) -> int:
        sum = 0
        for x in nums:
            if x != val:
                nums[sum] = x
                sum += 1
        return sum
```
