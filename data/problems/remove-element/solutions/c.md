```c
#include <stdlib.h>
#include <limits.h> 

int compare(const void* a, const void* b);
int removeElement(int* nums, int numsSize, int val) {
  int sum = 0;
  for (int i = 0; i < numsSize; i++) {
    if (nums[i] == val) {
      nums[i] = INT_MAX;
    }
    else {
      sum++;
    }
  }
  qsort(nums, numsSize, sizeof(int), compare);
  return sum;
}

int compare(const void* a, const void* b) {
    int int_a = *(const int*)a;
    int int_b = *(const int*)b;

    if (int_a < int_b) return -1;
    if (int_a > int_b) return 1;
    return 0;
}
```
