```c
/**
 * Note: The returned array must be malloced, assume caller calls free().
 */
int* runningSum(int* nums, int numsSize, int* returnSize) {
    *returnSize = numsSize;
    int* array = (int*)malloc(numsSize * sizeof(int));
    for (int i = 0; i < numsSize; i++) {
        if (i == 0) {
            array[i] = nums[i];
            continue;
        }
        array[i] = nums[i] + array[i - 1];
    }
    return array;
}
```
