#ifndef CTHUMBNAIL_H
#define CTHUMBNAIL_H

#include <stddef.h>

/// Decodes a PNG or JPEG, applies the EXIF orientation (1...8), shrinks it to fit `max_width` x `max_height`
/// (never enlarges), flattens transparency onto white and encodes a JPEG. Returns 1 on success; the caller
/// frees `*out` with `todo_thumbnail_free`. Images above `max_pixels` are refused before decoding.
int todo_thumbnail_jpeg(const unsigned char *data, int length, int max_width, int max_height, int max_pixels,
                        int orientation, unsigned char **out, int *out_length);

void todo_thumbnail_free(unsigned char *buffer);

#endif
