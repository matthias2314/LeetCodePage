```python
class Solution(object):
    def twoSum(self, nums, target):
        seen = {} 
        
        for i, num in enumerate(nums):
            complement = target - num
            
            # If the number we need is already in our map, we found the pair
            if complement in seen:
                return [seen[complement], i]
            
            # Otherwise, save the current number and its index
            seen[num] = i
```
