package ru.ildar.schoolpoint.education.domain.document;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.media.domain.model.AssetType;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("BlockAssetTypes: canonical mapping BlockType → AssetType")
class BlockAssetTypesTest {

    @Test
    @DisplayName("IMAGE → IMAGE")
    void imageMapsToImage() {
        assertThat(BlockAssetTypes.expectedFor(BlockType.IMAGE)).contains(AssetType.IMAGE);
    }

    @Test
    @DisplayName("FILE → FILE")
    void fileMapsToFile() {
        assertThat(BlockAssetTypes.expectedFor(BlockType.FILE)).contains(AssetType.FILE);
    }

    @Test
    @DisplayName("PDF → FILE (явное исключение: отдельного PDF AssetType нет)")
    void pdfMapsToFile() {
        assertThat(BlockAssetTypes.expectedFor(BlockType.PDF)).contains(AssetType.FILE);
    }

    @Test
    @DisplayName("EPUB → FILE (явное исключение: отдельного EPUB AssetType нет, прецедент PDF)")
    void epubMapsToFile() {
        assertThat(BlockAssetTypes.expectedFor(BlockType.EPUB)).contains(AssetType.FILE);
    }

    @Test
    @DisplayName("AUDIO → AUDIO")
    void audioMapsToAudio() {
        assertThat(BlockAssetTypes.expectedFor(BlockType.AUDIO)).contains(AssetType.AUDIO);
    }

    @Test
    @DisplayName("Не-media блоки mapping не имеют")
    void nonMediaBlocksHaveNoMapping() {
        assertThat(BlockAssetTypes.expectedFor(BlockType.TEXT)).isEmpty();
        assertThat(BlockAssetTypes.expectedFor(BlockType.YOUTUBE)).isEmpty();
        assertThat(BlockAssetTypes.expectedFor(BlockType.DRAWING)).isEmpty();
        assertThat(BlockAssetTypes.expectedFor(BlockType.ACTIVITY_REFERENCE)).isEmpty();
        assertThat(BlockAssetTypes.expectedFor(null)).isEmpty();
    }

    @Test
    @DisplayName("VIDEO-блока нет: lookupType('VIDEO') — null, искусственный mapping не добавляется")
    void noVideoBlock() {
        assertThat(BlockRegistry.lookupType("VIDEO")).isNull();
    }
}
