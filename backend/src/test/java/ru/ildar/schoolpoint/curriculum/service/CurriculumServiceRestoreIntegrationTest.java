package ru.ildar.schoolpoint.curriculum.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.CurriculumRestoreRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.application.service.CurriculumService;

import java.util.Map;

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
class CurriculumServiceRestoreIntegrationTest {

    @Autowired
    private CurriculumService curriculumService;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long programId;
    private Long programGradeSubjectId;
    private Long curriculumId;

    private static final int DELETED_CURRICULUM_SORT = 1;

    private long seq = 0;

    private String uniqueCode() {
        return "restore-" + (++seq) + "-" + System.nanoTime();
    }

    private int uniqueSort() {
        return (int) ((++seq) + System.nanoTime() & 0x7fffffff);
    }

    private String shortCode() {
        return "g" + (++seq) + (System.nanoTime() & 0xfff);
    }

    @BeforeEach
    void setUp() {
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "restore-test-" + System.nanoTime())
            .getSingleResult()).longValue();

        em.createNativeQuery("""
            INSERT INTO education_system (id, code, name, created_by, updated_by, created_at, updated_at)
            VALUES (999, :code, 'Test System', :userId, :userId, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
            """)
            .setParameter("code", "SYS-" + uniqueCode().toUpperCase())
            .setParameter("userId", userId)
            .executeUpdate();

        programId = ((Number) em.createNativeQuery("""
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (999, :title, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("title", "Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        Long subjectTypeId = ((Number) em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :sort, 999, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", uniqueCode())
            .setParameter("name", "Test Subject")
            .setParameter("nameKey", "key.test")
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        Long subjectId = ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, :nameKey, :typeId, :sort, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", "Test Subject " + uniqueCode())
            .setParameter("nameKey", "key.test.subject")
            .setParameter("typeId", subjectTypeId)
            .setParameter("sort", uniqueSort())
            .getSingleResult()).longValue();

        Long gradeLevelId = ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, is_active, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :level, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", shortCode())
            .setParameter("name", "Test Grade")
            .setParameter("nameKey", "key.test.grade")
            .setParameter("level", uniqueSort())
            .getSingleResult()).longValue();

        Long programGradeId = ((Number) em.createNativeQuery("""
            INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :gradeLevelId, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("programId", programId)
            .setParameter("gradeLevelId", gradeLevelId)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        programGradeSubjectId = ((Number) em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
            VALUES (:programGradeId, :subjectId, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("programGradeId", programGradeId)
            .setParameter("subjectId", subjectId)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        curriculumId = ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (program_grade_subject_id, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at, is_deleted, deleted_at)
            VALUES (:pgsId, :title, :sort, 'PUBLISHED', 1, :userId, :userId, NOW(), NOW(), true, NOW())
            RETURNING id
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("title", "Restore Test Curriculum " + uniqueCode())
            .setParameter("sort", DELETED_CURRICULUM_SORT)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Object[] curriculumRow() {
        return (Object[]) em.createNativeQuery("""
            SELECT is_deleted, deleted_at, status, updated_by FROM curriculum WHERE id = :id
            """)
            .setParameter("id", curriculumId)
            .getSingleResult();
    }

    @Test
    void restoreSoftDeletedCurriculum() {
        CurriculumResponse response = curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId);

        assertThat(response).isNotNull();
        assertThat(response.getId()).isEqualTo(curriculumId);
        assertThat(response.getStatus()).isEqualTo("PUBLISHED");

        em.flush();

        Object[] row = curriculumRow();
        assertThat(row[0]).isIn(false, 0, "false");
        assertThat(row[1]).isNull();
    }

    @Test
    void restoreDeletedCurriculum_preservesOriginalStatus() {
        CurriculumResponse response = curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId);

        assertThat(response.getStatus()).isEqualTo("PUBLISHED");
    }

    @Test
    void restoreActiveCurriculum_isIdempotent() {
        em.createNativeQuery("""
            UPDATE curriculum SET is_deleted = false, deleted_at = NULL WHERE id = :id
            """)
            .setParameter("id", curriculumId)
            .executeUpdate();
        em.flush();

        CurriculumResponse response = curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId);

        assertThat(response).isNotNull();
        assertThat(response.getId()).isEqualTo(curriculumId);
    }

    @Test
    void restoreNonExistentCurriculum_throws404() {
        assertThatThrownBy(() -> curriculumService.restore(999999L, new CurriculumRestoreRequest(), userId))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void restoreWithDeletedProgramGradeSubject_throws404() {
        em.createNativeQuery("""
            UPDATE program_grade_subject SET is_deleted = true, deleted_at = NOW() WHERE id = :id
            """)
            .setParameter("id", programGradeSubjectId)
            .executeUpdate();
        em.flush();

        assertThatThrownBy(() -> curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("ProgramGradeSubject not found");
    }

    @Test
    void restoreWithDeletedProgram_throws404() {
        em.createNativeQuery("""
            UPDATE program SET is_deleted = true, deleted_at = NOW() WHERE id = :id
            """)
            .setParameter("id", programId)
            .executeUpdate();
        em.flush();

        assertThatThrownBy(() -> curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Program not found");
    }

    @Test
    void restoreWhenDuplicateKeyExists_throws409() {
        Long otherCurriculumId = ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (program_grade_subject_id, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at, is_deleted)
            VALUES (:pgsId, :title, :sort, 'DRAFT', 1, :userId, :userId, NOW(), NOW(), false)
            RETURNING id
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("title", "Conflicting Curriculum")
            .setParameter("sort", DELETED_CURRICULUM_SORT)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        em.flush();

        assertThatThrownBy(() -> curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Active curriculum already exists");
    }
}
