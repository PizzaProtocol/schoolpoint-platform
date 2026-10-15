package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * PREPARED, NOT RUN (запуск запрещён рамками задачи):
 * {@code ./mvnw -Dtest=EpubBlockValidatorTest test}.
 *
 * Валидатор EPUB-блока: обязательный assetId (UUID), опциональные title /
 * initialEpubLocation с лимитами. PDF-поля здесь не проверяются — их
 * отклоняет JSON Schema (block-epub.json, additionalProperties: false),
 * см. DocumentSchemaContractTest#epubBlockContract.
 */
@DisplayName("EpubBlockValidator: минимальная модель EPUB-блока")
class EpubBlockValidatorTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String ASSET_ID = "a1b2c3d4-1111-4222-8333-444455556666";
    private static final EpubBlockValidator VALIDATOR = new EpubBlockValidator();

    @Test
    @DisplayName("Минимальный блок (только assetId) валиден")
    void minimalBlockIsValid() {
        assertThatCode(() -> VALIDATOR.validate(json("{\"assetId\": \"%s\"}".formatted(ASSET_ID))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Полный блок (title + initialEpubLocation) валиден")
    void fullBlockIsValid() {
        assertThatCode(() -> VALIDATOR.validate(json(
                "{\"assetId\": \"%s\", \"title\": \"Книга\", \"initialEpubLocation\": \"epubcfi(/6/2)\"}"
                        .formatted(ASSET_ID))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Отсутствующий или пустой assetId отклоняется")
    void missingAssetIdRejected() {
        assertThatThrownBy(() -> VALIDATOR.validate(json("{}")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("assetId");
        assertThatThrownBy(() -> VALIDATOR.validate(json("{\"assetId\": \"\"}")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> VALIDATOR.validate(json("{\"assetId\": \"   \"}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Не-UUID assetId отклоняется")
    void nonUuidAssetIdRejected() {
        assertThatThrownBy(() -> VALIDATOR.validate(json("{\"assetId\": \"not-a-uuid\"}")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("UUID");
    }

    @Test
    @DisplayName("Слишком длинная initialEpubLocation отклоняется (лимит DocumentLimits)")
    void tooLongInitialLocationRejected() {
        String tooLong = "x".repeat(DocumentLimits.MAX_EPUB_LOCATION_LENGTH + 1);
        assertThatThrownBy(() -> VALIDATOR.validate(json(
                "{\"assetId\": \"%s\", \"initialEpubLocation\": \"%s\"}".formatted(ASSET_ID, tooLong))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("initialEpubLocation");
    }

    @Test
    @DisplayName("EPUB зарегистрирован как enabled/publishable/meaningful")
    void epubRegistered() {
        BlockDefinition definition = BlockRegistry.definition(BlockType.EPUB);
        assertThat(definition.isSupported()).isTrue();
        assertThat(definition.publishable()).isTrue();
        assertThat(definition.meaningful()).isTrue();
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
