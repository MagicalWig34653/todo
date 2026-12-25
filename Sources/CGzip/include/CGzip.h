#ifndef CGZIP_H
#define CGZIP_H

#include <stddef.h>

/// Space `todo_gzip` needs at most for `length` input bytes.
size_t todo_gzip_bound(size_t length);

/// Writes `data` as one gzip member at `level` (1 = fastest) into `out`. Returns the number of bytes, 0 on failure.
size_t todo_gzip(const unsigned char *data, size_t length, unsigned char *out, size_t capacity, int level);

#endif
