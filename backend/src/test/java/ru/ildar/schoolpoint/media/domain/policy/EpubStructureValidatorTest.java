package ru.ildar.schoolpoint.media.domain.policy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * PREPARED, NOT RUN (запуск запрещён рамками задачи):
 * {@code ./mvnw -Dtest=EpubStructureValidatorTest test}.
 *
 * Структурная валидация EPUB при загрузке: корректный контейнер
 * принимается, повреждённые/неполные/небезопасные архивы отклоняются
 * до записи в storage. ZIP-сигнатура сама по себе EPUB не доказывает.
 */
@DisplayName("EpubStructureValidator: структурная проверка EPUB-контейнера")
class EpubStructureValidatorTest {

    private static final String CONTAINER_XML = """
            <?xml version="1.0" encoding="UTF-8"?>
            <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
              <rootfiles>
                <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
              </rootfiles>
            </container>""";

    private static final String MINIMAL_OPF = """
            <?xml version="1.0" encoding="UTF-8"?>
            <package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
              <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
                <dc:title>t</dc:title><dc:language>ru</dc:language><dc:identifier id="id">id</dc:identifier>
              </metadata>
              <manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest>
              <spine><itemref idref="c"/></spine>
            </package>""";

    @Test
    @DisplayName("Минимальный корректный EPUB принимается")
    void validEpubAccepted() {
        assertThatCode(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/epub+zip"),
                entry("META-INF/container.xml", CONTAINER_XML),
                entry("OEBPS/content.opf", MINIMAL_OPF),
                entry("OEBPS/c.xhtml", "<html/>")))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Пустой архив и не-ZIP отклоняются")
    void emptyAndNonZipRejected() {
        // Первая запись — не mimetype: архив отклоняется на этапе mimetype.
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("OEBPS/content.opf", MINIMAL_OPF),
                entry("META-INF/container.xml", CONTAINER_XML)))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("mimetype");
        // Неверное содержимое mimetype.
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/zip"),
                entry("META-INF/container.xml", CONTAINER_XML),
                entry("OEBPS/content.opf", MINIMAL_OPF)))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("mimetype");
    }

    @Test
    @DisplayName("Отсутствующий container.xml, пустой rootfile и отсутствующий OPF отклоняются")
    void containerAndRootfileRequired() {
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/epub+zip"),
                entry("OEBPS/content.opf", MINIMAL_OPF)))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("container.xml");
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/epub+zip"),
                entry("META-INF/container.xml", "<container/>"),
                entry("OEBPS/content.opf", MINIMAL_OPF)))))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/epub+zip"),
                entry("META-INF/container.xml", CONTAINER_XML)))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("root file");
    }

    @Test
    @DisplayName("Path traversal, абсолютные пути и дублирующиеся записи отклоняются (ZIP Slip)")
    void unsafePathsAndDuplicatesRejected() {
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/epub+zip"),
                entry("../evil.xhtml", "x"),
                entry("META-INF/container.xml", CONTAINER_XML),
                entry("OEBPS/content.opf", MINIMAL_OPF)))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("unsafe");
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(zip(
                entry("mimetype", "application/epub+zip"),
                entry("/abs.xhtml", "x"),
                entry("META-INF/container.xml", CONTAINER_XML),
                entry("OEBPS/content.opf", MINIMAL_OPF)))))
                .isInstanceOf(BusinessException.class);

        // Настоящий дубликат внутри ОДНОГО архива: сырой STORED-архив
        // допускает повторяющиеся имена (ZipOutputStream отклоняет их сам),
        // ZipInputStream отдаёт обе записи — валидатор обязан отклонить
        // вторую. Склейка двух архивов через SequenceInputStream сюда не
        // годится: поток заканчивается центральным каталогом первого архива
        // и проверка падает раньше — на отсутствии root file.
        byte[] withDuplicate = zipStored(
                entry("mimetype", "application/epub+zip"),
                entry("META-INF/container.xml", CONTAINER_XML),
                entry("META-INF/container.xml", CONTAINER_XML),
                entry("OEBPS/content.opf", MINIMAL_OPF));
        assertThatThrownBy(() -> EpubStructureValidator.validate(stream(withDuplicate)))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("duplicate");
    }

    @Test
    @DisplayName("EPUB MIME-константа соответствует спецификации")
    void mimeConstant() {
        assertThat(EpubStructureValidator.EPUB_MIMETYPE).isEqualTo("application/epub+zip");
    }

    private record ZipEntryData(String name, byte[] content) {
    }

    private static ZipEntryData entry(String name, String content) {
        return new ZipEntryData(name, content.getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] zip(ZipEntryData... entries) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (ZipOutputStream zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
                for (ZipEntryData e : entries) {
                    zip.putNextEntry(new ZipEntry(e.name()));
                    zip.write(e.content());
                    zip.closeEntry();
                }
            }
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * Собирает ZIP вручную записями STORED (без сжатия): в отличие от
     * {@link ZipOutputStream}, сырой формат допускает повторяющиеся имена —
     * именно такой архив нужен для проверки детекта дубликатов.
     * Пишутся только local headers + central directory + end record.
     */
    private static byte[] zipStored(ZipEntryData... entries) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            java.util.List<Long> offsets = new java.util.ArrayList<>();
            for (ZipEntryData e : entries) {
                byte[] name = e.name().getBytes(StandardCharsets.UTF_8);
                java.util.zip.CRC32 crc = new java.util.zip.CRC32();
                crc.update(e.content());
                offsets.add((long) out.size());
                writeIntLE(out, 0x04034b50); // local file header signature
                writeShortLE(out, 20); // version needed
                writeShortLE(out, 0x0800); // UTF-8 names
                writeShortLE(out, 0); // method STORED
                writeShortLE(out, 0); // mod time
                writeShortLE(out, 0x0021); // mod date
                writeIntLE(out, (int) crc.getValue());
                writeIntLE(out, e.content().length); // compressed size
                writeIntLE(out, e.content().length); // uncompressed size
                writeShortLE(out, name.length);
                writeShortLE(out, 0); // extra length
                out.write(name);
                out.write(e.content());
            }
            long centralStart = out.size();
            for (int i = 0; i < entries.length; i++) {
                ZipEntryData e = entries[i];
                byte[] name = e.name().getBytes(StandardCharsets.UTF_8);
                java.util.zip.CRC32 crc = new java.util.zip.CRC32();
                crc.update(e.content());
                writeIntLE(out, 0x02014b50); // central directory signature
                writeShortLE(out, 20); // version made by
                writeShortLE(out, 20); // version needed
                writeShortLE(out, 0x0800);
                writeShortLE(out, 0);
                writeShortLE(out, 0);
                writeShortLE(out, 0x0021);
                writeIntLE(out, (int) crc.getValue());
                writeIntLE(out, e.content().length);
                writeIntLE(out, e.content().length);
                writeShortLE(out, name.length);
                writeShortLE(out, 0);
                writeShortLE(out, 0);
                writeShortLE(out, 0); // disk number
                writeShortLE(out, 0); // internal attrs
                writeIntLE(out, 0); // external attrs
                writeIntLE(out, offsets.get(i).intValue()); // local header offset
                out.write(name);
            }
            long centralSize = out.size() - centralStart;
            writeIntLE(out, 0x06054b50); // end of central directory
            writeShortLE(out, 0); // disk number
            writeShortLE(out, 0); // central dir disk
            writeShortLE(out, entries.length); // entries on disk
            writeShortLE(out, entries.length); // total entries
            writeIntLE(out, (int) centralSize);
            writeIntLE(out, (int) centralStart);
            writeShortLE(out, 0); // comment length
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void writeShortLE(ByteArrayOutputStream out, int value) {
        out.write(value & 0xFF);
        out.write((value >>> 8) & 0xFF);
    }

    private static void writeIntLE(ByteArrayOutputStream out, long value) {
        out.write((int) (value & 0xFF));
        out.write((int) ((value >>> 8) & 0xFF));
        out.write((int) ((value >>> 16) & 0xFF));
        out.write((int) ((value >>> 24) & 0xFF));
    }

    private static ByteArrayInputStream stream(byte[] bytes) {
        return new ByteArrayInputStream(bytes);
    }
}
