package ru.ildar.schoolpoint.media.application.service;

import ru.ildar.schoolpoint.common.exception.BusinessException;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Iterator;

/**
 * Server-side image dimension probe (Phase 9 M1, upload security §25).
 * <p>
 * Reads width/height via {@link ImageReader} header parsing WITHOUT a full
 * pixel decode, so a decompression bomb cannot exhaust heap here. Hard caps
 * on side length and total pixels reject absurd images before persistence.
 * Client-supplied dimensions are never trusted; the returned value is the
 * authoritative source for {@code image_width}/{@code image_height}.
 */
public final class ImageDimensionReader {

    /** Maximum decoded side length in pixels. */
    public static final int MAX_SIDE_PIXELS = 15_000;

    /** Maximum total pixels (~50 MP) — decompression-bomb guard. */
    public static final long MAX_TOTAL_PIXELS = 50_000_000L;

    private ImageDimensionReader() {
    }

    public record ImageDimensions(int width, int height) {
    }

    public static ImageDimensions readDimensions(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new BusinessException("Uploaded image is empty");
        }
        ImageDimensions viaImageIo = tryImageIo(bytes);
        if (viaImageIo != null) {
            return viaImageIo;
        }
        // JDK ImageIO has no WebP decoder: parse the RIFF/WEBP header manually
        // (fixed offsets, bounds-checked, no pixel decode).
        if (isWebP(bytes)) {
            return readWebPDimensions(bytes);
        }
        throw new BusinessException("Uploaded file is not a supported image (PNG/JPEG/WebP)");
    }

    private static ImageDimensions checkCaps(int width, int height) {
        if (width <= 0 || height <= 0) {
            throw new BusinessException("Uploaded image has invalid dimensions");
        }
        if (width > MAX_SIDE_PIXELS || height > MAX_SIDE_PIXELS) {
            throw new BusinessException("Image side exceeds the limit of "
                    + MAX_SIDE_PIXELS + "px");
        }
        if ((long) width * (long) height > MAX_TOTAL_PIXELS) {
            throw new BusinessException("Image pixel count exceeds the limit");
        }
        return new ImageDimensions(width, height);
    }

    private static ImageDimensions tryImageIo(byte[] bytes) {
        try (ImageInputStream iis = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            if (iis == null) {
                return null;
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(iis);
            if (!readers.hasNext()) {
                return null;
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(iis, true, true);
                return checkCaps(reader.getWidth(0), reader.getHeight(0));
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw new BusinessException("Failed to read uploaded image dimensions", e);
        }
    }

    private static boolean isWebP(byte[] bytes) {
        return bytes.length >= 12
                && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
    }

    /**
     * Minimal RIFF/WebP canvas-size parser (VP8/VP8L/VP8X chunks).
     * All offsets are bounds-checked; unknown layouts are rejected.
     */
    static ImageDimensions readWebPDimensions(byte[] bytes) {
        if (bytes.length < 30) {
            throw new BusinessException("Uploaded WebP image is truncated");
        }
        String chunk = new String(bytes, 12, 4, java.nio.charset.StandardCharsets.US_ASCII);
        switch (chunk) {
            case "VP8 ": {
                // Lossy: 3-byte frame tag + 3-byte start code 9D 01 2A, then 14-bit w/h.
                if (bytes.length < 30
                        || (bytes[23] & 0xFF) != 0x9D || (bytes[24] & 0xFF) != 0x01 || (bytes[25] & 0xFF) != 0x2A) {
                    throw new BusinessException("Uploaded WebP image has an invalid VP8 header");
                }
                int width = u16le(bytes, 26) & 0x3FFF;
                int height = u16le(bytes, 28) & 0x3FFF;
                return checkCaps(width, height);
            }
            case "VP8L": {
                // Lossless: 0x2F signature + 32-bit packed 14b(w-1)/14b(h-1)/alpha/version.
                if ((bytes[20] & 0xFF) != 0x2F) {
                    throw new BusinessException("Uploaded WebP image has an invalid VP8L header");
                }
                int bits = u32le(bytes, 21);
                int width = (bits & 0x3FFF) + 1;
                int height = ((bits >> 14) & 0x3FFF) + 1;
                return checkCaps(width, height);
            }
            case "VP8X": {
                // Extended: 24-bit canvas width-1 at 24..26, height-1 at 27..29.
                int width = u24le(bytes, 24) + 1;
                int height = u24le(bytes, 27) + 1;
                return checkCaps(width, height);
            }
            default:
                throw new BusinessException("Unsupported WebP chunk: " + chunk);
        }
    }

    private static int u16le(byte[] b, int off) {
        return (b[off] & 0xFF) | ((b[off + 1] & 0xFF) << 8);
    }

    private static int u24le(byte[] b, int off) {
        return (b[off] & 0xFF) | ((b[off + 1] & 0xFF) << 8) | ((b[off + 2] & 0xFF) << 16);
    }

    private static int u32le(byte[] b, int off) {
        return (b[off] & 0xFF) | ((b[off + 1] & 0xFF) << 8)
                | ((b[off + 2] & 0xFF) << 16) | ((b[off + 3] & 0xFF) << 24);
    }
}
