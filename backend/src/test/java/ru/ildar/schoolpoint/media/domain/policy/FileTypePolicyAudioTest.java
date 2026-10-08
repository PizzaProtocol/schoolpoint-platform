package ru.ildar.schoolpoint.media.domain.policy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("FileTypePolicy AUDIO: allowlist + сигнатуры аудиоконтента (Phase 2)")
class FileTypePolicyAudioTest {

    @Test
    @DisplayName("Аудиорасширения резолвятся в AUDIO; webm остаётся VIDEO")
    void resolvesAudioExtensionsToAudio() {
        assertThat(FileTypePolicy.resolveType("mp3")).isEqualTo(AssetType.AUDIO);
        assertThat(FileTypePolicy.resolveType("MP3")).isEqualTo(AssetType.AUDIO);
        assertThat(FileTypePolicy.resolveType("wav")).isEqualTo(AssetType.AUDIO);
        assertThat(FileTypePolicy.resolveType("ogg")).isEqualTo(AssetType.AUDIO);
        assertThat(FileTypePolicy.resolveType("m4a")).isEqualTo(AssetType.AUDIO);
        assertThat(FileTypePolicy.resolveType("weba")).isEqualTo(AssetType.AUDIO);
        // Обратная совместимость: webm-контейнер остаётся за VIDEO.
        assertThat(FileTypePolicy.resolveType("webm")).isEqualTo(AssetType.VIDEO);
    }

    @Test
    @DisplayName("Неподдерживаемые аудиоформаты отклоняются (не добавляем произвольно)")
    void rejectsUnsupportedAudioExtensions() {
        assertThatThrownBy(() -> FileTypePolicy.resolveType("flac"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not allowed");
        assertThatThrownBy(() -> FileTypePolicy.resolveType("aac"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> FileTypePolicy.resolveType("opus"))
                .isInstanceOf(BusinessException.class);
        assertThat(FileTypePolicy.isAllowedExtension("mp3")).isTrue();
        assertThat(FileTypePolicy.isAllowedExtension("flac")).isFalse();
    }

    @Test
    @DisplayName("MP3: ID3v2 и MPEG frame sync распознаются")
    void detectsMp3Signatures() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "mp3",
                bytes(0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00))).isEqualTo("audio/mpeg");
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "mp3",
                bytes(0xFF, 0xFB, 0x90, 0x00, 0x00))).isEqualTo("audio/mpeg");
    }

    @Test
    @DisplayName("WAV: RIFF…WAVE распознаётся")
    void detectsWavSignature() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "wav",
                bytes(0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45)))
                .isEqualTo("audio/wav");
    }

    @Test
    @DisplayName("OGG: OggS распознаётся")
    void detectsOggSignature() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "ogg",
                bytes(0x4F, 0x67, 0x67, 0x53, 0x00, 0x02))).isEqualTo("audio/ogg");
    }

    @Test
    @DisplayName("M4A: ftyp со смещением 4 распознаётся")
    void detectsM4aSignature() {
        byte[] m4a = new byte[12];
        m4a[4] = 0x66;
        m4a[5] = 0x74;
        m4a[6] = 0x79;
        m4a[7] = 0x70;
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "m4a", m4a)).isEqualTo("audio/mp4");
    }

    @Test
    @DisplayName("WEBA: EBML распознаётся как audio/webm")
    void detectsWebaSignature() {
        assertThat(FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "weba",
                bytes(0x1A, 0x45, 0xDF, 0xA3, 0x00))).isEqualTo("audio/webm");
    }

    @Test
    @DisplayName("Валидное расширение + чужой контент → mismatch (расширению не доверяем)")
    void rejectsExtensionContentMismatch() {
        // mp3 с PNG-содержимым.
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "mp3",
                bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)))
                .isInstanceOf(BusinessException.class);
        // wav с JPEG-содержимым.
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "wav",
                bytes(0xFF, 0xD8, 0xFF, 0xE0, 0x00)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Мусорные/пустые байты для AUDIO отклоняются")
    void rejectsGarbageContent() {
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "mp3",
                bytes(0x00, 0x01, 0x02, 0x03, 0x04)))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("magic bytes mismatch");
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "ogg", new byte[0]))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("Аудиосигнатуры не принимаются за другие типы и наоборот")
    void audioSignaturesDoNotLeakIntoOtherTypes() {
        // OggS под типом FILE (pdf) — mismatch, а не audio/ogg.
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.FILE, "pdf",
                bytes(0x4F, 0x67, 0x67, 0x53, 0x00, 0x02)))
                .isInstanceOf(BusinessException.class);
        // PNG под типом AUDIO — отклоняется.
        assertThatThrownBy(() -> FileTypePolicy.verifyMagicBytes(AssetType.AUDIO, "mp3",
                bytes(0x89, 0x50, 0x4E, 0x47)))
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
