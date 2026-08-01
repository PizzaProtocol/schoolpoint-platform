package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.application.dto.UpdateGradesRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramService;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;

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
class ProgramGradeLifecycleIntegrationTest {

    @Autowired
    private ProgramService programService;

    @Autowired
    private EducationCurriculumRepository curriculumRepository;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long educationSystemId;
    private Long programId;

    private long seq = 0;
    private int nano = 0;

    private String uniqueCode() {
        return "pgl-" + (++seq);
    }

    private String shortCode() {
        return "g" + (++nano);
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
            .setParameter("username", "pgl-test-" + System.nanoTime())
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
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("esId", educationSystemId)
            .setParameter("title", "Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Long insertGradeLevel() {
        return ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, is_active, created_at, updated_at)
            VALUES (:code, 'Temp Grade', 'key.grade', :level, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", shortCode())
            .setParameter("level", uniqueSort())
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

    private Long insertProgramGrade(Long gradeLevelId) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :gradeLevelId, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("programId", programId)
            .setParameter("gradeLevelId", gradeLevelId)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Long insertProgramGradeSubject(Long programGradeId, Long subjectId) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
            VALUES (:programGradeId, :subjectId, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("programGradeId", programGradeId)
            .setParameter("subjectId", subjectId)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Long insertCurriculum(Long programGradeSubjectId, CurriculumStatus status) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (program_grade_subject_id, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, 'Test Curr', :sort, :status, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("sort", uniqueSort())
            .setParameter("status", status.name())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private int countActiveGrades() {
        return ((Number) em.createNativeQuery(
                "SELECT COUNT(*) FROM program_grade WHERE program_id = :programId AND is_deleted = false")
                .setParameter("programId", programId)
                .getSingleResult()).intValue();
    }

    private List<Long> activeGradeIds() {
        @SuppressWarnings("unchecked")
        List<Number> ids = em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND is_deleted = false ORDER BY id")
                .setParameter("programId", programId)
                .getResultList();
        return ids.stream().map(Number::longValue).toList();
    }

    private boolean isActive(Long tableId, String table, String idColumn) {
        Object value = em.createNativeQuery(
                "SELECT is_deleted FROM " + table + " WHERE " + idColumn + " = :id")
                .setParameter("id", tableId)
                .getSingleResult();
        return Boolean.FALSE.equals(value) || Integer.valueOf(0).equals(value);
    }

    // ========= updateGrades(): diff-алгоритм =========

    @Nested
    class UpdateGradesDiff {

        @Test
        void repeatedCallWithSameList_keepsSameGradeIds() {
            Long gl1 = insertGradeLevel();
            Long gl2 = insertGradeLevel();

            programService.updateGrades(programId, new UpdateGradesRequest(List.of(gl1, gl2)), userId);
            em.flush();
            List<Long> firstIds = activeGradeIds();
            assertThat(firstIds).hasSize(2);

            programService.updateGrades(programId, new UpdateGradesRequest(List.of(gl1, gl2)), userId);
            em.flush();
            List<Long> secondIds = activeGradeIds();

            assertThat(secondIds).hasSize(2);
            assertThat(secondIds).isEqualTo(firstIds);
        }

        @Test
        void removesGradesNoLongerRequested() {
            Long gl1 = insertGradeLevel();
            Long gl2 = insertGradeLevel();

            programService.updateGrades(programId, new UpdateGradesRequest(List.of(gl1, gl2)), userId);
            em.flush();
            List<Long> firstIds = activeGradeIds();

            programService.updateGrades(programId, new UpdateGradesRequest(List.of(gl1)), userId);
            em.flush();

            assertThat(activeGradeIds()).hasSize(1);
            assertThat(activeGradeIds()).isEqualTo(List.of(firstIds.get(0)));
        }

        @Test
        void removingGradeWithActiveSubjects_throws409_andKeepsEverything() {
            Long gl1 = insertGradeLevel();
            Long gl2 = insertGradeLevel();
            Long subjectId = insertSubject();

            programService.updateGrades(programId, new UpdateGradesRequest(List.of(gl1, gl2)), userId);
            em.flush();
            Long grade1Id = activeGradeIds().get(0);
            insertProgramGradeSubject(grade1Id, subjectId);
            em.flush();

            assertThatThrownBy(() -> programService.updateGrades(programId,
                    new UpdateGradesRequest(List.of(gl2)), userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("active subject");

            assertThat(countActiveGrades()).isEqualTo(2);
        }
    }

    // ========= deleteSubject(): guard при наличии планов =========

    @Nested
    class DeleteSubject {

        @Test
        void subjectWithCurriculum_throws409_andStaysActive() {
            Long gradeLevelId = insertGradeLevel();
            Long subjectId = insertSubject();
            Long programGradeId = insertProgramGrade(gradeLevelId);
            Long programGradeSubjectId = insertProgramGradeSubject(programGradeId, subjectId);
            insertCurriculum(programGradeSubjectId, CurriculumStatus.DRAFT);
            em.flush();

            assertThatThrownBy(() -> programService.deleteSubject(programId, programGradeSubjectId, userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("active curriculum");

            assertThat(isActive(programGradeSubjectId, "program_grade_subject", "id")).isTrue();
        }

        @Test
        void subjectWithoutCurriculum_isSoftDeleted() {
            Long gradeLevelId = insertGradeLevel();
            Long subjectId = insertSubject();
            Long programGradeId = insertProgramGrade(gradeLevelId);
            Long programGradeSubjectId = insertProgramGradeSubject(programGradeId, subjectId);
            em.flush();

            programService.deleteSubject(programId, programGradeSubjectId, userId);
            em.flush();

            assertThat(isActive(programGradeSubjectId, "program_grade_subject", "id")).isFalse();
        }
    }

    // ========= зомби-фильтр в EducationCurriculumRepository =========

    @Nested
    class ZombieCurriculumFilter {

        @Test
        void findByProgramId_excludesCurriculaOfDeletedGradeSubjects() {
            Long gradeLevelId = insertGradeLevel();
            Long subjectId = insertSubject();
            Long programGradeId = insertProgramGrade(gradeLevelId);
            Long programGradeSubjectId = insertProgramGradeSubject(programGradeId, subjectId);
            insertCurriculum(programGradeSubjectId, CurriculumStatus.DRAFT);
            em.flush();

            assertThat(curriculumRepository.findByProgramId(programId, PageRequest.of(0, 10)).getContent())
                    .hasSize(1);

            em.createNativeQuery("""
                UPDATE program_grade_subject SET is_deleted = true, deleted_at = NOW() WHERE id = :id
                """)
                .setParameter("id", programGradeSubjectId)
                .executeUpdate();
            em.flush();

            assertThat(curriculumRepository.findByProgramId(programId, PageRequest.of(0, 10)).getContent())
                    .isEmpty();
        }

        @Test
        void findByProgramId_excludesCurriculaOfDeletedGrades() {
            Long gradeLevelId = insertGradeLevel();
            Long subjectId = insertSubject();
            Long programGradeId = insertProgramGrade(gradeLevelId);
            Long programGradeSubjectId = insertProgramGradeSubject(programGradeId, subjectId);
            insertCurriculum(programGradeSubjectId, CurriculumStatus.DRAFT);
            em.flush();

            assertThat(curriculumRepository.findByProgramId(programId, PageRequest.of(0, 10)).getContent())
                    .hasSize(1);

            em.createNativeQuery("""
                UPDATE program_grade SET is_deleted = true, deleted_at = NOW() WHERE id = :id
                """)
                .setParameter("id", programGradeId)
                .executeUpdate();
            em.flush();

            assertThat(curriculumRepository.findByProgramId(programId, PageRequest.of(0, 10)).getContent())
                    .isEmpty();
        }

        @Test
        void countByProgramIdAndStatus_excludesZombieCurricula() {
            Long gradeLevelId = insertGradeLevel();
            Long subjectId = insertSubject();
            Long programGradeId = insertProgramGrade(gradeLevelId);
            Long programGradeSubjectId = insertProgramGradeSubject(programGradeId, subjectId);
            insertCurriculum(programGradeSubjectId, CurriculumStatus.PUBLISHED);
            em.flush();

            assertThat(curriculumRepository.countByProgramIdAndStatus(programId, CurriculumStatus.PUBLISHED))
                    .isEqualTo(1L);

            em.createNativeQuery("""
                UPDATE program_grade_subject SET is_deleted = true, deleted_at = NOW() WHERE id = :id
                """)
                .setParameter("id", programGradeSubjectId)
                .executeUpdate();
            em.flush();

            assertThat(curriculumRepository.countByProgramIdAndStatus(programId, CurriculumStatus.PUBLISHED))
                    .isZero();
        }
    }
}
