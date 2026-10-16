package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentValidationService;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("PDF-блок урока: структурная валидация и meaningful-политика")
class PdfBlockValidationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final String ASSET_ID = "a1b2c3d4-1111-2222-3333-444455556666";
    private static final String FIELD_ID = "b1b2c3d4-1111-2222-3333-444455556666";
    private static final String ANN_ID = "c1b2c3d4-1111-2222-3333-444455556666";

    @Test
    @DisplayName("Полный PDF-блок (fields + annotations + мета) проходит validateContent")
    void fullPdfBlockPasses() {
        assertThatCode(() -> validate(json(document("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "position": {"x": 5, "y": 6}, "data": %s}
                """.formatted(pdfData())))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Минимальный PDF-блок (только assetId) проходит")
    void minimalPdfBlockPasses() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s"}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("PDF-блок зарегистрирован как enabled/publishable/meaningful")
    void pdfBlockIsRegistered() {
        BlockDefinition definition = BlockRegistry.definition(BlockType.PDF);
        assertThat(definition.isSupported()).isTrue();
        assertThat(definition.meaningful()).isTrue();
    }

    @Test
    @DisplayName("PDF без assetId отклоняется")
    void missingAssetIdRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {}}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("assetId");
    }

    @Test
    @DisplayName("PDF с не-UUID assetId отклоняется")
    void nonUuidAssetIdRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "not-a-uuid"}}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("UUID");
    }

    @Test
    @DisplayName("Поле с pageIndex >= pageCount отклоняется (stale страница)")
    void fieldPageIndexBeyondPageCountRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "pageCount": 2,
                  "fields": [{"id": "%s", "pageIndex": 5, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "stale"}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("pageCount");
    }

    @Test
    @DisplayName("Аннотация с pageIndex >= pageCount отклоняется")
    void annotationPageIndexBeyondPageCountRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "pageCount": 1,
                  "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 3, "type": "PENCIL", "color": "#000000", "opacity": 1, "width": 1.5,
                    "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}], "sortOrder": 0}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("pageCount");
    }

    @Test
    @DisplayName("initialPageIndex >= pageCount отклоняется")
    void initialPageIndexBeyondPageCountRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "pageCount": 2, "initialPageIndex": 7, "fields": [], "annotations": []}}
                """.formatted(ASSET_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("initialPageIndex");
    }

    @Test
    @DisplayName("TEXT_BOX без текста отклоняется")
    void textBoxWithoutTextRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s",
                  "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "TEXT_BOX", "color": "#000000", "opacity": 1,
                    "text": "  ", "fontSize": 16, "points": [{"x": 1, "y": 2}], "sortOrder": 0}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("TEXT_BOX");
    }

    @Test
    @DisplayName("Неизвестный тип поля отклоняется (generic-контракт: только TEXT/CHECKBOX)")
    void unknownFieldTypeRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s",
                  "fields": [{"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "SIGNATURE", "name": "sig"}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("fieldType");
    }

    @Test
    @DisplayName("Авторская типографика поля (fontSize/textColor) проходит validateContent")
    void fieldTypographyPasses() {
        assertThatCode(() -> validate(json(document("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "position": {"x": 5, "y": 6}, "data": {
                  "assetId": "%s",
                  "fields": [{"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "a",
                    "fontSize": 12, "textColor": "#ff0000"}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID)))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Неположительный fontSize поля отклоняется")
    void fieldNonPositiveFontSizeRejected() {
        assertThatThrownBy(() -> validate(json(document("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "position": {"x": 5, "y": 6}, "data": {
                  "assetId": "%s",
                  "fields": [{"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "a",
                    "fontSize": 0}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID)))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("fontSize");
    }

    @Test
    @DisplayName("Пустой textColor поля отклоняется")
    void fieldBlankTextColorRejected() {
        assertThatThrownBy(() -> validate(json(document("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "position": {"x": 5, "y": 6}, "data": {
                  "assetId": "%s",
                  "fields": [{"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "a",
                    "textColor": "   "}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID)))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("textColor");
    }

    @Test
    @DisplayName("Дублирующиеся id полей отклоняются")
    void duplicateFieldIdsRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s",
                  "fields": [
                    {"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "a"},
                    {"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "b"}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID, FIELD_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("duplicated");
    }

    @Test
    @DisplayName("Превышение лимита полей отклоняется")
    void tooManyFieldsRejected() {
        StringBuilder fields = new StringBuilder("[");
        for (int i = 0; i <= DocumentLimits.MAX_PDF_FIELDS_PER_BLOCK; i++) {
            if (i > 0) {
                fields.append(',');
            }
            fields.append("""
                    {"id": "%s", "pageIndex": 0, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "f%d"}
                    """.formatted(FIELD_ID, i));
        }
        fields.append(']');
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": %s, "annotations": []}}
                """.formatted(ASSET_ID, fields))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("max count");
    }

    @Test
    @DisplayName("Невалидная геометрия (строка вместо числа) отклоняется")
    void nonNumericGeometryRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s",
                  "fields": [{"id": "%s", "pageIndex": 0, "rect": {"x": "left", "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "a"}],
                  "annotations": []}}
                """.formatted(ASSET_ID, FIELD_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("finite number");
    }

    @Test
    @DisplayName("Meaningful: PDF с assetId содержателен, без — нет")
    void meaningfulPolicy() {
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s"}}
                """.formatted(ASSET_ID)))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": ""}}
                """))).isFalse();
    }

    @Test
    @DisplayName("BlockAssetKeys извлекает assetId PDF-блока (ownership guard)")
    void assetKeysExtractPdfAssetId() {
        List<String> keys = BlockAssetKeys.extract(json("""
                {"blocks": [
                  {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": %s},
                  {"id": "d1b2c3d4-1111-2222-3333-444455556667", "type": "TEXT", "version": 1, "data": {"children": []}}
                ]}
                """.formatted(pdfData())));
        assertThat(keys).containsExactly(ASSET_ID);
    }

    @Test
    @DisplayName("Legacy-документ без PDF проходит как раньше (регрессия)")
    void legacyDocumentWithoutPdfPasses() {
        assertThatCode(() -> validate(json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {"children": [{"type": "text", "text": "hi"}]}}
                ]}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("pageCount: границы 1 и 2000 проходят, 0/2001/-1/дробь отклоняются")
    void pageCountBoundaries() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "pageCount": 1}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "pageCount": 2000}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        for (String pageCount : List.of("0", "-1", "2001", "1.5")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "pageCount": %s}}
                    """.formatted(ASSET_ID, pageCount))))
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    @Test
    @DisplayName("pageCount за пределами long отклоняется через BlockValidationException (без переполнения)")
    void pageCountBeyondLongRejected() {
        // 18446744073709551621 = 2^64 + 5: старый asLong() давал 5 (в диапазоне) —
        // прямое доказательство обхода без точной проверки.
        for (String pageCount : List.of(
                "9223372036854775807",
                "9223372036854775808",
                "18446744073709551621",
                "123456789012345678901234567890")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "pageCount": %s}}
                    """.formatted(ASSET_ID, pageCount))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("pageCount");
        }
    }

    @Test
    @DisplayName("sourcePageIndices: границы 0/1999 проходят; огромные, отрицательные и дубли отклоняются")
    void sourcePageIndicesBoundaries() {
        // 18446744073709551616 = 2^64: старый asLong() давал 0 (в диапазоне).
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "sourcePageIndices": [0, 1999]}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        for (String entry : List.of(
                "9223372036854775807",
                "9223372036854775808",
                "18446744073709551616",
                "123456789012345678901234567890",
                "-1",
                "2000",
                "1.5")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "sourcePageIndices": [%s]}}
                    """.formatted(ASSET_ID, entry))))
                    .isInstanceOf(BlockValidationException.class);
        }
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "pageCount": 2, "sourcePageIndices": [2]}}
                """.formatted(ASSET_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("pageCount");
    }

    @Test
    @DisplayName("initialPageIndex: 1999 проходит; огромные, дробные и отрицательные отклоняются")
    void initialPageIndexBoundaries() {
        // 18446744073709551623 = 2^64 + 7: старый asLong() давал 7 (в диапазоне).
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "initialPageIndex": 1999}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        for (String entry : List.of(
                "9223372036854775807",
                "9223372036854775808",
                "18446744073709551623",
                "123456789012345678901234567890",
                "-1",
                "2000",
                "0.5")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "initialPageIndex": %s}}
                    """.formatted(ASSET_ID, entry))))
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    @Test
    @DisplayName("pageIndex поля и аннотации за пределами long отклоняется (без переполнения)")
    void pageIndexBeyondLongRejected() {
        // 18446744073709551616 = 2^64: старый asLong() давал 0 (в диапазоне).
        for (String entry : List.of(
                "9223372036854775808",
                "18446744073709551616",
                "123456789012345678901234567890")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                      "assetId": "%s",
                      "fields": [{"id": "%s", "pageIndex": %s, "rect": {"x": 1, "y": 2, "width": 10, "height": 8}, "fieldType": "TEXT", "name": "a"}],
                      "annotations": []}}
                    """.formatted(ASSET_ID, FIELD_ID, entry))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("pageIndex");
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                      "assetId": "%s", "fields": [],
                      "annotations": [{"id": "%s", "pageIndex": %s, "type": "PENCIL", "color": "#000000", "opacity": 1, "sortOrder": 0}]}}
                    """.formatted(ASSET_ID, ANN_ID, entry))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("pageIndex");
        }
    }

    @Test
    @DisplayName("sortOrder: неотрицательные целые (включая значения за пределами long) проходят; остальные отклоняются")
    void sortOrderBoundaries() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "PENCIL", "color": "#000000", "opacity": 1, "sortOrder": 9223372036854775808}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .doesNotThrowAnyException();
        for (String entry : List.of("-1", "1.5", "\"0\"")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                      "assetId": "%s", "fields": [],
                      "annotations": [{"id": "%s", "pageIndex": 0, "type": "PENCIL", "color": "#000000", "opacity": 1, "sortOrder": %s}]}}
                    """.formatted(ASSET_ID, ANN_ID, entry))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("sortOrder");
        }
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "PENCIL", "color": "#000000", "opacity": 1}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("sortOrder");
    }

    @Test
    @DisplayName("title: отсутствие/null/пустая/максимальная проходят; переполнение и нестроковые отклоняются")
    void titleStrictValidation() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s"}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "title": null}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "title": ""}}
                """.formatted(ASSET_ID))))
                .doesNotThrowAnyException();
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "title": "%s"}}
                """.formatted(ASSET_ID, "a".repeat(DocumentLimits.MAX_PDF_TITLE_LENGTH)))))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "title": "%s"}}
                """.formatted(ASSET_ID, "a".repeat(DocumentLimits.MAX_PDF_TITLE_LENGTH + 1)))))
                .isInstanceOf(BlockValidationException.class);
        for (String title : List.of("42", "true", "[\"a\"]", "{\"t\": \"a\"}")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {"assetId": "%s", "title": %s}}
                    """.formatted(ASSET_ID, title))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("title");
        }
    }

    @Test
    @DisplayName("annotation.fontSize: отсутствие/null проходят; ноль и отрицательные отклоняются; верхней границы контракт не задаёт")
    void annotationFontSizeBoundaries() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "TEXT_BOX", "color": "#000000", "opacity": 1,
                    "text": "hi", "points": [{"x": 1, "y": 2}], "sortOrder": 0}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .doesNotThrowAnyException();
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "TEXT_BOX", "color": "#000000", "opacity": 1,
                    "text": "hi", "fontSize": null, "points": [{"x": 1, "y": 2}], "sortOrder": 0}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .doesNotThrowAnyException();
        for (String fontSize : List.of("0", "-5")) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                      "assetId": "%s", "fields": [],
                      "annotations": [{"id": "%s", "pageIndex": 0, "type": "TEXT_BOX", "color": "#000000", "opacity": 1,
                        "text": "hi", "fontSize": %s, "points": [{"x": 1, "y": 2}], "sortOrder": 0}]}}
                    """.formatted(ASSET_ID, ANN_ID, fontSize))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("fontSize");
        }
    }

    @Test
    @DisplayName("Геометрия аннотаций: отсутствующие/пустые points и rects допустимы (схема не требует их ни для одного типа)")
    void annotationGeometryOptionalPerSchema() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "PENCIL", "color": "#000000", "opacity": 1, "sortOrder": 0}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .doesNotThrowAnyException();
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "d1b2c3d4-1111-2222-3333-444455556666", "type": "PDF", "version": 1, "data": {
                  "assetId": "%s", "fields": [],
                  "annotations": [{"id": "%s", "pageIndex": 0, "type": "HIGHLIGHT", "color": "#eab308", "opacity": 0.35,
                    "points": [], "rects": [], "sortOrder": 0}]}}
                """.formatted(ASSET_ID, ANN_ID))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Не конечная координата (NaN) отклоняется через BlockValidationException")
    void nonFiniteCoordinateRejected() {
        ObjectNode data = MAPPER.createObjectNode();
        data.put("assetId", ASSET_ID);
        ArrayNode annotations = data.putArray("annotations");
        ObjectNode annotation = annotations.addObject();
        annotation.put("id", ANN_ID);
        annotation.put("pageIndex", 0);
        annotation.put("type", "PENCIL");
        annotation.put("color", "#000000");
        annotation.put("opacity", 1);
        annotation.put("sortOrder", 0);
        ArrayNode points = annotation.putArray("points");
        ObjectNode point = points.addObject();
        point.put("x", Double.NaN);
        point.put("y", 2);
        assertThatThrownBy(() -> new PdfBlockValidator().validate(data))
                .isInstanceOf(BlockValidationException.class);
    }

    private static String pdfData() {
        return """
                {"assetId": "%s", "title": "Лекция 1", "pageCount": 3, "initialPageIndex": 1,
                 "fields": [{"id": "%s", "pageIndex": 1, "rect": {"x": 10, "y": 20, "width": 100, "height": 15},
                   "fieldType": "TEXT", "name": "Фамилия", "required": true, "value": "Иванов"}],
                 "annotations": [{"id": "%s", "pageIndex": 0, "type": "PENCIL", "color": "#000000", "opacity": 1, "width": 1.5,
                   "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}], "sortOrder": 0}]}
                """.formatted(ASSET_ID, FIELD_ID, ANN_ID);
    }

    private static String document(String block) {
        return """
                {"schemaVersion": 1, "blocks": [%s]}
                """.formatted(block);
    }

    private static void validate(JsonNode document) {
        new LessonDocumentValidationService().validateContent(document);
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
