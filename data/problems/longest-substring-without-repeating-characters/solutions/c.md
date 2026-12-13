```c
#include <string.h>

int lengthOfLongestSubstring(char* s) {
    int lenS = strlen(s);
    int maxLen = 0;
    int start = 0; // Tracks the start of the current substring

    // Loop through each character as the 'end' of the substring
    for (int i = 0; i < lenS; i++) {
        // Look backward from the current character to 'start' 
        // to see if s[i] is a duplicate
        for (int j = start; j < i; j++) {
            if (s[j] == s[i]) {
                // Duplicate found! Move 'start' to the character right after the duplicate
                start = j + 1;
                break;
            }
        }
        
        // Calculate the current unique length (end - start + 1)
        int currentLen = i - start + 1;
        
        // Update the maximum length found so far
        if (currentLen > maxLen) {
            maxLen = currentLen;
        }
    }

    return maxLen;
}
```
