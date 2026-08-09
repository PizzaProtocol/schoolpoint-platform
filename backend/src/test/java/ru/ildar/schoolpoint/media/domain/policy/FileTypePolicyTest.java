package ru.ildar.schoolpoint.media.domain.policy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("FileTypePolicy: extension allowlist + magic bytes")
class FileTypePolicyTest {

    @Test
    @DisplayName("Расширения mapping: IMAGE / FILE / VIDEO")
    void resolvesExtensionToType() {
        assertThat(FileTypePolicy.resolveType("png")).isEqualTo(AssetType.IMAGE);
        assertThat(FileTypePolicy.resolveType("jpeg")).isEqualTo(AssetType.IMAGE);
        assertThat(FileTypePolicy.resolveType("GIF")).isEqualTo(AssetType.IMAGE);
        assertThat(FileTypePolicy.resolveType("webp")).isEqualTo(AssetType.IMAGE);

        assertThat(FileTypePolicy.resolveType("pdf")).isEqualTo(AssetType.FILE);
        assertThat(FileTypePolicy.resolveType("zip")).isEqualTo(AssetType.FILE);
        assertThat(FileTypePolicy.resolveType("csv")).isEqualTo(AssetType.FILE);
        assertThat(FileTypePolicy.resolveType("docx")).isEqualTo(AssetType.FILE);

        assertThat(FileTypePolicy.resolveType("mp4")).isEqualTo(AssetType.VIDEO);
        assertThat(FileTypePolicy.resolveType("mov")).isEqualTo(AssetType.VIDEO);
        assertThat(FileTypePolicy.resolveType("webm")).isEqualTo(AssetType.VIDEO);
        assertThat(FileTypePolicy.resolveType("mkv")).isEqualTo(AssetType.VIDEO);
    }

    @Test
    @DisplayName("Запрещённые расширения и отсутствие расширения отклоняются")
    void rejectsDisallowedExtensions() {
        assertThatThrownBy(() -> FileTypePolicy.resolveType("exe"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not allowed");
        assertThatThrownBy(() -> FileTypePolicy.resolveType("sh"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> FileTypePolicy.resolveType(null))
                .isInstanceOf(BusinessException.class);
        assertThat(FileTypePolicy.isAllowedExtension("PNG")).isTrue();
        assertThat(FileTypePolicy.isAllowedExtension("exe")).isFalse();
        assertThat(FileTypePolicy.isAllowedExtension(null)).isFalse();
    }

    @Test
    @DisplayName("PNG/JPEG/GIF/WebP magic bytes распознаются")
    void detectsImageMagicBytes() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "png",
                bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3))).isEqualTo("image/png");
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "jpg",
                bytes(0xFF, 0xD8, 0xFF, 0xE0, 1))).isEqualTo("image/jpeg");
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "gif",
                bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61))).isEqualTo("image/gif");
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "webp",
                bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))).isEqualTo("image/webp");
    }

    @Test
    @DisplayName("PDF/ZIP/gzip magic bytes распознаются")
    void detectsGenericMagicBytes() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.FILE, "pdf",
                bytes(0x25, 0x50, 0x44, 0x46, 0x2D))).isEqualTo("application/pdf");
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.FILE, "zip",
                bytes(0x50, 0x4B, 0x03, 0x04, 1))).isEqualTo("application/zip");
    }

    @Test
    @DisplayName("WebM/MP4 magic bytes распознаются")
    void detectsVideoMagicBytes() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.VIDEO, "webm",
                bytes(0x1A, 0x45, 0xDF, 0xA3))).isEqualTo("video/webm");
        byte[] mp4 = new byte[12];
        mp4[4] = 0x66;
        mp4[5] = 0x74;
        mp4[6] = 0x79;
        mp4[7] = 0x70;
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.VIDEO, "mp4", mp4)).isEqualTo("video/mp4");
    }

    @Test
    @DisplayName("Случайные байты → mismatch (fake MIME не проходит)")
    void rejectsUnexpectedMagicBytes() {
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "png",
                "not-an-image".getBytes()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("magic bytes mismatch");
    }

    @Test
    @DisplayName("Несоответствие расширения и содержимого отклоняется")
    void rejectsExtensionContentMismatch() {
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "txt",
                bytes(0x89, 0x50, 0x4E, 0x47)))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("does not match its content");
    }

    @Test
    @DisplayName("Файл неправильного типа для категории (текст как изображение) отклоняется")
    void rejectsTextFileAsImage() {
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.IMAGE, "png",
                "plain text but png extension".getBytes()))
                .isInstanceOf(BusinessException.class);
    }

    private static byte[] bytes(int... values) {
        byte[] result = new byte[values.length];
        for (int i = 0; i < values.length; i++) {
            result[i] = (byte) values[i];
        }
        return result;
    }
}