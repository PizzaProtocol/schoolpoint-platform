package ru.ildar.schoolpoint.media.domain.policy;

import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

import java.util.Map;

/**
 * Политика типов медиа-файлов (RFC 2: upload security).
 * <p>
 * Extension allowlist + magic bytes: {@code Content-Type} от браузера и
 * оригинальное имя файла не доверяются — тип определяется сервером по
 * расширению, а MIME подтверждается подписью (magic bytes) содержимого.
 */
public final class FileTypePolicy {

    private static final Map<String, AssetType> EXTENSION_TYPES = Map.ofEntries(
            Map.entry("png", AssetType.IMAGE),
            Map.entry("jpg", AssetType.IMAGE),
            Map.entry("jpeg", AssetType.IMAGE),
            Map.entry("gif", AssetType.IMAGE),
            Map.entry("webp", AssetType.IMAGE),

            Map.entry("pdf", AssetType.FILE),
            // EPUB — ZIP-контейнер книги; хранится как FILE-asset
            // (прецедент PDF → FILE, отдельного EPUB AssetType нет).
            Map.entry("epub", AssetType.FILE),
            Map.entry("txt", AssetType.FILE),
            Map.entry("md", AssetType.FILE),
            Map.entry("csv", AssetType.FILE),
            Map.entry("docx", AssetType.FILE),
            Map.entry("xlsx", AssetType.FILE),
            Map.entry("pptx", AssetType.FILE),
            Map.entry("zip", AssetType.FILE),

            Map.entry("mp4", AssetType.VIDEO),
            Map.entry("mov", AssetType.VIDEO),
            Map.entry("webm", AssetType.VIDEO),
            Map.entry("mkv", AssetType.VIDEO),

            Map.entry("mp3", AssetType.AUDIO),
            Map.entry("wav", AssetType.AUDIO),
            Map.entry("ogg", AssetType.AUDIO),
            Map.entry("m4a", AssetType.AUDIO),
            Map.entry("weba", AssetType.AUDIO));

    public static final Map<String, String> EXTENSION_MIME = Map.ofEntries(
            Map.entry("png", "image/png"),
            Map.entry("jpg", "image/jpeg"),
            Map.entry("jpeg", "image/jpeg"),
            Map.entry("gif", "image/gif"),
            Map.entry("webp", "image/webp"),
            Map.entry("pdf", "application/pdf"),
            Map.entry("epub", "application/epub+zip"),
            Map.entry("txt", "text/plain"),
            Map.entry("md", "text/markdown"),
            Map.entry("csv", "text/csv"),
            Map.entry("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            Map.entry("zip", "application/zip"),
            Map.entry("mp4", "video/mp4"),
            Map.entry("mov", "video/quicktime"),
            Map.entry("webm", "video/webm"),
            Map.entry("mkv", "video/x-matroska"),
            Map.entry("mp3", "audio/mpeg"),
            Map.entry("wav", "audio/wav"),
            Map.entry("ogg", "audio/ogg"),
            Map.entry("m4a", "audio/mp4"),
            Map.entry("weba", "audio/webm"));

    private FileTypePolicy() {
    }

    /**
     * Определяет тип актива по расширению имени файла.
     *
     * @throws BusinessException для неразрешённого расширения
     */
    public static AssetType resolveType(String extension) {
        AssetType type = extension == null ? null : EXTENSION_TYPES.get(extension.toLowerCase());
        if (type == null) {
            throw new BusinessException("File extension is not allowed: " + extension);
        }
        return type;
    }

    public static boolean isAllowedExtension(String extension) {
        return extension != null && EXTENSION_TYPES.containsKey(extension.toLowerCase());
    }

    /**
     * Проверяет первые байты файла на соответствие магии ожидаемого типа.
     * Возвращает детектированный MIME (всегда непустой при успехе).
     *
     * @throws BusinessException если содержимое не соответствует типу/расширению
     */
    public static String verifyMagicBytes(AssetType assetType, String extension, byte[] head) {
        String mime = matchMagic(assetType, head);
        if (mime == null) {
            throw new BusinessException("File content does not match allowed types (magic bytes mismatch)");
        }
        String expectedName = normalized(extension);
        // EPUB — это ZIP-контейнер: сигнатура первых байт подтверждает только
        // ZIP (matchMagic возвращает application/zip). Полная структура EPUB
        // (mimetype, container.xml, OPF) проверяется отдельно
        // (см. EpubStructureValidator) по полному потоку, а не по head.
        if ("epub".equals(expectedName) && "application/zip".equals(mime)) {
            return "application/epub+zip";
        }
        String expectedMime = expectedName == null ? null : EXTENSION_MIME.get(expectedName);
        if (expectedMime != null && !mime.equals(expectedMime)) {
            throw new BusinessException("File extension '" + extension + "' does not match its content ('" + mime + "')");
        }
        return mime;
    }

    /**
     * Подбор MIME по magic bytes первых {@code head.length} байт.
     */
    private static String matchMagic(AssetType assetType, byte[] head) {
        if (assetType == AssetType.VIDEO) {
            return matchVideo(head);
        }
        if (assetType == AssetType.AUDIO) {
            return matchAudio(head);
        }
        if (startsWith(head, new byte[]{0x1F, (byte) 0x8B})) {
            return "application/gzip";
        }
        if (startsWith(head, new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47})) {
            return "image/png";
        }
        if (startsWith(head, new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF})) {
            return "image/jpeg";
        }
        if (startsWith(head, new byte[]{0x47, 0x49, 0x46, 0x38})) {
            return "image/gif";
        }
        if (head.length >= 12 && startsWith(head, new byte[]{0x52, 0x49, 0x46, 0x46})
                && startsWith(head, new byte[]{0x57, 0x45, 0x42, 0x50}, 8)) {
            return "image/webp";
        }
        if (startsWith(head, new byte[]{0x25, 0x50, 0x44, 0x46})) {
            return "application/pdf";
        }
        if (startsWith(head, new byte[]{0x50, 0x4B, 0x03, 0x04})) {
            return "application/zip";
        }
        return null;
    }

    private static String matchVideo(byte[] head) {
        if (startsWith(head, new byte[]{0x1A, 0x45, (byte) 0xDF, (byte) 0xA3})) {
            return "video/webm";
        }
        if (head.length >= 12 && head[4] == 0x66 && head[5] == 0x74 && head[6] == 0x79 && head[7] == 0x70) {
            return "video/mp4";
        }
        return null;
    }

    /**
     * Подбор MIME аудио по сигнатуре содержимого (Phase 2: AUDIO).
     * <p>
     * Распознаются: ID3v2 / MPEG frame sync (mp3), RIFF…WAVE (wav),
     * OggS (ogg), EBML (weba — audio-only WebM), ISO Base Media
     * {@code ftyp} (m4a). Расширение {@code webm} намеренно остаётся
     * за VIDEO (обратная совместимость); WebM-аудио принимается
     * как {@code weba} — стандартное расширение audio-only WebM.
     * EBML-сигнатура не различает audio-only и video WebM первыми
     * байтами; классификация следует расширению (ограничение MVP,
     * зафиксировано в документации фазы).
     */
    private static String matchAudio(byte[] head) {
        if (head == null || head.length == 0) {
            return null;
        }
        // ID3v2: "ID3" (mp3 с тегом).
        if (startsWith(head, new byte[]{0x49, 0x44, 0x33})) {
            return "audio/mpeg";
        }
        // MPEG audio frame sync: 0xFF + старшие 3 бита следующего байта.
        if (head.length >= 2 && head[0] == (byte) 0xFF && (head[1] & (byte) 0xE0) == (byte) 0xE0) {
            return "audio/mpeg";
        }
        // WAV: "RIFF" … "WAVE" со смещением 8.
        if (startsWith(head, new byte[]{0x52, 0x49, 0x46, 0x46})
                && startsWith(head, new byte[]{0x57, 0x41, 0x56, 0x45}, 8)) {
            return "audio/wav";
        }
        // Ogg: "OggS" (ogg).
        if (startsWith(head, new byte[]{0x4F, 0x67, 0x67, 0x53})) {
            return "audio/ogg";
        }
        // EBML: 0x1A45DFA3 (weba — audio-only WebM).
        if (startsWith(head, new byte[]{0x1A, 0x45, (byte) 0xDF, (byte) 0xA3})) {
            return "audio/webm";
        }
        // ISO Base Media: "ftyp" со смещением 4 (m4a).
        if (head.length >= 8 && head[4] == 0x66 && head[5] == 0x74 && head[6] == 0x79 && head[7] == 0x70) {
            return "audio/mp4";
        }
        return null;
    }

    private static boolean startsWith(byte[] data, byte[] magic) {
        return startsWith(data, magic, 0);
    }

    private static boolean startsWith(byte[] data, byte[] magic, int offset) {
        if (data.length < offset + magic.length) {
            return false;
        }
        for (int i = 0; i < magic.length; i++) {
            if (data[offset + i] != magic[i]) {
                return false;
            }
        }
        return true;
    }

    private static String normalized(String extension) {
        return extension == null ? null : extension.toLowerCase().trim();
    }
}