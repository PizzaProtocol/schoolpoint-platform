package ru.ildar.schoolpoint.education.infrastructure.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Integration test for {@link EducationLessonRepository#countByTopicIdsGrouped}.
 *
 * <p>Covers:
 * <ul>
 *   <li>{@code countByTopicIdsGrouped} excludes deleted lessons ({@code is_deleted = true}).</li>
 *   <li>Counts are grouped correctly by topic ID.</li>
 * </ul>
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class EducationLessonRepositoryIntegrationTest extends BaseIntegrationTest {

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private EducationLessonRepository lessonRepository;

    @Autowired
    private EducationTopicRepository topicRepository;

    private Long userId;
    private Long educationSystemId;
    private Long programId;
    private Long gradeLevelId;
    private Long programGradeId;
    private Long subjectTypeId;
    private Long subjectId;
    private Long pgsId;

    private long seq = 0;

    @BeforeEach
    void setUp() {
        userId = insertUser();
        educationSystemId = insertEducationSystem(userId);
        subjectTypeId = insertSubjectType(educationSystemId, userId);
        subjectId = insertSubject(subjectTypeId);
        programId = insertProgram(educationSystemId, userId);
        gradeLevelId = insertGradeLevel(educationSystemId, userId);
        programGradeId = insertProgramGrade(programId, gradeLevelId, userId);
        pgsId = insertProgramGradeSubject(programGradeId, subjectId, 1, userId);
    }

    // ── Fixtures ──────────────────────────────────────────────────────

    private Long insertUser() {
        return testUserFactory.createTeacher("teacher-" + (++seq) + "@test.com", "password123").getId();
    }

    private Long insertEducationSystem(Long userId) {
        em.createNativeQuery("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'ES', true, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", "ES-" + (++seq))
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
            .setParameter("code", "ES-" + seq)
            .getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long educationSystemId, Long userId) {
        em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'st', 'key.st', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", "st-" + (++seq))
            .setParameter("esId", educationSystemId)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
            .setParameter("code", "st-" + seq)
            .getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.subject', :typeId, 1, true, NOW(), NOW())
            """)
            .setParameter("name", "Subject " + (++seq))
            .setParameter("typeId", subjectTypeId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_dictionary WHERE name = :name")
            .setParameter("name", "Subject " + seq)
            .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        em.createNativeQuery("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, 'Program', 1, false, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("esId", educationSystemId)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_program WHERE title = :title")
            .setParameter("title", "Program")
            .getSingleResult()).longValue();
    }

    private Long insertGradeLevel(Long educationSystemId, Long userId) {
        em.createNativeQuery("""
            INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Grade', 1, 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("code", "gl-" + (++seq))
            .setParameter("esId", educationSystemId)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
            .setParameter("code", "gl-" + seq)
            .getSingleResult()).longValue();
    }

    private Long insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("programId", programId)
            .setParameter("gradeLevelId", gradeLevelId)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM program_grade WHERE program_id = :pid AND grade_level_id = :gid")
            .setParameter("pid", programId)
            .setParameter("gid", gradeLevelId)
            .getSingleResult()).longValue();
    }

    private Long insertProgramGradeSubject(Long programGradeId, Long subjectId, int sortOrder, Long userId) {
        em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgId, :subjectId, :sortOrder, true, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("pgId", programGradeId)
            .setParameter("subjectId", subjectId)
            .setParameter("sortOrder", sortOrder)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjId")
            .setParameter("pgId", programGradeId)
            .setParameter("subjId", subjectId)
            .getSingleResult()).longValue();
    }

    private Long insertTopic(Long pgsId, Long userId, boolean isDeleted) {
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:pgsId, :code, :title, 1, 'DRAFT', 'PRIVATE', 1, :isDeleted, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("pgsId", pgsId)
            .setParameter("code", "topic-" + (++seq))
            .setParameter("title", "Topic " + seq)
            .setParameter("isDeleted", isDeleted)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
            .setParameter("code", "topic-" + seq)
            .getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId, boolean isDeleted, int sortOrder) {
        return insertLesson(topicId, userId, isDeleted, sortOrder, "DRAFT");
    }

    private Long insertLesson(Long topicId, Long userId, boolean isDeleted, int sortOrder, String status) {
        em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'Lesson', :sortOrder, :status, 1, :isDeleted, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("topicId", topicId)
            .setParameter("code", "lesson-" + (++seq))
            .setParameter("sortOrder", sortOrder)
            .setParameter("status", status)
            .setParameter("isDeleted", isDeleted)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
            .setParameter("code", "lesson-" + seq)
            .getSingleResult()).longValue();
    }

    // ── Tests ─────────────────────────────────────────────────────────

    @Test
    @DisplayName("countByTopicIdsGrouped excludes deleted lessons")
    void countByTopicIdsGrouped_excludesDeletedLessons() {
        // Given: two topics, each with an active and a deleted lesson
        Long topic1 = insertTopic(pgsId, userId, false);
        Long topic2 = insertTopic(pgsId, userId, false);
        em.flush();

        insertLesson(topic1, userId, false, 1); // active
        insertLesson(topic1, userId, false, 2); // active
        insertLesson(topic1, userId, true, 3);  // deleted — must be excluded

        insertLesson(topic2, userId, false, 1); // active
        insertLesson(topic2, userId, true, 2);  // deleted — must be excluded
        em.flush();
        em.clear();

        // When: counting lessons grouped by topic
        List<Object[]> rows = lessonRepository.countByTopicIdsGrouped(List.of(topic1, topic2));

        // Then: only active lessons are counted
        Map<Long, Long> counts = toCountMap(rows);
        assertThat(counts).containsExactly(
                Map.entry(topic1, 2L),
                Map.entry(topic2, 1L)
        );
    }

    @Test
    @DisplayName("countByTopicIdsGrouped omits topic without any lessons")
    void countByTopicIdsGrouped_topicWithoutLessons_absent() {
        // Given: one topic with a lesson and one topic without lessons at all
        Long topicWithLessons = insertTopic(pgsId, userId, false);
        Long topicWithoutLessons = insertTopic(pgsId, userId, false);
        em.flush();

        insertLesson(topicWithLessons, userId, false, 1);
        em.flush();
        em.clear();

        // When: counting for both topics
        List<Object[]> rows = lessonRepository.countByTopicIdsGrouped(
                List.of(topicWithLessons, topicWithoutLessons));

        // Then: topic without lessons is absent from the result
        Map<Long, Long> counts = toCountMap(rows);
        assertThat(counts).containsOnly(Map.entry(topicWithLessons, 1L));
        assertThat(counts).doesNotContainKey(topicWithoutLessons);
    }

    @Test
    @DisplayName("countByTopicIdsGrouped returns empty for topics with only deleted lessons")
    void countByTopicIdsGrouped_onlyDeletedLessons() {
        // Given: a topic with only deleted lessons
        Long topic = insertTopic(pgsId, userId, false);
        insertLesson(topic, userId, true, 1);
        insertLesson(topic, userId, true, 2);
        em.flush();
        em.clear();

        // When: counting
        List<Object[]> rows = lessonRepository.countByTopicIdsGrouped(List.of(topic));

        // Then: topic is absent from results (no active lessons)
        assertThat(rows).isEmpty();
    }

    @Test
    @DisplayName("countByTopicIdsGrouped counts DRAFT and PUBLISHED, excludes ARCHIVED and deleted")
    void countByTopicIdsGrouped_countsDraftAndPublished_excludesArchivedAndDeleted() {
        Long topic1 = insertTopic(pgsId, userId, false);
        Long topic2 = insertTopic(pgsId, userId, false);
        Long archivedOnlyTopic = insertTopic(pgsId, userId, false);
        em.flush();

        insertLesson(topic1, userId, false, 1, "DRAFT");
        insertLesson(topic1, userId, false, 2, "PUBLISHED");
        insertLesson(topic1, userId, false, 3, "ARCHIVED");       // archived — excluded
        insertLesson(topic1, userId, true, 4, "PUBLISHED");       // deleted — excluded

        insertLesson(topic2, userId, false, 1, "PUBLISHED");
        insertLesson(topic2, userId, false, 2, "ARCHIVED");       // archived — excluded

        insertLesson(archivedOnlyTopic, userId, false, 1, "ARCHIVED");
        em.flush();
        em.clear();

        List<Object[]> rows = lessonRepository.countByTopicIdsGrouped(
                List.of(topic1, topic2, archivedOnlyTopic));

        Map<Long, Long> counts = toCountMap(rows);
        assertThat(counts).containsExactly(
                Map.entry(topic1, 2L),  // DRAFT + PUBLISHED
                Map.entry(topic2, 1L)   // PUBLISHED only
        );
        assertThat(counts).doesNotContainKey(archivedOnlyTopic);
    }

    @Test
    @DisplayName("countByTopicIdAndIsDeletedFalse counts DRAFT and PUBLISHED, excludes ARCHIVED and deleted")
    void countByTopicIdAndIsDeletedFalse_countsDraftAndPublished_excludesArchivedAndDeleted() {
        Long topic = insertTopic(pgsId, userId, false);
        em.flush();

        insertLesson(topic, userId, false, 1, "DRAFT");
        insertLesson(topic, userId, false, 2, "PUBLISHED");
        insertLesson(topic, userId, false, 3, "ARCHIVED");
        insertLesson(topic, userId, true, 4, "DRAFT");
        em.flush();
        em.clear();

        assertThat(lessonRepository.countByTopicIdAndIsDeletedFalse(topic)).isEqualTo(2L);
    }

    @Test
    @DisplayName("countByTopicIdsGrouped returns empty for topics with only archived lessons")
    void countByTopicIdsGrouped_onlyArchivedLessons() {
        Long topic = insertTopic(pgsId, userId, false);
        insertLesson(topic, userId, false, 1, "ARCHIVED");
        insertLesson(topic, userId, false, 2, "ARCHIVED");
        em.flush();
        em.clear();

        List<Object[]> rows = lessonRepository.countByTopicIdsGrouped(List.of(topic));

        assertThat(rows).isEmpty();
    }

    @Test
    @DisplayName("countByTopicIdsGrouped returns empty for unknown topic IDs")
    void countByTopicIdsGrouped_unknownIds() {
        // When: counting for non-existent topic IDs
        List<Object[]> rows = lessonRepository.countByTopicIdsGrouped(List.of(99999L, 88888L));

        // Then: empty result
        assertThat(rows).isEmpty();
    }

    // ── Helpers ───────────────────────────────────────────────────────

    private static Map<Long, Long> toCountMap(List<Object[]> rows) {
        return rows.stream()
                .collect(java.util.stream.Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> ((Number) row[1]).longValue(),
                        Long::sum
                ));
    }
}
