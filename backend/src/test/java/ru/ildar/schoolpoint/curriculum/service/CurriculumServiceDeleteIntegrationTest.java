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
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.service.CurriculumService;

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
class CurriculumServiceDeleteIntegrationTest {

    @Autowired
    private CurriculumService curriculumService;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long programGradeSubjectId;
    private Long curriculumId;

    private long seq = 0;

    private String uniqueCode() {
        return "del-" + (++seq) + "-" + System.nanoTime();
    }

    private int uniqueSort() {
        return (int) ((++seq) + System.nanoTime() & 0x7fffffff);
    }

    private String shortCode() {
        return "g" + (++seq) + (System.nanoTime() & 0xfff);
    }

    private Long insertChain() {
        Long programId = ((Number) em.createNativeQuery("""
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (999, :title, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("title", "Delete Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        Long subjectId = ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.subject', 1, :sort, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", "Test Subject " + uniqueCode())
            .setParameter("sort", uniqueSort())
            .getSingleResult()).longValue();

        Long gradeLevelId = ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, is_active, created_at, updated_at)
            VALUES (:code, 'Delete Grade', 'key.grade', :level, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", shortCode())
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

    @BeforeEach
    void setUp() {
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "delete-test-" + System.nanoTime())
            .getSingleResult()).longValue();

        em.createNativeQuery("""
            INSERT INTO education_system (id, code, name, created_by, updated_by, created_at, updated_at)
            VALUES (999, :code, 'Test System', :userId, :userId, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
            """)
            .setParameter("code", "SYS-" + uniqueCode().toUpperCase())
            .setParameter("userId", userId)
            .executeUpdate();

        programGradeSubjectId = insertChain();

        curriculumId = ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (program_grade_subject_id, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :title, :sort, 'DRAFT', 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("title", "Delete Test Curriculum " + uniqueCode())
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Object curriculumField(String column) {
        return em.createNativeQuery("SELECT " + column + " FROM curriculum WHERE id = :id")
            .setParameter("id", curriculumId)
            .getSingleResult();
    }

    @Test
    void deleteDraftCurriculumWithoutTopics() {
        curriculumService.delete(curriculumId, userId);

        em.flush();

        Object isDeleted = curriculumField("is_deleted");
        assertThat(isDeleted).isIn(true, 1, "true");
    }

    @Test
    void deleteCurriculumWithTopics_throws409() {
        em.createNativeQuery("""
            INSERT INTO topic (curriculum_id, title, code, status, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:curriculumId, :title, :code, 'DRAFT', :sort, 1, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("curriculumId", curriculumId)
            .setParameter("title", "Test Topic " + uniqueCode())
            .setParameter("code", "T" + (++seq))
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .executeUpdate();
        em.flush();

        assertThatThrownBy(() -> curriculumService.delete(curriculumId, userId))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active topics")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("Curriculum");
                    assertThat(children.getChildResource()).isEqualTo("Topic");
                });

        Object isDeleted = curriculumField("is_deleted");
        assertThat(isDeleted).isIn(false, 0, "false");
    }

    @Test
    void deletePublishedCurriculum_throws409() {
        em.createNativeQuery("""
            UPDATE curriculum SET status = 'PUBLISHED' WHERE id = :id
            """)
            .setParameter("id", curriculumId)
            .executeUpdate();
        em.flush();

        assertThatThrownBy(() -> curriculumService.delete(curriculumId, userId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("published");

        Object isDeleted = curriculumField("is_deleted");
        assertThat(isDeleted).isIn(false, 0, "false");
    }

    @Test
    void deleteNonExistentCurriculum_throws404() {
        assertThatThrownBy(() -> curriculumService.delete(999999L, userId))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Curriculum not found");
    }
}
