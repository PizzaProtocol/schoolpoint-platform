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
    private Long gradeSubjectId;
    private Long curriculumId;

    private long seq = 0;

    private String uniqueCode() {
        return "restore-" + (++seq) + "-" + System.nanoTime();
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
            .setParameter("username", "restore-test-" + System.nanoTime())
            .getSingleResult()).longValue();

        em.createNativeQuery("""
            INSERT INTO education_system (id, code, name, created_by, updated_by, created_at, updated_at)
            VALUES (999, :code, 'Test System', :userId, :userId, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
            """)
            .setParameter("code", "SYS-" + uniqueCode())
            .setParameter("userId", userId)
            .executeUpdate();

        programId = ((Number) em.createNativeQuery("""
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (999, :title, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("title", "Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        Long subjectId = ((Number) em.createNativeQuery("""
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

        Long gradeId = ((Number) em.createNativeQuery("""
            INSERT INTO grade (id, name, code, sort_order, created_by, updated_by, created_at, updated_at)
            VALUES (:id, :name, :code, :sort, :userId, :userId, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
            RETURNING id
            """)
            .setParameter("id", 9999L)
            .setParameter("name", "Test Grade")
            .setParameter("code", uniqueCode())
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        gradeSubjectId = ((Number) em.createNativeQuery("""
            INSERT INTO grade_subject (program_id, subject_id, grade_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :subjectId, :gradeId, :code, :title, :sort, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("programId", programId)
            .setParameter("subjectId", subjectId)
            .setParameter("gradeId", gradeId)
            .setParameter("code", uniqueCode())
            .setParameter("title", "GS " + uniqueCode())
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        curriculumId = ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (grade_subject_id, grade_level, title, sort_order, status, is_active, created_by, updated_by, created_at, updated_at, is_deleted, deleted_at)
            VALUES (:gsId, :gradeLevel, :title, :sort, 'PUBLISHED', true, :userId, :userId, NOW(), NOW(), true, NOW())
            RETURNING id
            """)
            .setParameter("gsId", gradeSubjectId)
            .setParameter("gradeLevel", "10-A")
            .setParameter("title", "Restore Test Curriculum " + uniqueCode())
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> curriculumRow() {
        return (Map<String, Object>) em.createNativeQuery("""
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

        Map<String, Object> row = curriculumRow();
        assertThat(row.get("is_deleted")).isIn(false, 0, "false");
        assertThat(row.get("deleted_at")).isNull();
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
    void restoreWithDeletedGradeSubject_throws404() {
        em.createNativeQuery("""
            UPDATE grade_subject SET is_deleted = true, deleted_at = NOW() WHERE id = :id
            """)
            .setParameter("id", gradeSubjectId)
            .executeUpdate();
        em.flush();

        assertThatThrownBy(() -> curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("GradeSubject not found");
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
        String gradeLevel = "10-A";
        Long otherCurriculumId = ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (grade_subject_id, grade_level, title, sort_order, status, is_active, created_by, updated_by, created_at, updated_at, is_deleted)
            VALUES (:gsId, :gradeLevel, :title, :sort, 'DRAFT', true, :userId, :userId, NOW(), NOW(), false)
            RETURNING id
            """)
            .setParameter("gsId", gradeSubjectId)
            .setParameter("gradeLevel", gradeLevel)
            .setParameter("title", "Conflicting Curriculum")
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        em.flush();

        assertThatThrownBy(() -> curriculumService.restore(curriculumId, new CurriculumRestoreRequest(), userId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Active curriculum already exists");
    }
}
