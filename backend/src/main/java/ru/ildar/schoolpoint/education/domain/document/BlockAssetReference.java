package ru.ildar.schoolpoint.education.domain.document;

import java.util.Objects;

/**
 * Типизированная ссылка блока на медиа-актив (Phase 5.2).
 * <p>
 * В отличие от голого storage key ({@link BlockAssetKeys#extract}), сохраняет
 * связь {@code BlockType → storageKey} до окончания validation: один и тот же
 * asset, упомянутый несовместимыми блоками, проверяется против каждого
 * ожидания отдельно. Ожидаемый {@code AssetType} не дублируется здесь, а
 * выводится из централизованного {@link BlockAssetTypes} в момент проверки.
 */
public record BlockAssetReference(BlockType blockType, String storageKey) {

    public BlockAssetReference {
        Objects.requireNonNull(blockType, "blockType must not be null");
        Objects.requireNonNull(storageKey, "storageKey must not be null");
    }
}
