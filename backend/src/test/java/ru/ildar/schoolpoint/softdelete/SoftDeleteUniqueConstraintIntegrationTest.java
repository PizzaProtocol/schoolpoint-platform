package ru.ildar.schoolpoint.softdelete;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;


import static org.assertj.core.api.Assertions.assertThatCode;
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
class SoftDeleteUniqueConstraintIntegrationTest {

    @PersistenceContext
    private EntityManager em;

    private Long userId;

    private long seq;

    private String uniqueCode() {
        return "t-" + (++seq) + "-" + System.nanoTime();
    }

    private long uniqueId() {
        return (++seq) + System.nanoTime();
    }

    private int uniqueSort() {
        return (int) ((++seq) + System.nanoTime() & 0x7fffffff);
    }

    @BeforeEach
    void setUp() {
        seq = 0;
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "softdel-" + System.nanoTime())
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // SubjectType — partial unique index on (code) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class SubjectTypeTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            String code = uniqueCode();
            int sort1 = uniqueSort();
            int sort2 = uniqueSort();
            insertSubjectType(code, "Test", sort1);
            softDeleteByCode("subject_type", code);
            assertThatCode(() -> insertSubjectType(code, "Recreated", sort2))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            String code = uniqueCode();
            insertSubjectType(code, "Test", uniqueSort());
            assertThatThrownBy(() -> insertSubjectType(code, "Duplicate", uniqueSort()))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // LearningArea — partial unique index on (code) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class LearningAreaTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            String code = uniqueCode();
            insertLearningArea(code, "Test", uniqueSort());
            softDeleteByCode("learning_area", code);
            assertThatCode(() -> insertLearningArea(code, "Recreated", uniqueSort()))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            String code = uniqueCode();
            insertLearningArea(code, "Test", uniqueSort());
            assertThatThrownBy(() -> insertLearningArea(code, "Duplicate", uniqueSort()))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // Draft — partial unique index on (content_type, content_id) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class DraftTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            long contentId = uniqueId();
            insertDraft("TYPE", contentId);
            softDraftDelete("TYPE", contentId);
            assertThatCode(() -> insertDraft("TYPE", contentId))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            long contentId = uniqueId();
            insertDraft("TYPE", contentId);
            assertThatThrownBy(() -> insertDraft("TYPE", contentId))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // GradeSubject — (program_id, code) AND (subject_id, grade_id)
    //   partial indexes WHERE is_deleted = false
    // =========================================================================

    @Nested
    class GradeSubjectTest {

        @Test
        void programCode_softDeleteThenRecreate_shouldSucceed() {
            String code = uniqueCode();
            long programId = uniqueId();
            insertGradeSubject(code, programId, uniqueId(), uniqueId());
            softDeleteByCode("grade_subject", code);
            assertThatCode(() -> insertGradeSubject(code, programId, uniqueId(), uniqueId()))
                .doesNotThrowAnyException();
        }

        @Test
        void programCode_createDuplicate_shouldThrow() {
            String code = uniqueCode();
            long programId = uniqueId();
            insertGradeSubject(code, programId, uniqueId(), uniqueId());
            assertThatThrownBy(() -> insertGradeSubject(code, programId, uniqueId(), uniqueId()))
                .isInstanceOf(ConstraintViolationException.class);
        }

        @Test
        void subjectGrade_softDeleteThenRecreate_shouldSucceed() {
            long subjectId = uniqueId();
            long gradeId = uniqueId();
            insertGradeSubject(uniqueCode(), uniqueId(), subjectId, gradeId);
            softDeleteBySubjectGrade(subjectId, gradeId);
            assertThatCode(() -> insertGradeSubject(uniqueCode(), uniqueId(), subjectId, gradeId))
                .doesNotThrowAnyException();
        }

        @Test
        void subjectGrade_createDuplicate_shouldThrow() {
            long subjectId = uniqueId();
            long gradeId = uniqueId();
            insertGradeSubject(uniqueCode(), uniqueId(), subjectId, gradeId);
            assertThatThrownBy(() -> insertGradeSubject(uniqueCode(), uniqueId(), subjectId, gradeId))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // Topic — partial unique index on (grade_subject_id, code) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class TopicTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            String code = uniqueCode();
            insertTopic(gsId, code);
            softDeleteByCode("topic", code);
            assertThatCode(() -> insertTopic(gsId, code))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            String code = uniqueCode();
            insertTopic(gsId, code);
            assertThatThrownBy(() -> insertTopic(gsId, code))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // Lesson — partial unique index on (topic_id, code) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class LessonTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            Long topicId = insertTopic(gsId, uniqueCode());
            String code = uniqueCode();
            insertLesson(topicId, code);
            softDeleteByCode("lesson", code);
            assertThatCode(() -> insertLesson(topicId, code))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            Long topicId = insertTopic(gsId, uniqueCode());
            String code = uniqueCode();
            insertLesson(topicId, code);
            assertThatThrownBy(() -> insertLesson(topicId, code))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // Activity — partial unique index on (lesson_id, code) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class ActivityTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            Long topicId = insertTopic(gsId, uniqueCode());
            Long lessonId = insertLesson(topicId, uniqueCode());
            String code = uniqueCode();
            insertActivity(lessonId, code);
            softDeleteByCode("activity", code);
            assertThatCode(() -> insertActivity(lessonId, code))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            Long topicId = insertTopic(gsId, uniqueCode());
            Long lessonId = insertLesson(topicId, uniqueCode());
            String code = uniqueCode();
            insertActivity(lessonId, code);
            assertThatThrownBy(() -> insertActivity(lessonId, code))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // Curriculum — partial unique index on (grade_subject_id, grade_level) WHERE is_deleted = false
    // =========================================================================

    @Nested
    class CurriculumTest {

        @Test
        void softDeleteThenRecreate_shouldSucceed() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            String gradeLevel = uniqueCode();
            insertCurriculum(gsId, gradeLevel);
            softDeleteCurriculum(gsId, gradeLevel);
            assertThatCode(() -> insertCurriculum(gsId, gradeLevel))
                .doesNotThrowAnyException();
        }

        @Test
        void createDuplicate_shouldThrow() {
            Long gsId = insertGradeSubject(uniqueCode(), uniqueId(), uniqueId(), uniqueId());
            String gradeLevel = uniqueCode();
            insertCurriculum(gsId, gradeLevel);
            assertThatThrownBy(() -> insertCurriculum(gsId, gradeLevel))
                .isInstanceOf(ConstraintViolationException.class);
        }
    }

    // =========================================================================
    // Helpers — SubjectType
    // =========================================================================

    private void insertSubjectType(String code, String name, int sortOrder) {
        em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :sortOrder, 1, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", code)
            .setParameter("name", name)
            .setParameter("nameKey", "key." + code)
            .setParameter("sortOrder", sortOrder)
            .setParameter("userId", userId)
            .executeUpdate();
    }

    // =========================================================================
    // Helpers — LearningArea
    // =========================================================================

    private void insertLearningArea(String code, String name, int sortOrder) {
        em.createNativeQuery("""
            INSERT INTO learning_area (code, name, name_key, sort_order, education_system_id, is_active, created_by, updated_by, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :sortOrder, 1, true, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", code)
            .setParameter("name", name)
            .setParameter("nameKey", "key." + code)
            .setParameter("sortOrder", sortOrder)
            .setParameter("userId", userId)
            .executeUpdate();
    }

    // =========================================================================
    // Helpers — Draft
    // =========================================================================

    private void insertDraft(String contentType, Long contentId) {
        em.createNativeQuery("""
            INSERT INTO draft (content_type, content_id, content_data, author_id, visibility_scope, created_by, updated_by, created_at, updated_at)
            VALUES (:contentType, :contentId, '{}', :userId, 'PRIVATE', :userId, :userId, NOW(), NOW())
            """)
            .setParameter("contentType", contentType)
            .setParameter("contentId", contentId)
            .setParameter("userId", userId)
            .executeUpdate();
    }

    // =========================================================================
    // Helpers — GradeSubject
    // =========================================================================

    private Long insertGradeSubject(String code, Long programId, Long subjectId, Long gradeId) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO grade_subject (program_id, subject_id, grade_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :subjectId, :gradeId, :code, :title, :sort, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", code)
            .setParameter("title", "GS " + code)
            .setParameter("programId", programId)
            .setParameter("subjectId", subjectId)
            .setParameter("gradeId", gradeId)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // Helpers — Topic
    // =========================================================================

    private Long insertTopic(Long gradeSubjectId, String code) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO topic (grade_subject_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:gsId, :code, :title, :sort, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("gsId", gradeSubjectId)
            .setParameter("code", code)
            .setParameter("title", "TP " + code)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // Helpers — Lesson
    // =========================================================================

    private Long insertLesson(Long topicId, String code) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, :title, :sort, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("topicId", topicId)
            .setParameter("code", code)
            .setParameter("title", "LS " + code)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // Helpers — Activity
    // =========================================================================

    private Long insertActivity(Long lessonId, String code) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, created_by, updated_by, created_at, updated_at)
            VALUES (:lessonId, :code, :title, 'TASK', :sort, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("lessonId", lessonId)
            .setParameter("code", code)
            .setParameter("title", "AC " + code)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // Helpers — Curriculum
    // =========================================================================

    private Long insertCurriculum(Long gradeSubjectId, String gradeLevel) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (grade_subject_id, grade_level, title, sort_order, status, is_active, created_by, updated_by, created_at, updated_at)
            VALUES (:gsId, :gradeLevel, :title, :sort, 'DRAFT', true, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("gsId", gradeSubjectId)
            .setParameter("gradeLevel", gradeLevel)
            .setParameter("title", "CR " + gradeLevel)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // Soft-delete helpers
    // =========================================================================

    private void softDeleteByCode(String table, String code) {
        em.createNativeQuery("""
            UPDATE %s SET is_deleted = true, deleted_at = NOW() WHERE code = :code
            """.formatted(table))
            .setParameter("code", code)
            .executeUpdate();
    }

    private void softDraftDelete(String contentType, Long contentId) {
        em.createNativeQuery("""
            UPDATE draft SET is_deleted = true, deleted_at = NOW()
            WHERE content_type = :contentType AND content_id = :contentId
            """)
            .setParameter("contentType", contentType)
            .setParameter("contentId", contentId)
            .executeUpdate();
    }

    private void softDeleteBySubjectGrade(Long subjectId, Long gradeId) {
        em.createNativeQuery("""
            UPDATE grade_subject SET is_deleted = true, deleted_at = NOW()
            WHERE subject_id = :subjectId AND grade_id = :gradeId
            """)
            .setParameter("subjectId", subjectId)
            .setParameter("gradeId", gradeId)
            .executeUpdate();
    }

    private void softDeleteCurriculum(Long gradeSubjectId, String gradeLevel) {
        em.createNativeQuery("""
            UPDATE curriculum SET is_deleted = true, deleted_at = NOW()
            WHERE grade_subject_id = :gsId AND grade_level = :gradeLevel
            """)
            .setParameter("gsId", gradeSubjectId)
            .setParameter("gradeLevel", gradeLevel)
            .executeUpdate();
    }
}
