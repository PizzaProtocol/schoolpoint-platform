package ru.ildar.schoolpoint.education.domain.document;

import ru.ildar.schoolpoint.media.domain.model.AssetType;

import java.util.Map;
import java.util.Optional;

/**
 * Canonical mapping {@code BlockType → ожидаемый AssetType} (Phase 5.2).
 * <p>
 * Единственное место соответствия (не размазано по сервисам; универсальное
 * правило {@code blockType.name() == assetType.name()} намеренно НЕ
 * используется — {@code PDF → FILE} и {@code EPUB → FILE} являются явными
 * исключениями, отдельных {@code PDF}/{@code EPUB} AssetType нет). Блоки
 * без media-ссылок и {@code VIDEO} (блока нет в {@link BlockType}) mapping
 * не имеют — {@link #expectedFor} возвращает {@code Optional.empty()}.
 */
public final class BlockAssetTypes {

    private static final Map<BlockType, AssetType> EXPECTED = Map.of(
            BlockType.IMAGE, AssetType.IMAGE,
            BlockType.FILE, AssetType.FILE,
            BlockType.PDF, AssetType.FILE,
            BlockType.EPUB, AssetType.FILE,
            BlockType.AUDIO, AssetType.AUDIO);

    private BlockAssetTypes() {
    }

    public static Optional<AssetType> expectedFor(BlockType type) {
        return Optional.ofNullable(type == null ? null : EXPECTED.get(type));
    }
}
