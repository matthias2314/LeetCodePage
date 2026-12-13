```c
void fill_array(int* array, int size, int x1);

bool checkOverlap(int radius, int xCenter, int yCenter, int x1, int y1, int x2, int y2) {   
    int sizeX = x2 - x1 + 1;
    int sizeY = y2 - y1 + 1;
    int arrX[sizeX];
    int arrY[sizeY];

    fill_array(arrX, sizeX, x1);
    fill_array(arrY, sizeY, y1);


    for (int i = 0; i < sizeY; i++) {
        for (int j = 0; j < sizeX; j++) {
            int dy = yCenter - arrY[i];
            int dx = xCenter - arrX[j];
            if ( (dy * dy) + (dx * dx) <= radius * radius ) {
                return true;
            }
        }
    }
    return false;
}

void fill_array(int* array, int size, int x1) {
    for (int i = 0; i < size; i++) {
        array[i] = x1 + i;
    }
}
```
