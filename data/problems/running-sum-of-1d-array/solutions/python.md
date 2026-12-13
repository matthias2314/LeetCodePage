```python
class Solution:
    def runningSum(self, nums: list[int]) -> list[int]:
        array = [0] * len(nums)
        for i in range(len(nums)):
            if i == 0:
                array[i] = nums[i]
                continue
            array[i] = nums[i] + array[i - 1]
        return array
```
