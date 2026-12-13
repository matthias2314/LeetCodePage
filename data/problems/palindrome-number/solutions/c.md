```c
int quantity(int x);

bool isPalindrome(int x){
    if (x < 0) {
        return false;
    }
    else if (x >= 0 && x <= 9){
        return true;
    }

    int n = quantity(x);
    int size = n / 2;
    int list1[size];
    int list2[size];

    int index = 0;
    int idx1 = 0;
    int idx2 = 0;

    while (index < n) {
        int digit = x % 10;
        if (n % 2 != 0 && index == n / 2) {
            x = x / 10;
            index++;
            continue;
        }
        
        if (index < n / 2) {
            list1[idx1] = digit;
            idx1++;
        }
        else {
            list2[idx2] = digit;
            idx2++;
        }

        index++;
        x = x / 10;
    }

    for (int i = 0; i < size; i++) {
        if (list1[i] != list2[size - 1 - i]) {
            return false;
        } 
    }
    return true;
}

int quantity(int x){
    int len = 0;
    int  copy = x;
    if (x == 0){
        len = 0;
    }
    else {
        if (x < 0) {
            copy = -1 * x  ;      
        }
        while (copy != 0) {
            len ++;
            copy = copy / 10;
        }
    }
    return len;
}
```
