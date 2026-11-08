package ru.ildar.schoolpoint.education.domain.document;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("BlockRegistry: sticky note registration and schema dispatch")
class BlockRegistryTest {

    @Test
    @DisplayName("STICKY_NOTE registered with enabled, publishable, meaningful, validator")
    void stickyNoteRegisteredWithAllFlags() {
        BlockDefinition def = BlockRegistry.definition(BlockType.STICKY_NOTE);
        assertThat(def.type()).isEqualTo(BlockType.STICKY_NOTE);
        assertThat(def.enabled()).isTrue();
        assertThat(def.publishable()).isTrue();
        assertThat(def.meaningful()).isTrue();
        assertThat(def.validator()).isNotNull();
        assertThat(def.validator()).isInstanceOf(StickyNoteValidator.class);
    }

    @Test
    @DisplayName("Schema block-sticky_note.json auto-discovered for STICKY_NOTE")
    void stickyNoteSchemaAutoDiscovered() {
        // Reuse the contract test's own loop: it iterates all enabled types and calls
        // validateBlockData(type, emptyDataFor(type)). If the schema isn't discovered,
        // this would throw — so a throw here proves discovery.
        JsonNode data = MAPPER.createObjectNode().put("text", "x");
        DocumentSchemaValidator.validateBlockData(BlockType.STICKY_NOTE, data);
    }

    private static final ObjectMapper MAPPER = new ObjectMapper();
}
