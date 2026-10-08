package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("BlockAssetKeys: извлечение asset-ссылок для MediaAssetOwnershipGuard")
class BlockAssetKeysTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final String PDF_ASSET = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    private static final String IMAGE_ASSET = "11111111-1111-1111-1111-111111111111";

    @Test
    @DisplayName("PDF-блок: data.assetId извлекается (Phase 3: ownership при save/publish)")
    void pdfAssetIdExtracted() {
        List<String> keys = BlockAssetKeys.extract(json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "22222222-2222-2222-2222-222222222222", "type": "PDF", "version": 1, "data": {
                    "assetId": "%s", "title": "lecture.pdf", "fields": [], "annotations": []}}
                ]}
                """.formatted(PDF_ASSET)));

        assertThat(keys).containsExactly(PDF_ASSET);
    }

    @Test
    @DisplayName("IMAGE-прецедент не сломан: assetId извлекается как раньше")
    void imageAssetIdStillExtracted() {
        List<String> keys = BlockAssetKeys.extract(json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "33333333-3333-3333-3333-333333333333", "type": "IMAGE", "version": 1, "data": {
                    "assetId": "%s"}}
                ]}
                """.formatted(IMAGE_ASSET)));

        assertThat(keys).containsExactly(IMAGE_ASSET);
    }

    @Test
    @DisplayName("Блоки без asset-ссылок (TEXT) ничего не извлекают")
    void blocksWithoutAssetsExtractNothing() {
        List<String> keys = BlockAssetKeys.extract(json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "44444444-4444-4444-4444-444444444444", "type": "TEXT", "version": 1, "data": {
                    "children": []}}
                ]}
                """));

        assertThat(keys).isEmpty();
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
