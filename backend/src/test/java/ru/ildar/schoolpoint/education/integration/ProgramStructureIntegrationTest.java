package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.AddGradeSubjectRequest;
import ru.ildar.schoolpoint.education.application.dto.CopySubjectsRequest;
import ru.ildar.schoolpoint.education.application.dto.CopySubjectsResponse;
import ru.ildar.schoolpoint.education.application.dto.GenerateStructureRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeStructureResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramStructureResponse;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("default")
@Transactional
@TestPropertySource(properties = {
    "app.mail.from-email=test@schoolpoint.local",
    "app.mail.from-name=Test",
    "spring.mail.host=localhost",
    "spring.mail.port=1025",
    "spring.mail.username=test",
    "spring.mail.password=test",
    "app.admin.password=test123",
    "spring.mail.properties.mail.smtp.auth=false"
})
class ProgramStructureIntegrationTest {

    @Autowired
    private ProgramStructureService structureService;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long educationSystemId;
    private Long programId;

    private long seq = 0;

    private String uniqueCode() {
        return "pst-" + (++seq);
    }

    private int uniqueSort() {
        return (int) ((++seq) + System.nanoTime() & 0x7fffffff);
    }

    @BeforeEach
    void setUp() {
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "pst-test-" + System.nanoTime())
            .getSingleResult()).longValue();

        educationSystemId = ((Number) em.createNativeQuery("""
            INSERT INTO education_system (code, name, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Test ES', :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", "ES-" + uniqueCode().toUpperCase())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        programId = ((Number) em.createNativeQuery("""
            INSERT INTO education_program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("esId", educationSystemId)
            .setParameter("title", "Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Long insertGradeLevel() {
        int sortOrder = uniqueSort();
        return ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, sort_order, is_active, created_at, updated_at)
            VALUES (:code, 'Temp Grade ' || :sort, 'key.grade', :sort, :sortOrder, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", "g" + sortOrder)
            .setParameter("sort", sortOrder)
            .setParameter("sortOrder", sortOrder)
            .getSingleResult()).longValue();
    }

    private Long insertSubject() {
        return ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.subject', 1, :sort, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", "Test Subject " + uniqueCode())
            .setParameter("sort", uniqueSort())
            .getSingleResult()).longValue();
    }

    private int countRows(String table, String filter) {
        return ((Number) em.createNativeQuery(
                "SELECT COUNT(*) FROM " + table + " WHERE " + filter)
                .getSingleResult()).intValue();
    }

    private int activeProgramGradeSubjectCount() {
        return countRows("program_grade_subject", "program_grade_id IN " +
                "(SELECT id FROM program_grade WHERE program_id = " + programId + ") AND is_deleted = false");
    }

    private ProgramGradeStructureResponse gradeByLevelId(ProgramStructureResponse structure, long gradeLevelId) {
        return structure.grades().stream()
                .filter(g -> g.gradeLevelId() == gradeLevelId)
                .findFirst()
                .orElseThrow(() -> new AssertionError("Grade level " + gradeLevelId + " not found in structure"));
    }

    private Long getProgramGradeId() {
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND is_deleted = false")
                .setParameter("programId", programId)
                .getSingleResult()).longValue();
    }

    private Long getProgramGradeSubjectId(Long subjectId) {
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade_subject WHERE subject_id = :subjectId AND is_deleted = false LIMIT 1")
                .setParameter("subjectId", subjectId)
                .getSingleResult()).longValue();
    }

    private void insertTopic(Long programGradeSubjectId) {
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, 'Topic', 1, 'DRAFT', 1, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("code", "t" + uniqueSort())
            .setParameter("userId", userId)
            .executeUpdate();
    }

    private Long insertTopicReturningId(Long programGradeSubjectId) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, 'Topic', 1, 'DRAFT', 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("code", "t" + uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    @Nested
    class GenerateStructure {

        @Test
        void createsAllGradeSubjectPairs() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            Long g3 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();

            var result = structureService.generateStructure(programId,
                    new GenerateStructureRequest(List.of(g1, g2, g3), List.of(s1, s2)), userId);
            em.flush();

            assertThat(result.createdGradeSubjects()).isEqualTo(6);
            assertThat(result.createdCurricula()).isZero();
            assertThat(result.skippedExisting()).isZero();
            assertThat(activeProgramGradeSubjectCount()).isEqualTo(6);
        }

        @Test
        void isIdempotentAndSkipsExistingCombinations() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.generateStructure(programId,
                    new GenerateStructureRequest(List.of(g1), List.of(s1)), userId);
            em.flush();

            var second = structureService.generateStructure(programId,
                    new GenerateStructureRequest(List.of(g1), List.of(s1)), userId);

            assertThat(second.createdGradeSubjects()).isZero();
            assertThat(second.skippedExisting()).isEqualTo(1);
            assertThat(activeProgramGradeSubjectCount()).isEqualTo(1);
        }

        @Test
        void createsGradeWhenNotYetAssigned() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.generateStructure(programId,
                    new GenerateStructureRequest(List.of(g1), List.of(s1)), userId);
            em.flush();

            assertThat(countRows("program_grade",
                    "program_id = " + programId + " AND is_deleted = false")).isEqualTo(1);
        }
    }

    @Nested
    class AddGradeAndSubjects {

        @Test
        void addGrade_thenAddSubject_returnsUpdatedStructure() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            em.flush();

            ProgramStructureResponse structure =
                    structureService.addSubjectToGrade(programId, g1, s1, userId);

            assertThat(structure.grades()).hasSize(1);
            assertThat(structure.grades().get(0).subjects()).hasSize(1);
            assertThat(structure.grades().get(0).subjects().get(0).getSubjectId()).isEqualTo(s1);
        }

        @Test
        void duplicateGrade_throwsConflict() {
            Long g1 = insertGradeLevel();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            em.flush();

            assertThatThrownBy(() -> structureService.addGrade(programId, g1, userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("already assigned");
        }

        @Test
        void duplicateSubjectInGrade_throwsConflict() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            em.flush();
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            assertThatThrownBy(() -> structureService.addSubjectToGrade(programId, g1, s1, userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("already assigned");
        }

        @Test
        void subjectForUnassignedGrade_throwsBusinessException() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            assertThatThrownBy(() -> structureService.addSubjectToGrade(programId, g1, s1, userId))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("not assigned to program");
        }
    }

    @Nested
    class DeleteGradeAndSubjects {

        @Test
        void emptyGrade_isSoftDeleted() {
            Long g1 = insertGradeLevel();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            em.flush();

            Long programGradeId = getProgramGradeId();

            structureService.deleteGrade(programId, programGradeId, userId);
            em.flush();

            assertThat(countRows("program_grade",
                    "program_id = " + programId + " AND is_deleted = false")).isZero();
        }

        @Test
        void gradeWithSubjects_throwsConflict() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            Long programGradeId = getProgramGradeId();

            assertThatThrownBy(() -> structureService.deleteGrade(programId, programGradeId, userId))
                    .isInstanceOf(ResourceHasActiveChildrenException.class)
                    .hasMessageContaining("subject");

            assertThat(countRows("program_grade",
                    "program_id = " + programId + " AND is_deleted = false")).isEqualTo(1);
        }

        @Test
        void gradeWithTopic_throwsConflict() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            Long programGradeId = getProgramGradeId();
            insertTopic(getProgramGradeSubjectId(s1));
            em.flush();

            assertThatThrownBy(() -> structureService.deleteGrade(programId, programGradeId, userId))
                    .isInstanceOf(ResourceHasActiveChildrenException.class)
                    .hasMessageContaining("subject");
        }

        @Test
        void gradeWithLesson_throwsConflict() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            Long programGradeId = getProgramGradeId();

            Long topicId = insertTopicReturningId(getProgramGradeSubjectId(s1));

            em.createNativeQuery("""
                INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
                VALUES (:topicId, :code, 'Lesson', 1, 1, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId)
                .setParameter("code", "l" + uniqueSort())
                .setParameter("userId", userId)
                .executeUpdate();
            em.flush();

            assertThatThrownBy(() -> structureService.deleteGrade(programId, programGradeId, userId))
                    .isInstanceOf(ResourceHasActiveChildrenException.class)
                    .hasMessageContaining("subject");
        }

        @Test
        void subjectWithoutTopics_isSoftDeleted() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            structureService.removeSubjectFromGrade(programId, g1, s1, userId);
            em.flush();

            assertThat(activeProgramGradeSubjectCount()).isZero();
        }

        @Test
        void subjectWithTopic_throwsConflict() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            insertTopic(getProgramGradeSubjectId(s1));
            em.flush();

            assertThatThrownBy(() -> structureService.removeSubjectFromGrade(programId, g1, s1, userId))
                    .isInstanceOf(ResourceHasActiveChildrenException.class)
                    .hasMessageContaining("topic");

            assertThat(activeProgramGradeSubjectCount()).isEqualTo(1);
        }

        @Test
        void subjectWithLesson_throwsConflict() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            Long topicId = insertTopicReturningId(getProgramGradeSubjectId(s1));

            em.createNativeQuery("""
                INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
                VALUES (:topicId, :code, 'Lesson', 1, 1, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("topicId", topicId)
                .setParameter("code", "l" + uniqueSort())
                .setParameter("userId", userId)
                .executeUpdate();
            em.flush();

            assertThatThrownBy(() -> structureService.removeSubjectFromGrade(programId, g1, s1, userId))
                    .isInstanceOf(ResourceHasActiveChildrenException.class)
                    .hasMessageContaining("topic");

            assertThat(activeProgramGradeSubjectCount()).isEqualTo(1);
        }
    }

    @Nested
    class StructureReadAndReorder {

        @Test
        void getStructure_returnsGradesWithSubjects() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            em.flush();

            ProgramStructureResponse structure = structureService.getStructure(programId, userId);

            assertThat(structure.programId()).isEqualTo(programId);
            assertThat(structure.grades()).hasSize(1);
            assertThat(structure.grades().get(0).subjects()).hasSize(2);
        }

        @Test
        void reorderSubjects_appliesNewOrder() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();
            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            em.flush();

            ProgramGradeStructureResponse grade = gradeByLevelId(structureService.getStructure(programId, userId), g1);
            assertThat(grade.subjects()).hasSize(2);

            List<Long> ids = grade.subjects().stream().map(s -> s.getId()).toList();
            ReorderRequest request = new ReorderRequest(List.of(
                    new ReorderItemRequest(ids.get(1), 0),
                    new ReorderItemRequest(ids.get(0), 1)));
            structureService.reorderSubjects(programId, g1, request, userId);
            em.flush();

            List<Long> newIds = gradeByLevelId(structureService.getStructure(programId, userId), g1)
                    .subjects().stream().map(s -> s.getId()).toList();
            assertThat(newIds).isEqualTo(List.of(ids.get(1), ids.get(0)));
        }
    }

    @Nested
    class CopySubjects {

        @Test
        void copiesSubjectsFromSourceToTargetGrades() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addGrade(programId, g2, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            em.flush();

            CopySubjectsResponse result = structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2)), userId);
            em.flush();

            assertThat(result.copiedCount()).isEqualTo(2);
            assertThat(result.skippedDuplicateCount()).isZero();

            ProgramGradeStructureResponse grade2 = gradeByLevelId(structureService.getStructure(programId, userId), g2);
            assertThat(grade2.subjects()).hasSize(2);
            assertThat(grade2.subjects().stream().map(s -> s.getSubjectId()).toList())
                    .containsExactlyInAnyOrder(s1, s2);
        }

        @Test
        void copiesSubjectsToMultipleTargetGrades() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            Long g3 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addGrade(programId, g2, userId);
            structureService.addGrade(programId, g3, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            em.flush();

            CopySubjectsResponse result = structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2, g3)), userId);
            em.flush();

            assertThat(result.copiedCount()).isEqualTo(4);
            assertThat(result.skippedDuplicateCount()).isZero();

            assertThat(gradeByLevelId(structureService.getStructure(programId, userId), g2).subjects()).hasSize(2);
            assertThat(gradeByLevelId(structureService.getStructure(programId, userId), g3).subjects()).hasSize(2);
        }

        @Test
        void skipsDuplicatesAndReportsCount() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addGrade(programId, g2, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            structureService.addSubjectToGrade(programId, g2, s1, userId);
            em.flush();

            CopySubjectsResponse result = structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2)), userId);
            em.flush();

            assertThat(result.copiedCount()).isEqualTo(1);
            assertThat(result.skippedDuplicateCount()).isEqualTo(1);

            assertThat(gradeByLevelId(structureService.getStructure(programId, userId), g2).subjects()).hasSize(2);
        }

        @Test
        void emptySourceGrade_throwsBusinessException() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addGrade(programId, g2, userId);
            em.flush();

            assertThatThrownBy(() -> structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2)), userId))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("no subjects");
        }

        @Test
        void sourceEqualsTarget_excludesSourceAndThrowsIfNoTargets() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            assertThatThrownBy(() -> structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g1)), userId))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("No valid target grades");
        }

        @Test
        void unassignedSourceGrade_throwsBusinessException() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            em.flush();

            structureService.addGrade(programId, g2, userId);
            em.flush();

            assertThatThrownBy(() -> structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2)), userId))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("not assigned to program");
        }

        @Test
        void preservesSortOrderFromSourceGrade() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            Long s3 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addGrade(programId, g2, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            structureService.addSubjectToGrade(programId, g1, s3, userId);
            em.flush();

            structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2)), userId);
            em.flush();

            ProgramGradeStructureResponse grade2 = gradeByLevelId(structureService.getStructure(programId, userId), g2);
            List<Integer> sortOrders = grade2.subjects().stream()
                    .map(s -> s.getSortOrder())
                    .toList();
            assertThat(sortOrders).containsExactly(1, 2, 3);
        }
    }

    @Nested
    class TransactionalRollback {

        @Test
        void copySubjects_rollsBackOnInvalidTargetGrade() {
            Long g1 = insertGradeLevel();
            Long g2 = insertGradeLevel();
            Long s1 = insertSubject();
            Long s2 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            structureService.addSubjectToGrade(programId, g1, s2, userId);
            em.flush();

            int subjectsBefore = activeProgramGradeSubjectCount();

            Long nonExistentGradeLevelId = 999_999_999L;

            assertThatThrownBy(() -> structureService.copySubjectsToGrades(programId,
                    new CopySubjectsRequest(g1, List.of(g2, nonExistentGradeLevelId)), userId))
                    .isInstanceOf(RuntimeException.class);
            em.flush();

            assertThat(activeProgramGradeSubjectCount()).isEqualTo(subjectsBefore);
        }

        @Test
        void generateStructure_rollsBackOnInvalidSubject() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            int gradesBefore = countRows("program_grade",
                    "program_id = " + programId + " AND is_deleted = false");
            int subjectsBefore = activeProgramGradeSubjectCount();

            Long nonExistentSubjectId = 999_999_999L;

            assertThatThrownBy(() -> structureService.generateStructure(programId,
                    new GenerateStructureRequest(List.of(g1), List.of(s1, nonExistentSubjectId)), userId))
                    .isInstanceOf(RuntimeException.class);
            em.flush();

            assertThat(countRows("program_grade",
                    "program_id = " + programId + " AND is_deleted = false")).isEqualTo(gradesBefore);
            assertThat(activeProgramGradeSubjectCount()).isEqualTo(subjectsBefore);
        }
    }

    @Nested
    class Adr014Consistency {

        @Test
        void getStructure_resolvesToDraftForPublishedProgram() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            Long sourcePgsId = getProgramGradeSubjectId(s1);

            em.createNativeQuery("""
                UPDATE education_program SET published_version = current_version WHERE id = :programId
                """).setParameter("programId", programId).executeUpdate();
            em.flush();
            TestTransaction.flagForCommit();
            TestTransaction.end();
            TestTransaction.start();
            em.clear();

            ProgramStructureResponse structure = structureService.getStructure(programId, userId);

            assertThat(structure.programId()).isNotEqualTo(programId);

            Long draftPgsId = ((Number) em.createNativeQuery(
                    "SELECT id FROM program_grade_subject WHERE program_grade_id IN " +
                    "(SELECT id FROM program_grade WHERE program_id = :draftProgramId) " +
                    "AND is_deleted = false")
                    .setParameter("draftProgramId", structure.programId())
                    .getSingleResult()).longValue();
            assertThat(draftPgsId).isNotEqualTo(sourcePgsId);
        }

        @Test
        void getStructure_afterAddGrade_returnsDraftStructure() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            em.createNativeQuery("""
                UPDATE education_program SET published_version = current_version WHERE id = :programId
                """).setParameter("programId", programId).executeUpdate();
            em.flush();
            TestTransaction.flagForCommit();
            TestTransaction.end();
            TestTransaction.start();
            em.clear();

            Long g2 = insertGradeLevel();
            em.flush();
            ProgramStructureResponse afterAdd = structureService.addGrade(programId, g2, userId);

            assertThat(afterAdd.programId()).isNotEqualTo(programId);
            assertThat(afterAdd.grades()).hasSize(2);
        }

        @Test
        void createTopic_throughPublishedProgram_resolvesToDraftPGS() {
            Long g1 = insertGradeLevel();
            Long s1 = insertSubject();
            em.flush();

            structureService.addGrade(programId, g1, userId);
            structureService.addSubjectToGrade(programId, g1, s1, userId);
            em.flush();

            Long sourcePgsId = getProgramGradeSubjectId(s1);

            em.createNativeQuery("""
                UPDATE education_program SET published_version = current_version WHERE id = :programId
                """).setParameter("programId", programId).executeUpdate();
            em.flush();
            TestTransaction.flagForCommit();
            TestTransaction.end();
            TestTransaction.start();
            em.clear();

            ProgramStructureResponse structure = structureService.getStructure(programId, userId);
            Long effectiveProgramId = structure.programId();

            Long draftPgsId = ((Number) em.createNativeQuery(
                    "SELECT id FROM program_grade_subject WHERE program_grade_id IN " +
                    "(SELECT id FROM program_grade WHERE program_id = :draftProgramId) " +
                    "AND is_deleted = false")
                    .setParameter("draftProgramId", effectiveProgramId)
                    .getSingleResult()).longValue();

            assertThat(draftPgsId).isNotEqualTo(sourcePgsId);

            assertThat(structure.grades()).hasSize(1);
            assertThat(structure.grades().get(0).subjects()).hasSize(1);
            assertThat(structure.grades().get(0).subjects().get(0).getId()).isEqualTo(draftPgsId);
        }
    }
}
