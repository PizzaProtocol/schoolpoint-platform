package ru.ildar.schoolpoint.education.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAnnotationPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAnnotationEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

@SpringBootTest
class PdfFieldUpsertIntegrationTest extends AbstractPostgresIntegrationTest {

    @MockBean
    private SchoolContext schoolContext;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PdfFieldService pdfFieldService;

    @Autowired
    private PdfExerciseFieldPersistencePort pdfFieldPort;

    @Autowired
    private PdfExerciseAnnotationPersistencePort pdfAnnotationPort;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private static final Long SCHOOL_ID = 100L;
    private Long userId;
    private Long exerciseId;
    private UUID documentId;

    @BeforeEach
    void setUp() {
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        UserEntity user = testUserFactory.createUserWithEmailAndUsername(
                "upsert-integration@test.com", "upsertint", "password123",
                "Upsert Integration Tester", RoleCode.CONTENT_MANAGER);
        userId = user.getId();

        Exercise exercise = new Exercise(
                "EX-UP-1", "Upsert Exercise", "desc",
                ExerciseType.QUIZ, 10, null,
                null, SCHOOL_ID, userId);
        entityManager.persist(exercise);
        entityManager.flush();
        exerciseId = exercise.getId();

        MediaAsset asset = new MediaAsset(
                null, AssetType.FILE, "test.pdf", UUID.randomUUID().toString(),
                "application/pdf", 1024L, "sha256dummy", userId);
        entityManager.persist(asset);
        entityManager.flush();

        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise, asset, 3, userId);
        entityManager.persist(document);
        entityManager.flush();
        documentId = document.getId();
    }

    // ── helpers ──────────────────────────────────────────────────────────

    private PdfExerciseFieldDto fieldDto(UUID id, int sortOrder, String name, double x) {
        return new PdfExerciseFieldDto(
                id, 0, sortOrder, x, 10, 50, 20, "TEXT", name, false, false,
                null, null, null, null, false, false);
    }

    private PdfExerciseAnnotationDto annotationDto(UUID id, int sortOrder, String type, String clientKey) {
        if ("PENCIL".equals(type) || "BRUSH".equals(type)) {
            return new PdfExerciseAnnotationDto(
                    id, 0, sortOrder, type, "#ef4444", 1.0, 1.5,
                    "[{\"x\":1.0,\"y\":2.0},{\"x\":3.0,\"y\":4.0}]", null, null, null, clientKey);
        } else if ("HIGHLIGHT".equals(type)) {
            return new PdfExerciseAnnotationDto(
                    id, 0, sortOrder, type, "#eab308", 0.35, null,
                    null, "[{\"x\":0,\"y\":0,\"width\":10,\"height\":10}]", null, null, clientKey);
        } else {
            return new PdfExerciseAnnotationDto(
                    id, 0, sortOrder, type, "#ef4444", 1.0, null,
                    "[{\"x\":1.0,\"y\":2.0}]", null, null, null, clientKey);
        }
    }

    private PdfExerciseAnnotationDto annotationDto(UUID id, int sortOrder, String type) {
        return annotationDto(id, sortOrder, type, null);
    }

    @Test
    @DisplayName("clientKey echoed for new fields/annotations and never used as persisted id")
    void clientKeyEchoedForNewFieldAndAnnotation() {
        PdfExerciseFieldDto field = new PdfExerciseFieldDto(
                null, 0, 0, 10, 10, 50, 20, "TEXT", "with-key", false, false,
                null, 12, "#000000", null, false, false, "local-field-1");
        List<PdfExerciseFieldDto> savedFields =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, List.of(field), userId, null);
        assertThat(savedFields).hasSize(1);
        UUID serverFieldId = savedFields.get(0).id();
        assertThat(serverFieldId).isNotNull();
        assertThat(savedFields.get(0).clientKey()).isEqualTo("local-field-1");
        assertThat(findFieldById(serverFieldId).getName()).isEqualTo("with-key");
        entityManager.flush();
        entityManager.clear();

        // Subsequent save uses the server UUID and omits clientKey.
        PdfExerciseFieldDto updated = new PdfExerciseFieldDto(
                serverFieldId, 0, 0, 10, 10, 50, 20, "TEXT", "renamed", false, false,
                null, 12, "#000000", null, false, false, null);
        List<PdfExerciseFieldDto> updatedFields =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, List.of(updated), userId, null);
        assertThat(updatedFields.get(0).id()).isEqualTo(serverFieldId);
        assertThat(updatedFields.get(0).clientKey()).isNull();
        entityManager.flush();
        entityManager.clear();

        PdfExerciseAnnotationDto annotation = annotationDto(null, 0, "PENCIL", "local-annotation-1");
        List<PdfExerciseAnnotationDto> savedAnnotations =
                pdfFieldService.bulkReplaceAnnotations(exerciseId, documentId, List.of(annotation), userId, null);
        assertThat(savedAnnotations).hasSize(1);
        assertThat(savedAnnotations.get(0).id()).isNotNull();
        assertThat(savedAnnotations.get(0).clientKey()).isEqualTo("local-annotation-1");
    }

    private List<UUID> persistedFieldIds() {
        return entityManager.createQuery(
                        "SELECT f.id FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId",
                        UUID.class)
                .setParameter("docId", documentId)
                .getResultList();
    }

    private long persistedFieldCount() {
        return entityManager.createQuery(
                        "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId",
                        Long.class)
                .setParameter("docId", documentId)
                .getSingleResult();
    }

    private long persistedAnnotationCount() {
        return entityManager.createQuery(
                        "SELECT COUNT(a) FROM PdfExerciseAnnotationEntity a WHERE a.pdfDocument.id = :docId",
                        Long.class)
                .setParameter("docId", documentId)
                .getSingleResult();
    }

    private PdfExerciseFieldEntity findFieldById(UUID id) {
        return entityManager.find(PdfExerciseFieldEntity.class, id);
    }

    /**
     * Resolves {@code answer_json} keys to actual fields of the document.
     * Returns the subset of answers whose fieldId points at a field that still
     * exists. Keys referencing deleted/unknown fields are skipped (no NPE).
     */
    private Map<String, Object> resolveAnswerJsonByFieldId(String answerJson) throws Exception {
        Map<String, Object> answers = objectMapper.readValue(
                answerJson, new TypeReference<Map<String, Object>>() {});
        List<PdfExerciseFieldEntity> fields = pdfFieldPort.findByPdfDocumentId(documentId);
        Map<UUID, PdfExerciseFieldEntity> byId = fields.stream()
                .collect(Collectors.toMap(PdfExerciseFieldEntity::getId, f -> f));
        Map<String, Object> resolved = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : answers.entrySet()) {
            try {
                UUID fieldId = UUID.fromString(entry.getKey());
                if (byId.containsKey(fieldId)) {
                    resolved.put(entry.getKey(), entry.getValue());
                }
            } catch (IllegalArgumentException e) {
                // not a UUID key — not a field reference
            }
        }
        return resolved;
    }

    // ── E1.1.1 / E1.1.2 / E1.1.3 — field upsert ─────────────────────────

    @Test
    @DisplayName("fieldIdsAreStableAcrossSaves — id preserved on repeated save")
    void fieldIdsAreStableAcrossSaves() {
        List<PdfExerciseFieldDto> first = List.of(
                fieldDto(null, 0, "alpha", 10),
                fieldDto(null, 1, "beta", 20),
                fieldDto(null, 2, "gamma", 30));
        List<PdfExerciseFieldDto> firstResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, first, userId, null);
        List<UUID> firstIds = firstResult.stream()
                .map(PdfExerciseFieldDto::id)
                .collect(Collectors.toList());
        assertThat(firstIds).hasSize(3).doesNotContainNull();

        // Second save with the same ids — every id must be preserved (updated in place).
        List<PdfExerciseFieldDto> second = List.of(
                fieldDto(firstIds.get(0), 0, "alpha-changed", 11),
                fieldDto(firstIds.get(1), 1, "beta-changed", 21),
                fieldDto(firstIds.get(2), 2, "gamma-changed", 31));
        List<PdfExerciseFieldDto> secondResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, second, userId, null);
        List<UUID> secondIds = secondResult.stream()
                .map(PdfExerciseFieldDto::id)
                .collect(Collectors.toList());

        assertThat(secondIds).containsExactlyInAnyOrderElementsOf(firstIds);
        // No duplicates in the DB.
        assertThat(persistedFieldCount()).isEqualTo(3);
        // Labels really were updated in place.
        assertThat(findFieldById(firstIds.get(0)).getName()).isEqualTo("alpha-changed");
        assertThat(findFieldById(firstIds.get(1)).getName()).isEqualTo("beta-changed");
        assertThat(findFieldById(firstIds.get(2)).getName()).isEqualTo("gamma-changed");
    }

    @Test
    @DisplayName("annotationIdsAreStableAcrossSaves — id preserved on repeated save")
    void annotationIdsAreStableAcrossSaves() {
        List<PdfExerciseAnnotationDto> first = List.of(
                annotationDto(null, 0, "PENCIL"),
                annotationDto(null, 1, "HIGHLIGHT"));
        List<PdfExerciseAnnotationDto> firstResult =
                pdfFieldService.bulkReplaceAnnotations(exerciseId, documentId, first, userId, null);
        List<UUID> firstIds = firstResult.stream()
                .map(PdfExerciseAnnotationDto::id)
                .collect(Collectors.toList());
        assertThat(firstIds).hasSize(2).doesNotContainNull();

        List<PdfExerciseAnnotationDto> second = List.of(
                annotationDto(firstIds.get(0), 0, "PENCIL"),
                annotationDto(firstIds.get(1), 1, "HIGHLIGHT"));
        List<PdfExerciseAnnotationDto> secondResult =
                pdfFieldService.bulkReplaceAnnotations(exerciseId, documentId, second, userId, null);
        List<UUID> secondIds = secondResult.stream()
                .map(PdfExerciseAnnotationDto::id)
                .collect(Collectors.toList());

        assertThat(secondIds).containsExactlyInAnyOrderElementsOf(firstIds);
        assertThat(persistedAnnotationCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("partialUpdatePreservesExistingIds — keep/update/add/delete")
    void partialUpdatePreservesExistingIds() {
        List<PdfExerciseFieldDto> first = List.of(
                fieldDto(null, 0, "keep-me", 10),
                fieldDto(null, 1, "drop-me", 20),
                fieldDto(null, 2, "update-me", 30));
        List<PdfExerciseFieldDto> firstResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, first, userId, null);
        UUID keepId = firstResult.get(0).id();
        UUID dropId = firstResult.get(1).id();
        UUID updateId = firstResult.get(2).id();

        // Second save: keep-me + update-me are updated (ids preserved), drop-me is removed,
        // a brand-new field (id == null) is added.
        UUID newId = null;
        List<PdfExerciseFieldDto> second = List.of(
                fieldDto(keepId, 0, "keep-me-updated", 10),
                fieldDto(updateId, 2, "update-me-updated", 30),
                fieldDto(null, 3, "brand-new", 40));
        List<PdfExerciseFieldDto> secondResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, second, userId, null);

        List<UUID> ids = secondResult.stream().map(PdfExerciseFieldDto::id).collect(Collectors.toList());
        assertThat(ids).contains(keepId, updateId);
        assertThat(ids).doesNotContain(dropId);
        assertThat(ids).hasSize(3);
        newId = ids.stream().filter(i -> !i.equals(keepId) && !i.equals(updateId)).findFirst().orElse(null);
        assertThat(newId).isNotNull();

        entityManager.flush();
        entityManager.clear();
        assertThat(persistedFieldCount()).isEqualTo(3);
        assertThat(findFieldById(dropId)).isNull(); // removed from DB
        assertThat(findFieldById(keepId).getName()).isEqualTo("keep-me-updated");
        assertThat(findFieldById(updateId).getName()).isEqualTo("update-me-updated");
        assertThat(findFieldById(newId).getName()).isEqualTo("brand-new");
    }

    @Test
    @DisplayName("idempotencyKeepsSameIds — two identical calls give same DB state and ids")
    void idempotencyKeepsSameIds() {
        List<PdfExerciseFieldDto> input = List.of(
                fieldDto(null, 0, "one", 10),
                fieldDto(null, 1, "two", 20));
        List<PdfExerciseFieldDto> first =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, input, userId, null);
        List<UUID> firstIds = first.stream().map(PdfExerciseFieldDto::id).collect(Collectors.toList());

        List<PdfExerciseFieldDto> second = List.of(
                fieldDto(firstIds.get(0), 0, "one", 10),
                fieldDto(firstIds.get(1), 1, "two", 20));
        List<PdfExerciseFieldDto> secondResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, second, userId, null);
        List<UUID> secondIds = secondResult.stream().map(PdfExerciseFieldDto::id).collect(Collectors.toList());

        assertThat(secondIds).containsExactlyInAnyOrderElementsOf(firstIds);
        assertThat(persistedFieldCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("emptyDtoListDeletesAllFields — empty list clears every field (and annotation)")
    void emptyDtoListDeletesAllFields() {
        List<PdfExerciseFieldDto> first = List.of(
                fieldDto(null, 0, "a", 10),
                fieldDto(null, 1, "b", 20));
        pdfFieldService.bulkReplaceFields(exerciseId, documentId, first, userId, null);
        assertThat(persistedFieldCount()).isEqualTo(2);

        List<PdfExerciseAnnotationDto> annFirst = List.of(
                annotationDto(null, 0, "PENCIL"));
        pdfFieldService.bulkReplaceAnnotations(exerciseId, documentId, annFirst, userId, null);
        assertThat(persistedAnnotationCount()).isEqualTo(1);

        // Empty list deletes everything.
        pdfFieldService.bulkReplaceFields(exerciseId, documentId, List.of(), userId, null);
        pdfFieldService.bulkReplaceAnnotations(exerciseId, documentId, List.of(), userId, null);

        assertThat(persistedFieldCount()).isEqualTo(0);
        assertThat(persistedAnnotationCount()).isEqualTo(0);
    }

    @Test
    @DisplayName("sortOrderPreservedAcrossChanges — sortOrder stored and updated")
    void sortOrderPreservedAcrossChanges() {
        List<PdfExerciseFieldDto> first = List.of(
                fieldDto(null, 0, "first", 10),
                fieldDto(null, 1, "second", 20));
        List<PdfExerciseFieldDto> firstResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, first, userId, null);

        // Reorder: swap sortOrder of the two fields, ids preserved.
        List<PdfExerciseFieldDto> second = List.of(
                fieldDto(firstResult.get(0).id(), 1, "first", 10),
                fieldDto(firstResult.get(1).id(), 0, "second", 20));
        pdfFieldService.bulkReplaceFields(exerciseId, documentId, second, userId, null);

        entityManager.flush();
        entityManager.clear();
        List<Integer> orders = entityManager.createQuery(
                        "SELECT f.sortOrder FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId " +
                                "ORDER BY f.sortOrder",
                        Integer.class)
                .setParameter("docId", documentId)
                .getResultList();
        assertThat(orders).containsExactly(0, 1);
        // The field now at sortOrder 0 is the one named "second".
        assertThat(entityManager.createQuery(
                        "SELECT f.name FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId AND f.sortOrder = 0",
                        String.class)
                .setParameter("docId", documentId)
                .getSingleResult())
                .isEqualTo("second");
    }

    @Test
    @DisplayName("staleOrCrossDocumentIdRejected — foreign id and stale id are rejected (409), other document untouched")
    void staleOrCrossDocumentIdRejected() {
        // A different document owned by a different exercise/user.
        UserEntity otherUser = testUserFactory.createUserWithEmailAndUsername(
                "other-owner@test.com", "otherowner", "password123", "Other Owner", RoleCode.CONTENT_MANAGER);
        Exercise exerciseB = new Exercise(
                "EX-UP-B", "Exercise B", "desc",
                ExerciseType.QUIZ, 10, null, null, SCHOOL_ID, otherUser.getId());
        entityManager.persist(exerciseB);
        MediaAsset assetB = new MediaAsset(
                null, AssetType.FILE, "b.pdf", UUID.randomUUID().toString(),
                "application/pdf", 1024L, "sha256b", otherUser.getId());
        entityManager.persist(assetB);
        PdfExerciseDocumentEntity docB = new PdfExerciseDocumentEntity(exerciseB, assetB, 2, otherUser.getId());
        entityManager.persist(docB);
        entityManager.flush();

        PdfExerciseFieldEntity fieldB = new PdfExerciseFieldEntity(
                docB, 0, 0, 10, 10, 50, 20, "TEXT", "fieldB", false, false, null, null, null);
        entityManager.persist(fieldB);
        entityManager.flush();
        UUID fieldBId = fieldB.getId();

        UUID staleId = UUID.randomUUID(); // does not exist anywhere

        // Cross-document id hijacking attempt.
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                        exerciseId, documentId,
                        List.of(fieldDto(fieldBId, 0, "hijack", 99)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("Field id " + fieldBId + " does not belong to document");

        // Stale (nonexistent) id.
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                        exerciseId, documentId,
                        List.of(fieldDto(staleId, 0, "stale", 99)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("Field id " + staleId + " does not belong to document");

        // Other document's data untouched.
        entityManager.clear();
        PdfExerciseFieldEntity stillThere = entityManager.find(PdfExerciseFieldEntity.class, fieldBId);
        assertThat(stillThere).isNotNull();
        assertThat(stillThere.getName()).isEqualTo("fieldB");
    }

    @Test
    @DisplayName("previouslyDeletedIdRejected — reusing an id of a field deleted by a prior save is rejected (409)")
    void previouslyDeletedIdRejected() {
        // Create a field, then delete it via a subsequent save.
        PdfExerciseFieldDto created =
                pdfFieldService.bulkReplaceFields(
                                exerciseId, documentId,
                                List.of(fieldDto(null, 0, "to-be-deleted", 10)), userId, null)
                        .get(0);
        UUID deletedId = created.id();
        assertThat(deletedId).isNotNull();

        pdfFieldService.bulkReplaceFields(exerciseId, documentId, List.of(), userId, null);
        assertThat(persistedFieldCount()).isEqualTo(0);

        // Reusing the previously deleted id of this same document must be rejected (409).
        assertThatThrownBy(() -> pdfFieldService.bulkReplaceFields(
                        exerciseId, documentId,
                        List.of(fieldDto(deletedId, 0, "resurrected", 11)), userId, null))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageContaining("Field id " + deletedId + " does not belong to document");

        // Document remains empty (the rejected save changed nothing).
        assertThat(persistedFieldCount()).isEqualTo(0);
    }

    // ── E1.1.5 — answer_json resolves by fieldId ────────────────────────

    @Test
    @DisplayName("answerJsonResolvesByFieldIdAfterUpsert — answers keyed by fieldId still resolve after id-preserving update")
    void answerJsonResolvesByFieldIdAfterUpsert() throws Exception {
        // 1. Create two fields with stable ids.
        List<PdfExerciseFieldDto> first = List.of(
                fieldDto(null, 0, "answer-a", 10),
                fieldDto(null, 1, "answer-b", 20));
        List<PdfExerciseFieldDto> firstResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, first, userId, null);
        UUID fieldAId = firstResult.get(0).id();
        UUID fieldBId = firstResult.get(1).id();

        // 2. Student submits an attempt whose answer_json is keyed by those field ids.
        String answerJson = objectMapper.writeValueAsString(Map.of(
                fieldAId.toString(), "Иван",
                fieldBId.toString(), true));
        PdfExerciseAttemptEntity attempt = new PdfExerciseAttemptEntity(
                userId, documentId, answerJson, "{}", true, 2);
        entityManager.persist(attempt);
        entityManager.flush();

        // 3. Author updates field properties (label/coordinates/required) preserving ids.
        List<PdfExerciseFieldDto> second = List.of(
                fieldDto(fieldAId, 0, "answer-a-updated", 11),
                fieldDto(fieldBId, 1, "answer-b-updated", 21));
        pdfFieldService.bulkReplaceFields(exerciseId, documentId, second, userId, null);

        // 4. Resolve answer_json by fieldId — every key must point at an actual field.
        entityManager.flush();
        entityManager.clear();
        PdfExerciseAttemptEntity reloaded = entityManager.find(PdfExerciseAttemptEntity.class, attempt.getId());
        assertThat(reloaded).isNotNull();
        Map<String, Object> resolved = resolveAnswerJsonByFieldId(reloaded.getAnswerJson());
        assertThat(resolved).hasSize(2);
        assertThat(resolved.keySet()).contains(fieldAId.toString(), fieldBId.toString());
        // Fields really are the updated ones.
        assertThat(findFieldById(fieldAId).getName()).isEqualTo("answer-a-updated");
        assertThat(findFieldById(fieldBId).getName()).isEqualTo("answer-b-updated");
    }

    @Test
    @DisplayName("answerJsonResolvesAfterFieldDeleted — no NPE when referenced field is deleted")
    void answerJsonResolvesAfterFieldDeleted() throws Exception {
        List<PdfExerciseFieldDto> first = List.of(
                fieldDto(null, 0, "to-delete", 10));
        List<PdfExerciseFieldDto> firstResult =
                pdfFieldService.bulkReplaceFields(exerciseId, documentId, first, userId, null);
        UUID doomedId = firstResult.get(0).id();

        String answerJson = objectMapper.writeValueAsString(Map.of(
                doomedId.toString(), "was here"));
        PdfExerciseAttemptEntity attempt = new PdfExerciseAttemptEntity(
                userId, documentId, answerJson, "{}", null, null);
        entityManager.persist(attempt);
        entityManager.flush();

        // Delete the field.
        pdfFieldService.bulkReplaceFields(exerciseId, documentId, List.of(), userId, null);
        assertThat(persistedFieldCount()).isEqualTo(0);

        // Resolving the old answer_json must not throw NPE; the deleted field is simply
        // not resolvable (skipped) per contract.
        entityManager.clear();
        PdfExerciseAttemptEntity reloaded = entityManager.find(PdfExerciseAttemptEntity.class, attempt.getId());
        Map<String, Object> resolved = resolveAnswerJsonByFieldId(reloaded.getAnswerJson());
        assertThat(resolved).isEmpty();
    }

    // ── E1.1.6 — concurrency ───────────────────────────────────────────

    private record CommittedFixture(Long userId, Long exerciseId, UUID documentId, Long mediaAssetId) {
    }

    private <T> T inNewTransaction(java.util.function.Supplier<T> action) {
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        return template.execute(status -> action.get());
    }

    private void runInNewTransaction(Runnable action) {
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        template.executeWithoutResult(status -> action.run());
    }

    /**
     * Concurrency tests run service calls on separate threads/transactions; their
     * fixture must be committed and visible to those transactions (the outer test
     * transaction is uncommitted and rolled back at the end).
     */
    private CommittedFixture createCommittedFixture() {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        return inNewTransaction(() -> {
            UserEntity user = testUserFactory.createUserWithEmailAndUsername(
                    "concurrency-" + suffix + "@test.com", "conc" + suffix,
                    "password123", "Concurrency User", RoleCode.CONTENT_MANAGER);
            Exercise exercise = new Exercise(
                    "EX-CONC-" + suffix, "Concurrency Exercise", "desc",
                    ExerciseType.QUIZ, 10, null, null, SCHOOL_ID, user.getId());
            entityManager.persist(exercise);
            MediaAsset asset = new MediaAsset(
                    null, AssetType.FILE, "concurrency-" + suffix + ".pdf",
                    UUID.randomUUID().toString(), "application/pdf", 1024L,
                    "sha256-" + suffix, user.getId());
            entityManager.persist(asset);
            PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                    exercise, asset, 3, user.getId());
            entityManager.persist(document);
            entityManager.flush();
            return new CommittedFixture(user.getId(), exercise.getId(), document.getId(), asset.getId());
        });
    }

    private void deleteCommittedFixture(CommittedFixture fixture) {
        runInNewTransaction(() -> {
            entityManager.createNativeQuery(
                            "DELETE FROM pdf_exercise_annotations WHERE pdf_document_id = :docId")
                    .setParameter("docId", fixture.documentId())
                    .executeUpdate();
            entityManager.createNativeQuery(
                            "DELETE FROM pdf_exercise_fields WHERE pdf_document_id = :docId")
                    .setParameter("docId", fixture.documentId())
                    .executeUpdate();
            entityManager.createNativeQuery(
                            "DELETE FROM pdf_exercise_attempt WHERE pdf_document_id = :docId")
                    .setParameter("docId", fixture.documentId())
                    .executeUpdate();
            entityManager.createNativeQuery(
                            "DELETE FROM pdf_exercise_documents WHERE id = :docId")
                    .setParameter("docId", fixture.documentId())
                    .executeUpdate();
            entityManager.createNativeQuery(
                            "DELETE FROM media_asset WHERE id = :assetId")
                    .setParameter("assetId", fixture.mediaAssetId())
                    .executeUpdate();
            entityManager.createNativeQuery(
                            "DELETE FROM exercise WHERE id = :exerciseId")
                    .setParameter("exerciseId", fixture.exerciseId())
                    .executeUpdate();
            entityManager.createNativeQuery(
                            "DELETE FROM users WHERE id = :userId")
                    .setParameter("userId", fixture.userId())
                    .executeUpdate();
        });
    }

    /**
     * Runs two {@code bulkReplaceFields} calls concurrently, starting from a shared latch
     * so both threads begin at the same time.
     */
    private void runConcurrently(
            List<PdfExerciseFieldDto> dto1,
            List<PdfExerciseFieldDto> dto2,
            AtomicReference<List<PdfExerciseFieldDto>> out1,
            AtomicReference<List<PdfExerciseFieldDto>> out2,
            AtomicReference<Throwable> error)
            throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(2);
        executor.submit(() -> {
            try {
                latch.await();
                out1.set(pdfFieldService.bulkReplaceFields(exerciseId, documentId, dto1, userId, null));
            } catch (Throwable t) {
                error.set(t);
            }
        });
        executor.submit(() -> {
            try {
                latch.await();
                out2.set(pdfFieldService.bulkReplaceFields(exerciseId, documentId, dto2, userId, null));
            } catch (Throwable t) {
                error.set(t);
            }
        });
        latch.countDown();
        latch.countDown();
        executor.shutdown();
        executor.awaitTermination(60, TimeUnit.SECONDS);
    }

    /**
     * Both legal E1.5 conflict outcomes carry a 409-style message: either the caller's
     * expectedVersion was already stale when the document was read, or the conditional
     * version increment lost the race after the document was read.
     */
    private void assertVersionConflict(Throwable error) {
        assertThat(error)
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                .hasMessageMatching("(?s).*(no longer matches|version mismatch).*");
    }

    @Test
    @DisplayName("concurrentUpdateExistingField — concurrent writers serialize or one gets 409 on a single existing field")
    void concurrentUpdateExistingField() throws Exception {
        CommittedFixture fixture = createCommittedFixture();
        userId = fixture.userId();
        exerciseId = fixture.exerciseId();
        documentId = fixture.documentId();
        try {
            PdfExerciseFieldEntity seed = inNewTransaction(() -> {
                PdfExerciseFieldEntity entity = new PdfExerciseFieldEntity(
                        entityManager.find(PdfExerciseDocumentEntity.class, fixture.documentId()),
                        0, 0, 10, 10, 50, 20, "TEXT", "seed", false, false, null, null, null);
                entityManager.persist(entity);
                entityManager.flush();
                return entity;
            });
            UUID existingId = seed.getId();
            Long versionV = inNewTransaction(() ->
                    entityManager.find(PdfExerciseDocumentEntity.class, documentId).getVersion());

            AtomicReference<List<PdfExerciseFieldDto>> r1 = new AtomicReference<>();
            AtomicReference<List<PdfExerciseFieldDto>> r2 = new AtomicReference<>();
            AtomicReference<Throwable> error = new AtomicReference<>();
            runConcurrently(
                    List.of(fieldDto(existingId, 0, "concurrent1", 100)),
                    List.of(fieldDto(existingId, 0, "concurrent2", 200)),
                    r1, r2, error);

            Throwable conflict = error.get();
            if (conflict != null) {
                assertVersionConflict(conflict);
            }

            entityManager.clear();
            Long fieldCount = entityManager.createQuery(
                    "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();
            List<String> names = entityManager.createQuery(
                    "SELECT f.name FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", String.class)
                    .setParameter("docId", documentId)
                    .getResultList();
            List<UUID> ids = entityManager.createQuery(
                    "SELECT f.id FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", UUID.class)
                    .setParameter("docId", documentId)
                    .getResultList();
            Long docVersion = entityManager.createQuery(
                    "SELECT d.version FROM PdfExerciseDocumentEntity d WHERE d.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();

            // E1.5 optimistic locking: either one writer wins and the other gets a conflict,
            // or the writers serialize and both succeed. In both cases the surviving field
            // keeps the existing id and carries one of the two names — no duplicates, no loss.
            assertThat(fieldCount).isEqualTo(1);
            assertThat(ids).containsExactly(existingId);
            assertThat(names).hasSize(1);
            assertThat(names.get(0)).isIn("concurrent1", "concurrent2");
            assertThat(docVersion).isEqualTo(versionV + (conflict == null ? 2 : 1));
        } finally {
            deleteCommittedFixture(fixture);
        }
    }

    @Test
    @DisplayName("concurrentCreateNewFields — parallel creation of id == null fields serializes or conflicts")
    void concurrentCreateNewFields() throws Exception {
        CommittedFixture fixture = createCommittedFixture();
        userId = fixture.userId();
        exerciseId = fixture.exerciseId();
        documentId = fixture.documentId();
        try {
            // Start from an empty document so both threads create brand-new fields (id == null).
            inNewTransaction(() ->
                    pdfFieldService.bulkReplaceFields(exerciseId, documentId, List.of(), userId, null));
            assertThat(persistedFieldCount()).isEqualTo(0);
            Long versionV = inNewTransaction(() ->
                    entityManager.find(PdfExerciseDocumentEntity.class, documentId).getVersion());

            AtomicReference<List<PdfExerciseFieldDto>> r1 = new AtomicReference<>();
            AtomicReference<List<PdfExerciseFieldDto>> r2 = new AtomicReference<>();
            AtomicReference<Throwable> error = new AtomicReference<>();
            runConcurrently(
                    List.of(fieldDto(null, 0, "concurrent1", 100)),
                    List.of(fieldDto(null, 0, "concurrent2", 200)),
                    r1, r2, error);

            Throwable conflict = error.get();
            if (conflict != null) {
                assertVersionConflict(conflict);
            }

            entityManager.clear();
            Long fieldCount = entityManager.createQuery(
                    "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();
            List<String> names = entityManager.createQuery(
                    "SELECT f.name FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", String.class)
                    .setParameter("docId", documentId)
                    .getResultList();
            Long docVersion = entityManager.createQuery(
                    "SELECT d.version FROM PdfExerciseDocumentEntity d WHERE d.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();

            // E1.5 optimistic locking: when both writers read the same version one gets 409 and
            // the winner's field survives; if they serialize both succeed and each keeps its own
            // field. Neither outcome produces duplicates or names outside the two writers.
            assertThat(names).doesNotHaveDuplicates();
            assertThat(names).allMatch(n -> n.equals("concurrent1") || n.equals("concurrent2"));
            assertThat(fieldCount).isEqualTo(names.size());
            if (conflict != null) {
                assertThat(fieldCount).isEqualTo(1);
                assertThat(docVersion).isEqualTo(versionV + 1);
            } else {
                assertThat(fieldCount).isGreaterThanOrEqualTo(1);
                assertThat(fieldCount).isLessThanOrEqualTo(2);
                assertThat(docVersion).isEqualTo(versionV + 2);
            }
        } finally {
            deleteCommittedFixture(fixture);
        }
    }
    @Test
    @DisplayName("E1.5 concurrentBulkReplaceFieldsWithSameVersion — exactly one succeeds, the other gets 409")
    void concurrentBulkReplaceFieldsWithSameVersion() throws Exception {
        CommittedFixture fixture = createCommittedFixture();
        userId = fixture.userId();
        exerciseId = fixture.exerciseId();
        documentId = fixture.documentId();
        try {
            // Seed a single field so both threads replace the same existing record.
            PdfExerciseFieldEntity seed = inNewTransaction(() -> {
                PdfExerciseFieldEntity entity = new PdfExerciseFieldEntity(
                        entityManager.find(PdfExerciseDocumentEntity.class, fixture.documentId()),
                        0, 0, 10, 10, 50, 20, "TEXT", "seed", false, false, null, null, null);
                entityManager.persist(entity);
                entityManager.flush();
                return entity;
            });
            UUID existingId = seed.getId();

            // Read current version V.
            Long versionV = inNewTransaction(() ->
                    entityManager.find(PdfExerciseDocumentEntity.class, documentId).getVersion());

            AtomicReference<List<PdfExerciseFieldDto>> success = new AtomicReference<>();
            AtomicReference<Throwable> failure = new AtomicReference<>();
            ExecutorService executor = Executors.newFixedThreadPool(2);
            java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(2);
            executor.submit(() -> {
                try {
                    latch.await();
                    success.set(pdfFieldService.bulkReplaceFields(
                            exerciseId, documentId,
                            List.of(fieldDto(existingId, 0, "winner-a", 100)), userId, versionV));
                } catch (Throwable t) {
                    failure.set(t);
                }
            });
            executor.submit(() -> {
                try {
                    latch.await();
                    success.set(pdfFieldService.bulkReplaceFields(
                            exerciseId, documentId,
                            List.of(fieldDto(existingId, 0, "winner-b", 200)), userId, versionV));
                } catch (Throwable t) {
                    failure.set(t);
                }
            });
            latch.countDown();
            latch.countDown();
            executor.shutdown();
            executor.awaitTermination(60, TimeUnit.SECONDS);

            // Exactly one thread must have succeeded and the other must have failed with a conflict.
            Throwable f = failure.get();
            assertThat(f).isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                    .hasMessageMatching("(?s).*(no longer matches|version mismatch).*");

            entityManager.clear();
            Long docVersion = entityManager.createQuery(
                    "SELECT d.version FROM PdfExerciseDocumentEntity d WHERE d.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();
            Long fieldCount = entityManager.createQuery(
                    "SELECT COUNT(f) FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();
            List<String> names = entityManager.createQuery(
                    "SELECT f.name FROM PdfExerciseFieldEntity f WHERE f.pdfDocument.id = :docId", String.class)
                    .setParameter("docId", documentId)
                    .getResultList();

            // Version incremented exactly once (V -> V+1).
            assertThat(docVersion).isEqualTo(versionV + 1);
            // Only the winner's fields survived; no duplicates, no partial save of the loser.
            assertThat(fieldCount).isEqualTo(1);
            assertThat(names).hasSize(1);
            assertThat(names.get(0)).isIn("winner-a", "winner-b");
        } finally {
            deleteCommittedFixture(fixture);
        }
    }

    @Test
    @DisplayName("E1.5 concurrentBulkReplaceAnnotationsWithSameVersion — exactly one succeeds, the other gets 409")
    void concurrentBulkReplaceAnnotationsWithSameVersion() throws Exception {
        CommittedFixture fixture = createCommittedFixture();
        userId = fixture.userId();
        exerciseId = fixture.exerciseId();
        documentId = fixture.documentId();
        try {
            PdfExerciseAnnotationEntity seed = inNewTransaction(() -> {
                PdfExerciseAnnotationEntity entity = new PdfExerciseAnnotationEntity(
                        entityManager.find(PdfExerciseDocumentEntity.class, fixture.documentId()),
                        0, 0, "PENCIL", "#ef4444", 1.0, 1.5,
                        "[\"x\":1.0,\"y\":2.0]", null, null, null);
                entityManager.persist(entity);
                entityManager.flush();
                return entity;
            });
            UUID existingId = seed.getId();

            Long versionV = inNewTransaction(() ->
                    entityManager.find(PdfExerciseDocumentEntity.class, documentId).getVersion());

            AtomicReference<List<PdfExerciseAnnotationDto>> success = new AtomicReference<>();
            AtomicReference<Throwable> failure = new AtomicReference<>();
            ExecutorService executor = Executors.newFixedThreadPool(2);
            java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(2);
            executor.submit(() -> {
                try {
                    latch.await();
                    success.set(pdfFieldService.bulkReplaceAnnotations(
                            exerciseId, documentId,
                            List.of(annotationDto(existingId, 0, "PENCIL")), userId, versionV));
                } catch (Throwable t) {
                    failure.set(t);
                }
            });
            executor.submit(() -> {
                try {
                    latch.await();
                    success.set(pdfFieldService.bulkReplaceAnnotations(
                            exerciseId, documentId,
                            List.of(annotationDto(existingId, 0, "HIGHLIGHT")), userId, versionV));
                } catch (Throwable t) {
                    failure.set(t);
                }
            });
            latch.countDown();
            latch.countDown();
            executor.shutdown();
            executor.awaitTermination(60, TimeUnit.SECONDS);

            Throwable f = failure.get();
            assertThat(f).isInstanceOf(ru.ildar.schoolpoint.common.exception.BusinessException.class)
                    .hasMessageMatching("(?s).*(no longer matches|version mismatch).*");

            entityManager.clear();
            Long docVersion = entityManager.createQuery(
                    "SELECT d.version FROM PdfExerciseDocumentEntity d WHERE d.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();
            Long annCount = entityManager.createQuery(
                    "SELECT COUNT(a) FROM PdfExerciseAnnotationEntity a WHERE a.pdfDocument.id = :docId", Long.class)
                    .setParameter("docId", documentId)
                    .getSingleResult();

            assertThat(docVersion).isEqualTo(versionV + 1);
            assertThat(annCount).isEqualTo(1);
        } finally {
            deleteCommittedFixture(fixture);
        }
    }
    }
