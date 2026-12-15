```c
#include <stdlib.h>
#include <string.h>

char *intToRoman(int num) {
  int values[] = {1000, 900, 500, 400, 100, 90,50, 40, 10, 9, 5, 4, 1};
  char *symbols[] = {"M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"};

  int i = 4;
  int place = 1;
  int value = 0;
  int numbers[5] = {0};
  char *roman = (char *)malloc(20 * sizeof(char));
  roman[0] = '\0';

  while (num > 0) {
    value = num % 10;
    numbers[i] = value * place;

    num = num / 10;
    i--;
    place *= 10;
  }
  for (int j = 0; j < sizeof(numbers) / sizeof(numbers[0]); j++) {
    if (numbers[j] == 0) {
      continue;
    } else {
      for (int k = 0; k < sizeof(values) / sizeof(values[0]); k++) {
        while (numbers[j] >= values[k]) {
          strcat(roman, symbols[k]);
          numbers[j] -= values[k];
        }
      }
    }
  }
  return roman;
}
```
