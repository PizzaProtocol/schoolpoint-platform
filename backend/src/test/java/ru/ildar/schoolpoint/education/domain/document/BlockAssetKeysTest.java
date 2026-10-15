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

    @Test
    @DisplayName("extractTyped сохраняет связь BlockType → storageKey (IMAGE/FILE/AUDIO/PDF)")
    void typedExtractionPreservesBlockTypes() {
        List<BlockAssetReference> references = BlockAssetKeys.extractTyped(json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "11111111-1111-4111-8111-111111111111", "type": "IMAGE", "version": 1, "data": {
                    "assetId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}},
                  {"id": "22222222-2222-4222-8222-222222222222", "type": "FILE", "version": 1, "data": {
                    "assetId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "title": "doc"}},
                  {"id": "33333333-3333-4333-8333-333333333333", "type": "AUDIO", "version": 1, "data": {
                    "assetId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc"}},
                  {"id": "44444444-4444-4433-8433-444444444444", "type": "PDF", "version": 1, "data": {
                    "assetId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd", "title": "lecture.pdf",
                    "fields": [], "annotations": []}},
                  {"id": "55555555-5555-4533-8533-555555555555", "type": "TEXT", "version": 1, "data": {
                    "children": []}}
                ]}
                """));

        assertThat(references).containsExactly(
                new BlockAssetReference(BlockType.IMAGE, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
                new BlockAssetReference(BlockType.FILE, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
                new BlockAssetReference(BlockType.AUDIO, "cccccccc-cccc-4ccc-8ccc-cccccccccccc"),
                new BlockAssetReference(BlockType.PDF, "dddddddd-dddd-4ddd-8ddd-dddddddddddd"));
    }

    @Test
    @DisplayName("extractTyped пропускает блоки без assetId и дубликаты сохраняет (дедупликация — задача validation)")
    void typedExtractionSkipsEmptyAndKeepsDuplicates() {
        List<BlockAssetReference> references = BlockAssetKeys.extractTyped(json("""
                {"schemaVersion": 1, "blocks": [
                  {"id": "11111111-1111-4111-8111-111111111111", "type": "AUDIO", "version": 1, "data": {}},
                  {"id": "22222222-2222-4222-8222-222222222222", "type": "IMAGE", "version": 1, "data": {
                    "assetId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}},
                  {"id": "33333333-3333-4333-8333-333333333333", "type": "AUDIO", "version": 1, "data": {
                    "assetId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}}
                ]}
                """));

        assertThat(references).containsExactly(
                new BlockAssetReference(BlockType.IMAGE, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
                new BlockAssetReference(BlockType.AUDIO, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"));
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
