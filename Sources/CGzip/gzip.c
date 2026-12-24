#include "CGzip.h"

#include <limits.h>
#include <string.h>
#include <zlib.h>

size_t todo_gzip_bound(size_t length) {
    return length + (length >> 12) + (length >> 14) + 64;
}

size_t todo_gzip(const unsigned char *data, size_t length, unsigned char *out, size_t capacity, int level) {
    z_stream stream;
    if (length > UINT_MAX || capacity > UINT_MAX) return 0;
    memset(&stream, 0, sizeof(stream));
    /* 15 + 16: largest window, gzip wrapper. */
    if (deflateInit2(&stream, level, Z_DEFLATED, 15 + 16, 8, Z_DEFAULT_STRATEGY) != Z_OK) return 0;
    stream.next_in = (unsigned char *)data;
    stream.avail_in = (uInt)length;
    stream.next_out = out;
    stream.avail_out = (uInt)capacity;
    int status = deflate(&stream, Z_FINISH);
    size_t written = stream.total_out;
    deflateEnd(&stream);
    return status == Z_STREAM_END ? written : 0;
}
