package ru.ildar.schoolpoint.audit.javers;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.javers.core.Javers;
import org.javers.core.JaversBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class JaVersAuditDiffServiceTest {

    private JaVersAuditDiffService service;

    @BeforeEach
    void setUp() {
        Javers javers = JaversBuilder.javers()
            .registerValue(java.math.BigDecimal.class, (a, b) -> a.compareTo(b) == 0)
            .withInitialChanges(false)
            .withTerminalChanges(false)
            .build();
        AuditChangeMapper mapper = new AuditChangeMapper();
        ObjectMapper objectMapper = new ObjectMapper();
        objectMapper.findAndRegisterModules();
        service = new JaVersAuditDiffService(javers, mapper, objectMapper);
    }

    @Test
    void compareSimpleObject() {
        var before = new TestEntity(1L, "old", 10);
        var after = new TestEntity(1L, "new", 20);

        List<ContentDetails.FieldChange> changes = service.compare(before, after);

        assertFalse(changes.isEmpty());
        assertEquals(2, changes.size());
    }

    @Test
    void compareSameObject() {
        var entity = new TestEntity(1L, "same", 42);
        List<ContentDetails.FieldChange> changes = service.compare(entity, entity);

        assertTrue(changes.isEmpty());
    }

    @Test
    void compareNullBefore() {
        var after = new TestEntity(1L, "test", 1);
        List<ContentDetails.FieldChange> changes = service.compare(null, after);

        assertFalse(changes.isEmpty());
    }

    @Test
    void compareNullAfter() {
        var before = new TestEntity(1L, "test", 1);
        List<ContentDetails.FieldChange> changes = service.compare(before, null);

        assertFalse(changes.isEmpty());
    }

    @Test
    void compareBothNull() {
        List<ContentDetails.FieldChange> changes = service.compare(null, null);
        assertTrue(changes.isEmpty());
    }

    @Test
    void snapshotNonNull() {
        var entity = new TestEntity(1L, "snapshot", 42);
        Map<String, Object> snap = service.snapshot(entity);

        assertNotNull(snap);
        assertFalse(snap.isEmpty());
    }

    @Test
    void snapshotNull() {
        Map<String, Object> snap = service.snapshot(null);
        assertTrue(snap.isEmpty());
    }

    @Test
    void compareWithCollections() {
        var before = new CollectionEntity(List.of("a", "b"), Set.of("x"), Map.of("k1", "v1"));
        var after = new CollectionEntity(List.of("a", "c"), Set.of("x", "y"), Map.of("k1", "v2", "k2", "v3"));

        List<ContentDetails.FieldChange> changes = service.compare(before, after);

        assertFalse(changes.isEmpty());
    }

    @Test
    void compareWithEnum() {
        var before = new EnumEntity(TestStatus.ACTIVE);
        var after = new EnumEntity(TestStatus.INACTIVE);

        List<ContentDetails.FieldChange> changes = service.compare(before, after);

        assertEquals(1, changes.size());
    }

    @Test
    void snapshotWithCollections() {
        var entity = new CollectionEntity(List.of("a", "b"), Set.of("x", "y"), Map.of("k1", "v1"));
        Map<String, Object> snap = service.snapshot(entity);

        assertNotNull(snap);
        assertFalse(snap.isEmpty());
    }

    // ── Test support classes ──

    record TestEntity(Long id, String name, int value) {}
    record CollectionEntity(List<String> items, Set<String> tags, Map<String, String> metadata) {}
    record EnumEntity(TestStatus status) {}

    enum TestStatus { ACTIVE, INACTIVE, PENDING }
}
