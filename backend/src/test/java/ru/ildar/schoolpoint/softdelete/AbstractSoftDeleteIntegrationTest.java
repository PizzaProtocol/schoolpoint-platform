package ru.ildar.schoolpoint.softdelete;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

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
public abstract class AbstractSoftDeleteIntegrationTest {

    @PersistenceContext
    protected EntityManager em;

    protected Long userId;

    private long seq;

    protected String uniqueCode() {
        return "t-" + (++seq) + "-" + System.nanoTime();
    }

    protected long uniqueId() {
        return (++seq) + System.nanoTime();
    }

    protected int uniqueSort() {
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

    protected void insertSubjectType(String code, String name, int sortOrder) {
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

    protected void insertLearningArea(String code, String name, int sortOrder) {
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

    protected void insertDraft(String contentType, Long contentId) {
        em.createNativeQuery("""
            INSERT INTO draft (content_type, content_id, content_data, author_id, visibility_scope, created_by, updated_by, created_at, updated_at)
            VALUES (:contentType, :contentId, '{}', :userId, 'PRIVATE', :userId, :userId, NOW(), NOW())
            """)
            .setParameter("contentType", contentType)
            .setParameter("contentId", contentId)
            .setParameter("userId", userId)
            .executeUpdate();
    }

    protected Long insertProgram() {
        return ((Number) em.createNativeQuery("""
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (1, :title, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("title", "PR " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    protected Long insertGradeLevel(String name) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, is_active, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :level, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", uniqueCode())
            .setParameter("name", name)
            .setParameter("nameKey", "key." + name)
            .setParameter("level", uniqueSort())
            .getSingleResult()).longValue();
    }

    protected Long insertSubject(Long subjectTypeId, String name) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, :nameKey, :typeId, :sort, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", name)
            .setParameter("nameKey", "key." + name)
            .setParameter("typeId", subjectTypeId)
            .setParameter("sort", uniqueSort())
            .getSingleResult()).longValue();
    }

    protected Long insertProgramGrade(Long programId, Long gradeLevelId) {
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

    protected Long insertProgramGradeSubject(Long programGradeId, Long subjectId) {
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

    protected Long insertTopic(Long curriculumId, String code) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO topic (curriculum_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:curriculumId, :code, :title, :sort, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("curriculumId", curriculumId)
            .setParameter("code", code)
            .setParameter("title", "TP " + code)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    protected Long insertLesson(Long topicId, String code) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, :title, :sort, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("topicId", topicId)
            .setParameter("code", code)
            .setParameter("title", "LS " + code)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    protected Long insertActivity(Long lessonId, String code) {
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

    protected Long insertCurriculum(Long programGradeSubjectId, String title, Integer sortOrder) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (program_grade_subject_id, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :title, :sort, 'DRAFT', 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("title", title)
            .setParameter("sort", sortOrder)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    protected void softDeleteByCode(String table, String code) {
        em.createNativeQuery("""
            UPDATE %s SET is_deleted = true, deleted_at = NOW() WHERE code = :code
            """.formatted(table))
            .setParameter("code", code)
            .executeUpdate();
    }

    protected void softDraftDelete(String contentType, Long contentId) {
        em.createNativeQuery("""
            UPDATE draft SET is_deleted = true, deleted_at = NOW()
            WHERE content_type = :contentType AND content_id = :contentId
            """)
            .setParameter("contentType", contentType)
            .setParameter("contentId", contentId)
            .executeUpdate();
    }

    protected void softDeleteCurriculum(Long programGradeSubjectId, Integer sortOrder) {
        em.createNativeQuery("""
            UPDATE curriculum SET is_deleted = true, deleted_at = NOW()
            WHERE program_grade_subject_id = :pgsId AND sort_order = :sortOrder
            """)
            .setParameter("pgsId", programGradeSubjectId)
            .setParameter("sortOrder", sortOrder)
            .executeUpdate();
    }

    protected EducationFixture createFullHierarchy() {
        Long programId = insertProgram();
        Long gradeLevelId = insertGradeLevel("Grade " + uniqueCode());
        insertSubjectType(uniqueCode(), "Type " + uniqueCode(), uniqueSort());
        Long subjectTypeId = ((Number) em.createNativeQuery(
                "SELECT id FROM subject_type WHERE education_system_id = 1 ORDER BY id DESC LIMIT 1")
                .getSingleResult()).longValue();
        Long subjectId = insertSubject(subjectTypeId, "Subject " + uniqueCode());
        Long programGradeId = insertProgramGrade(programId, gradeLevelId);
        Long pgsId = insertProgramGradeSubject(programGradeId, subjectId);

        int curriculumSort = uniqueSort();
        Long curriculumId = insertCurriculum(pgsId, "CR " + uniqueCode(), curriculumSort);
        String topicCode = uniqueCode();
        Long topicId = insertTopic(curriculumId, topicCode);
        String lessonCode = uniqueCode();
        Long lessonId = insertLesson(topicId, lessonCode);
        String activityCode = uniqueCode();
        Long activityId = insertActivity(lessonId, activityCode);
        return new EducationFixture(pgsId, curriculumSort, curriculumId, topicId, lessonId, activityId);
    }
}
