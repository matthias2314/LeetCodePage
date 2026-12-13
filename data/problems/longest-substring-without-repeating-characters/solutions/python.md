```python
class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        if not s:
            return 0
            
        max_len = 0
        n = len(s)
        
        for i in range(n):
            seen = set()
            current_len = 0
            # Look forward from the current starting character i
            for j in range(i, n):
                if s[j] in seen:
                    break  # Stop as soon as we hit a duplicate
                seen.add(s[j])
                current_len += 1
                
            max_len = max(max_len, current_len)
            
        return max_len
```
