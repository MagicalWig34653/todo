// Thin wrapper around stb (public domain, see licenses/stb): attachment preview images without system libraries.
#include <stdlib.h>
#include <string.h>

// No single decoder allocation above this: a small PNG whose compressed data expands to gigabytes is refused
// instead of taking the process down. 40 megapixels in RGBA are 160 MB.
#define MAX_ALLOCATION ((size_t)200 * 1024 * 1024)
// Each scan of a progressive JPEG costs a pass over the whole picture; real files use about ten.
#define MAX_JPEG_SCANS 100

static void *bounded_malloc(size_t size) { return size > MAX_ALLOCATION ? NULL : malloc(size); }
static void *bounded_realloc(void *p, size_t size) { return size > MAX_ALLOCATION ? NULL : realloc(p, size); }
#define STBI_MALLOC(size) bounded_malloc(size)
#define STBI_REALLOC(p, size) bounded_realloc(p, size)
#define STBI_FREE(p) free(p)

#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#define STBI_NO_STDIO
#define STBI_MAX_DIMENSIONS 20000
#include "stb/stb_image.h"

#define STB_IMAGE_WRITE_IMPLEMENTATION
#define STBI_WRITE_NO_STDIO
#include "stb/stb_image_write.h"

#include "include/CThumbnail.h"

struct sink {
    unsigned char *bytes;
    int length, capacity, failed;
};

static void collect(void *context, void *data, int size) {
    struct sink *s = context;
    if (s->failed) return;
    if (s->length + size > s->capacity) {
        int capacity = (s->capacity + size) * 2;
        unsigned char *grown = realloc(s->bytes, (size_t)capacity);
        if (!grown) { s->failed = 1; return; }
        s->bytes = grown;
        s->capacity = capacity;
    }
    memcpy(s->bytes + s->length, data, (size_t)size);
    s->length += size;
}

int todo_thumbnail_jpeg_rgba(const unsigned char *pixels, int width, int height, int max_width, int max_height,
                             int orientation, unsigned char **out, int *out_length) {
    if (width <= 0 || height <= 0) return 0;
    // Orientations 5...8 turn the picture by a quarter, so the box applies to the swapped sides.
    int turned = orientation >= 5 && orientation <= 8;
    int shown_width = turned ? height : width, shown_height = turned ? width : height;
    double scale = 1.0;
    if (shown_width > max_width) scale = (double)max_width / shown_width;
    if (shown_height * scale > max_height) scale = (double)max_height / shown_height;
    int target_width = (int)(shown_width * scale + 0.5), target_height = (int)(shown_height * scale + 0.5);
    if (target_width < 1) target_width = 1;
    if (target_height < 1) target_height = 1;

    unsigned char *target = malloc((size_t)target_width * target_height * 3);
    if (!target) return 0;
    for (int y = 0; y < target_height; y++) {
        int y0 = (int)((long long)y * shown_height / target_height);
        int y1 = (int)((long long)(y + 1) * shown_height / target_height);
        if (y1 <= y0) y1 = y0 + 1;
        for (int x = 0; x < target_width; x++) {
            int x0 = (int)((long long)x * shown_width / target_width);
            int x1 = (int)((long long)(x + 1) * shown_width / target_width);
            if (x1 <= x0) x1 = x0 + 1;
            unsigned long long red = 0, green = 0, blue = 0, count = 0;
            for (int sy = y0; sy < y1; sy++) {
                for (int sx = x0; sx < x1; sx++) {
                    int px = sx, py = sy;
                    switch (orientation) {
                    case 2: px = width - 1 - sx; break;
                    case 3: px = width - 1 - sx; py = height - 1 - sy; break;
                    case 4: py = height - 1 - sy; break;
                    case 5: px = sy; py = sx; break;
                    case 6: px = sy; py = height - 1 - sx; break;
                    case 7: px = width - 1 - sy; py = height - 1 - sx; break;
                    case 8: px = width - 1 - sy; py = sx; break;
                    default: break;
                    }
                    const unsigned char *p = pixels + ((size_t)py * width + px) * 4;
                    unsigned alpha = p[3], white = 255u * (255u - alpha);
                    red += (p[0] * alpha + white) / 255;
                    green += (p[1] * alpha + white) / 255;
                    blue += (p[2] * alpha + white) / 255;
                    count++;
                }
            }
            unsigned char *t = target + ((size_t)y * target_width + x) * 3;
            t[0] = (unsigned char)(red / count);
            t[1] = (unsigned char)(green / count);
            t[2] = (unsigned char)(blue / count);
        }
    }
    struct sink s = {0};
    int written = stbi_write_jpg_to_func(collect, &s, target_width, target_height, 3, target, 80);
    free(target);
    if (!written || s.failed) { free(s.bytes); return 0; }
    *out = s.bytes;
    *out_length = s.length;
    return 1;
}

// Refuses oversized and multi-scan bombs before decoding. The caller frees the result with `stbi_image_free`.
static unsigned char *decode(const unsigned char *data, int length, int max_pixels, int *width, int *height) {
    int channels = 0;
    if (length > 1 && data[0] == 0xff && data[1] == 0xd8) {
        int scans = 0;
        for (int i = 2; i + 1 < length; i++)
            if (data[i] == 0xff && data[i + 1] == 0xda && ++scans > MAX_JPEG_SCANS) return NULL;
    }
    if (!stbi_info_from_memory(data, length, width, height, &channels)) return NULL;
    if (*width <= 0 || *height <= 0 || (long long)*width * *height > max_pixels) return NULL;
    return stbi_load_from_memory(data, length, width, height, &channels, 4);
}

int todo_thumbnail_jpeg(const unsigned char *data, int length, int max_width, int max_height, int max_pixels,
                        int orientation, unsigned char **out, int *out_length) {
    int width = 0, height = 0;
    unsigned char *pixels = decode(data, length, max_pixels, &width, &height);
    if (!pixels) return 0;
    int written = todo_thumbnail_jpeg_rgba(pixels, width, height, max_width, max_height, orientation, out, out_length);
    stbi_image_free(pixels);
    return written;
}

int todo_square_jpeg_rgba(const unsigned char *rgba, int width, int height, int size, int orientation,
                          unsigned char **out, int *out_length) {
    if (width <= 0 || height <= 0) return 0;
    // The centred square is the same before and after turning, so it is cut from the stored pixels.
    int side = width < height ? width : height;
    int left = (width - side) / 2, top = (height - side) / 2;
    unsigned char *square = malloc((size_t)side * side * 4);
    if (!square) return 0;
    for (int y = 0; y < side; y++)
        memcpy(square + (size_t)y * side * 4, rgba + ((size_t)(top + y) * width + left) * 4, (size_t)side * 4);
    int written = todo_thumbnail_jpeg_rgba(square, side, side, size, size, orientation, out, out_length);
    free(square);
    return written;
}

int todo_square_jpeg(const unsigned char *data, int length, int size, int max_pixels, int orientation,
                     unsigned char **out, int *out_length) {
    int width = 0, height = 0;
    unsigned char *pixels = decode(data, length, max_pixels, &width, &height);
    if (!pixels) return 0;
    int written = todo_square_jpeg_rgba(pixels, width, height, size, orientation, out, out_length);
    stbi_image_free(pixels);
    return written;
}

void todo_thumbnail_free(unsigned char *buffer) { free(buffer); }
