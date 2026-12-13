```c
int romanToInt(char* s) {
    int values[256] = {0};
    values['I'] = 1;
    values['V'] = 5;
    values['X'] = 10;
    values['L'] = 50;
    values['C'] = 100;
    values['D'] = 500;
    values['M'] = 1000;

    int sum = 0;
    int len = strlen(s);

    for (int i = 0; i < len; i++) {
        if (i + 1 < len && values[s[i]] < values[s[i + 1]]) {
            sum -= values[s[i]];
        }
        else {
            sum += values[s[i]];
        }
    }
    return sum;
}
```
