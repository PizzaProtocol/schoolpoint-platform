package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("ImageDimensionReader — server-side dimension probe")
class ImageDimensionReaderTest {

    private static byte[] render(String format, int width, int height) throws Exception {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, format, out);
        return out.toByteArray();
    }

    @Test
    @DisplayName("PNG dimensions are read without full trust in client metadata")
    void readsPngDimensions() throws Exception {
        ImageDimensionReader.ImageDimensions dims =
                ImageDimensionReader.readDimensions(render("png", 3, 2));
        assertThat(dims.width()).isEqualTo(3);
        assertThat(dims.height()).isEqualTo(2);
    }

    @Test
    @DisplayName("JPEG dimensions are read")
    void readsJpegDimensions() throws Exception {
        ImageDimensionReader.ImageDimensions dims =
                ImageDimensionReader.readDimensions(render("jpg", 4, 3));
        assertThat(dims.width()).isEqualTo(4);
        assertThat(dims.height()).isEqualTo(3);
    }

    private static byte[] webpShell(String chunk, byte[] payload) {
        byte[] header = new byte[20];
        System.arraycopy("RIFF".getBytes(StandardCharsets.US_ASCII), 0, header, 0, 4);
        int fileSize = 4 + 8 + payload.length;
        header[4] = (byte) (fileSize & 0xFF);
        header[5] = (byte) ((fileSize >> 8) & 0xFF);
        header[6] = (byte) ((fileSize >> 16) & 0xFF);
        header[7] = (byte) ((fileSize >> 24) & 0xFF);
        System.arraycopy("WEBP".getBytes(StandardCharsets.US_ASCII), 0, header, 8, 4);
        System.arraycopy(chunk.getBytes(StandardCharsets.US_ASCII), 0, header, 12, 4);
        header[16] = (byte) (payload.length & 0xFF);
        header[17] = (byte) ((payload.length >> 8) & 0xFF);
        header[18] = (byte) ((payload.length >> 16) & 0xFF);
        header[19] = (byte) ((payload.length >> 24) & 0xFF);
        byte[] full = new byte[header.length + payload.length];
        System.arraycopy(header, 0, full, 0, header.length);
        System.arraycopy(payload, 0, full, header.length, payload.length);
        return full;
    }

    @Test
    @DisplayName("WebP lossy (VP8) dimensions are parsed from the frame header")
    void readsWebPLossyDimensions() {
        // frame tag (3) + start code 9D 01 2A + width 320 + height 200
        byte[] payload = {0x10, 0x20, 0x30, (byte) 0x9D, 0x01, 0x2A,
                0x40, 0x01, (byte) 0xC8, 0x00, 0x00, 0x00};
        ImageDimensionReader.ImageDimensions dims =
                ImageDimensionReader.readDimensions(webpShell("VP8 ", payload));
        assertThat(dims.width()).isEqualTo(320);
        assertThat(dims.height()).isEqualTo(200);
    }

    @Test
    @DisplayName("WebP lossless (VP8L) dimensions are parsed from the packed bits")
    void readsWebPLosslessDimensions() {
        // 0x2F + packed (w-1)=639, (h-1)=479: bits = 639 | (479 << 14)
        int bits = 639 | (479 << 14);
        byte[] payload = {0x2F,
                (byte) (bits & 0xFF), (byte) ((bits >> 8) & 0xFF),
                (byte) ((bits >> 16) & 0xFF), (byte) ((bits >> 24) & 0xFF),
                0x00, 0x00, 0x00, 0x00, 0x00};
        ImageDimensionReader.ImageDimensions dims =
                ImageDimensionReader.readDimensions(webpShell("VP8L", payload));
        assertThat(dims.width()).isEqualTo(640);
        assertThat(dims.height()).isEqualTo(480);
    }

    @Test
    @DisplayName("WebP extended (VP8X) canvas size is parsed")
    void readsWebPExtendedDimensions() {
        // flags + reserved(3) + w-1 (24-bit) + h-1 (24-bit): 799 x 599
        byte[] payload = {0x10, 0x00, 0x00, 0x00,
                0x1F, 0x03, 0x00,
                0x57, 0x02, 0x00};
        ImageDimensionReader.ImageDimensions dims =
                ImageDimensionReader.readDimensions(webpShell("VP8X", payload));
        assertThat(dims.width()).isEqualTo(800);
        assertThat(dims.height()).isEqualTo(600);
    }

    @Test
    @DisplayName("Truncated WebP is rejected")
    void rejectsTruncatedWebP() {
        assertThatThrownBy(() -> ImageDimensionReader.readDimensions(new byte[]{'R', 'I', 'F', 'F'}))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Random bytes are rejected")
    void rejectsGarbage() {
        assertThatThrownBy(() -> ImageDimensionReader.readDimensions(new byte[]{1, 2, 3, 4, 5}))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Empty input is rejected")
    void rejectsEmpty() {
        assertThatThrownBy(() -> ImageDimensionReader.readDimensions(new byte[0]))
                .isInstanceOf(BusinessException.class);
    }
}
