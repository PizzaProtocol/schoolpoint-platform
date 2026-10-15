package ru.ildar.schoolpoint.media.domain.policy;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Структурная валидация EPUB-контейнера при загрузке (defense-in-depth поверх
 * {@link FileTypePolicy}: magic bytes подтверждают только ZIP-сигнатуру).
 * <p>
 * Проверяется полный поток (до записи в storage):
 * <ul>
 *   <li>архив — корректный ZIP;</li>
 *   <li>первая запись — {@code mimetype} с содержимым
 *       {@code application/epub+zip} (требование OCF);</li>
 *   <li>присутствует {@code META-INF/container.xml}, указанный в нём
 *       корневой OPF-файл существует в архиве (XML разбирается с
 *       отключёнными DTD/внешними сущностями — XXE-защита);</li>
 *   <li>нет выходов за пределы контейнера (абсолютные пути,
 *       {@code ..}-сегменты);</li>
 *   <li>ограничения против zip-бомб и чрезмерного потребления ресурсов
 *       (сжатый размер уже ограничен лимитом FILE — 50 MB — ранее
 *       в конвейере загрузки).</li>
 * </ul>
 * <p>
 * Имя файла и клиентские метаданные не проверяются здесь и не считаются
 * доказательствами формата — только содержимое потока.
 */
public final class EpubStructureValidator {

    /** Официальный MIME EPUB-контейнера (содержимое записи mimetype). */
    public static final String EPUB_MIMETYPE = "application/epub+zip";

    private static final String MIMETYPE_ENTRY = "mimetype";
    private static final String CONTAINER_ENTRY = "META-INF/container.xml";

    /** Максимум записей в архиве (книги с тысячами spine-элементов — вне scope). */
    private static final int MAX_ENTRIES = 2_000;

    /** Максимум суммарного распакованного размера (защита от zip-бомб). */
    private static final long MAX_TOTAL_UNCOMPRESSED_BYTES = 200L * 1024 * 1024;

    /** Максимум распакованного размера одной записи. */
    private static final long MAX_ENTRY_BYTES = 50L * 1024 * 1024;

    /** Cap чтения служебных записей (mimetype, container.xml). */
    private static final int MAX_META_BYTES = 1024 * 1024;

    private EpubStructureValidator() {
    }

    /**
     * Валидирует EPUB-поток целиком.
     *
     * @throws BusinessException при повреждённом архиве, нарушении структуры
     *                           OCF, небезопасных путях или превышении лимитов
     */
    public static void validate(InputStream in) {
        try (ZipInputStream zip = new ZipInputStream(in, StandardCharsets.UTF_8)) {
            Set<String> entries = new HashSet<>();
            long totalUncompressed = 0L;
            int count = 0;
            boolean first = true;
            boolean containerSeen = false;
            byte[] containerBytes = null;

            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                String name = entry.getName();
                assertSafePath(name);
                if (!entries.add(name)) {
                    throw new BusinessException("EPUB archive contains a duplicate entry: " + name);
                }
                count++;
                if (count > MAX_ENTRIES) {
                    throw new BusinessException(
                            "EPUB archive exceeds the entry limit: " + MAX_ENTRIES);
                }
                if (first) {
                    first = false;
                    if (!MIMETYPE_ENTRY.equals(name)) {
                        throw new BusinessException(
                                "Invalid EPUB container: first entry must be 'mimetype'");
                    }
                    String mime = readText(zip, MAX_META_BYTES).trim();
                    if (!EPUB_MIMETYPE.equals(mime)) {
                        throw new BusinessException(
                                "Invalid EPUB container: unexpected mimetype content");
                    }
                }
                if (CONTAINER_ENTRY.equals(name)) {
                    containerSeen = true;
                    containerBytes = readBytes(zip, MAX_META_BYTES);
                } else {
                    totalUncompressed += skipBounded(zip, MAX_ENTRY_BYTES, name);
                }
                if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
                    throw new BusinessException(
                            "EPUB archive exceeds the uncompressed size limit");
                }
                zip.closeEntry();
            }
            if (count == 0) {
                throw new BusinessException("EPUB archive is empty");
            }
            if (!containerSeen) {
                throw new BusinessException(
                        "Invalid EPUB container: missing '" + CONTAINER_ENTRY + "'");
            }
            String rootfile = parseRootfile(containerBytes);
            if (!entries.contains(rootfile)) {
                throw new BusinessException(
                        "Invalid EPUB container: root file is missing in the archive");
            }
        } catch (BusinessException e) {
            throw e;
        } catch (IOException e) {
            throw new BusinessException("EPUB archive is corrupted or not a ZIP container", e);
        }
    }

    /**
     * Отклоняет абсолютные пути и выходы за пределы контейнера.
     * Нормализация без записи на диск: любой {@code ..}-сегмент запрещён
     * (вложенные легитимные пути вида {@code OEBPS/ch1.xhtml} разрешены).
     */
    private static void assertSafePath(String name) {
        if (name == null || name.isEmpty()
                || name.startsWith("/")
                || name.startsWith("\\")
                || name.contains("..")) {
            throw new BusinessException("EPUB archive contains an unsafe entry path");
        }
    }

    /** Пропускает содержимое записи, считая байты, с лимитом на запись. */
    private static long skipBounded(ZipInputStream zip, long limit, String name) throws IOException {
        byte[] buf = new byte[8192];
        long total = 0L;
        int read;
        while ((read = zip.read(buf)) != -1) {
            total += read;
            if (total > limit) {
                throw new BusinessException(
                        "EPUB archive entry exceeds the size limit: " + name);
            }
        }
        return total;
    }

    private static byte[] readBytes(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int total = 0;
        int read;
        while ((read = in.read(buf)) != -1) {
            total += read;
            if (total > limit) {
                throw new BusinessException("EPUB metadata entry is too large");
            }
            out.write(buf, 0, read);
        }
        return out.toByteArray();
    }

    private static String readText(InputStream in, int limit) throws IOException {
        return new String(readBytes(in, limit), StandardCharsets.UTF_8);
    }

    /**
     * Извлекает {@code full-path} первого {@code rootfile} из container.xml.
     * Парсер XXE-безопасен: DTD и внешние сущности запрещены, XInclude/Schema
     * отключены — container.xml недоверенного архива никогда не должен
     * обращаться к сети или файловой системе.
     */
    private static String parseRootfile(byte[] containerBytes) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);
            factory.setNamespaceAware(true);
            Document document = factory.newDocumentBuilder().parse(
                    new java.io.ByteArrayInputStream(containerBytes));
            NodeList rootfiles = document.getElementsByTagNameNS("*", "rootfile");
            for (int i = 0; i < rootfiles.getLength(); i++) {
                Element el = (Element) rootfiles.item(i);
                String fullPath = el.getAttribute("full-path");
                if (fullPath != null && !fullPath.isBlank()) {
                    assertSafePath(fullPath);
                    return fullPath;
                }
            }
            throw new BusinessException("Invalid EPUB container.xml: no rootfile declared");
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException("Invalid EPUB container.xml", e);
        }
    }
}
