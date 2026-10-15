package ru.ildar.schoolpoint.media.domain.policy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * PREPARED, NOT RUN (запуск запрещён рамками задачи):
 * {@code ./mvnw -Dtest=FileTypePolicyEpubTest test}.
 *
 * EPUB в FileTypePolicy: расширение {@code .epub} резолвится в
 * {@code AssetType.FILE} (отдельного EPUB-типа нет, прецедент PDF → FILE),
 * ZIP-сигнатура принимается как {@code application/epub+zip}, а содержимое
 * PDF под видом EPUB отклоняется. Полная структура контейнера проверяется
 * отдельно (см. EpubStructureValidatorTest) — здесь только magic bytes.
 */
@DisplayName("FileTypePolicy: EPUB как FILE-asset (ZIP-сигнатура)")
class FileTypePolicyEpubTest {

    @Test
    @DisplayName("Расширение epub резолвится в FILE (прецедент PDF)")
    void epubResolvesToFile() {
        assertThat(FileTypePolicy.resolveType("epub")).isEqualTo(AssetType.FILE);
        assertThat(FileTypePolicy.resolveType("EPUB")).isEqualTo(AssetType.FILE);
        assertThat(FileTypePolicy.isAllowedExtension("epub")).isTrue();
    }

    @Test
    @DisplayName("ZIP-сигнатура с расширением epub даёт application/epub+zip")
    void zipSignatureMapsToEpubMime() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.FILE, "epub",
                bytes(0x50, 0x4B, 0x03, 0x04, 0x14, 0x00))).isEqualTo("application/epub+zip");
    }

    @Test
    @DisplayName("PDF-содержимое под видом EPUB отклоняется (расширение не совпадает с контентом)")
    void pdfContentAsEpubRejected() {
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.FILE, "epub",
                bytes(0x25, 0x50, 0x44, 0x46, 0x2D, 0x31)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("EPUB не создаёт новый AssetType: FILE-лимит применяется как раньше")
    void noNewAssetType() {
        assertThatThrownBy(() -> AssetType.valueOf("EPUB"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static byte[] bytes(int... values) {
        byte[] result = new byte[values.length];
        for (int i = 0; i < values.length; i++) {
            result[i] = (byte) values[i];
        }
        return result;
    }
}
