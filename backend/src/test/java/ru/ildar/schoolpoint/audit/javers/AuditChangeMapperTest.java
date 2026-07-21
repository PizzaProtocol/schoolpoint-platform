package ru.ildar.schoolpoint.audit.javers;

import org.javers.core.Javers;
import org.javers.core.JaversBuilder;
import org.javers.core.diff.Diff;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.audit.annotation.AuditIgnore;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class AuditChangeMapperTest {

    private Javers javers;
    private AuditChangeMapper mapper;

    @BeforeEach
    void setUp() {
        javers = JaversBuilder.javers()
            .registerValue(BigDecimal.class, (a, b) -> a.compareTo(b) == 0)
            .withInitialChanges(false)
            .withTerminalChanges(false)
            .build();
        mapper = new AuditChangeMapper();
    }

    @Test
    void simpleStringChange() {
        var before = new SimpleBean("old", 42);
        var after = new SimpleBean("new", 42);

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertEquals(1, changes.size());
        assertEquals("name", changes.get(0).field());
        assertEquals("old", changes.get(0).oldValue());
        assertEquals("new", changes.get(0).newValue());
    }

    @Test
    void allFieldsChanged() {
        var before = new SimpleBean("old", 10);
        var after = new SimpleBean("new", 20);

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertEquals(2, changes.size());
    }

    @Test
    void noChanges() {
        var obj = new SimpleBean("same", 42);
        Diff diff = javers.compare(obj, obj);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertTrue(changes.isEmpty());
    }

    @Test
    void nullBefore() {
        SimpleBean after = new SimpleBean("test", 1);
        Diff diff = javers.compare(null, after);
        // JaVers без withInitialChanges может не генерировать NewObject
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());
        // Случай null before/after обрабатывается в JaVersAuditDiffService
        assertNotNull(changes);
    }

    @Test
    void nullAfter() {
        SimpleBean before = new SimpleBean("test", 1);
        Diff diff = javers.compare(before, null);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());
        assertNotNull(changes);
    }

    @Test
    void nestedObjectChange() {
        var before = new NestedBean(new SimpleBean("inner", 1));
        var after = new NestedBean(new SimpleBean("changed", 1));

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertFalse(changes.isEmpty());
        assertTrue(changes.stream().anyMatch(c -> c.field().contains("inner")));
    }

    @Test
    void listChange() {
        var before = new ListBean(List.of("a", "b", "c"));
        var after = new ListBean(List.of("a", "x", "c"));

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertFalse(changes.isEmpty());
    }

    @Test
    void setChange() {
        var before = new SetBean(new HashSet<>(Set.of("a", "b")));
        var after = new SetBean(new HashSet<>(Set.of("a", "c")));

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertFalse(changes.isEmpty());
    }

    @Test
    void mapChange() {
        Map<String, String> beforeMap = new HashMap<>();
        beforeMap.put("key1", "val1");
        Map<String, String> afterMap = new HashMap<>();
        afterMap.put("key1", "val2");
        afterMap.put("key3", "val3");

        var before = new MapBean(beforeMap);
        var after = new MapBean(afterMap);

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertFalse(changes.isEmpty());
    }

    @Test
    void enumChange() {
        var before = new EnumBean(Status.ACTIVE);
        var after = new EnumBean(Status.INACTIVE);

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertEquals(1, changes.size());
    }

    @Test
    void uuidChange() {
        UUID id1 = UUID.randomUUID();
        UUID id2 = UUID.randomUUID();
        var before = new UuidBean(id1);
        var after = new UuidBean(id2);

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertEquals(1, changes.size());
    }

    @Test
    void instantChange() {
        Instant t1 = Instant.now();
        Instant t2 = t1.plusSeconds(60);
        var before = new TemporalBean(t1, null, null);
        var after = new TemporalBean(t2, null, null);

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertEquals(1, changes.size());
    }

    @Test
    void bigDecimalChange() {
        var before = new BigDecimalBean(new BigDecimal("10.00"));
        var after = new BigDecimalBean(new BigDecimal("20.00"));

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertEquals(1, changes.size());
    }

    @Test
    void bigDecimalEqualValues() {
        var before = new BigDecimalBean(new BigDecimal("10.00"));
        var after = new BigDecimalBean(new BigDecimal("10.0"));

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertTrue(changes.isEmpty(), "10.00 and 10.0 should be equal");
    }

    @Test
    void auditIgnoreField() {
        var before = new IgnoredFieldBean("visible", "secret1");
        var after = new IgnoredFieldBean("visible_changed", "secret2");

        Diff diff = javers.compare(before, after);
        List<ContentDetails.FieldChange> changes = mapper.toFieldChanges(diff.getChanges());

        assertTrue(changes.stream().noneMatch(c -> c.field().equals("hiddenField")),
            "changes should not contain @AuditIgnore field");
        assertTrue(changes.stream().anyMatch(c -> c.field().equals("visibleField")),
            "changes should contain non-ignored field");
    }

    // ── Test beans ──

    record SimpleBean(String name, int value) {}
    record NestedBean(SimpleBean inner) {}
    record ListBean(List<String> items) {}
    record SetBean(Set<String> tags) {}
    record MapBean(Map<String, String> metadata) {}
    record EnumBean(Status status) {}
    record UuidBean(UUID id) {}
    record TemporalBean(Instant instant, LocalDate date, LocalDateTime dateTime) {}
    record BigDecimalBean(BigDecimal amount) {}
    record CircularBean(String name, CircularBean sibling) {}

    enum Status { ACTIVE, INACTIVE }

    static class IgnoredFieldBean {
        private String visibleField;
        @AuditIgnore
        private String hiddenField;

        IgnoredFieldBean(String visibleField, String hiddenField) {
            this.visibleField = visibleField;
            this.hiddenField = hiddenField;
        }

        public String getVisibleField() { return visibleField; }
        public String getHiddenField() { return hiddenField; }
    }
}
