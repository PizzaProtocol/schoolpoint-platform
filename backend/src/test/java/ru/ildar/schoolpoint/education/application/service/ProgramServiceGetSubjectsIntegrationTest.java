package ru.ildar.schoolpoint.education.application.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Integration test for the full {@link ProgramService#getSubjects(Long, Long)} flow
 * against a real test database.
 *
 * <p>Verifies:
 * <ul>
 *   <li>correct aggregation of {@code lessonsActualTotal} / {@code lessonsPlannedTotal}
 *       across multiple subjects and topics, ignoring soft-deleted topics/lessons;</li>
 *   <li>constant, bounded number of SQL statements (no N+1) when the number of
 *       subjects and topics grows;</li>
 *   <li>empty subject list returns an empty result without topic/lesson queries.</li>
 * </ul>
 *
 * <p>Query count is measured via Hibernate {@link Statistics#getPrepareStatementCount()}
 * after {@link Statistics#clear()}. The full method is expected to issue exactly
 * 5 SQL statements: active program, ordered subjects, user, batch topics
 * (with {@code @EntityGraph}), and grouped lesson counts. Accessing
 * {@code programGrade.program.getId()} while building the response must not
 * trigger an additional query.
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
@TestPropertySource(properties = {
        "spring.main.allow-bean-definition-overriding=true",
        "spring.jpa.properties.hibernate.generate_statistics=true",
        // Keep background schedulers from adding unrelated SQL into Hibernate statistics.
        "media.deletion.worker.poll-interval-ms=3600000",
        "outbox.load-control.base-poll-interval-ms=3600000"
})
class ProgramServiceGetSubjectsIntegrationTest extends BaseIntegrationTest {

    /**
     * Active program + ordered subjects + user + batch topics + grouped lesson counts.
     */
    private static final long EXPECTED_GET_SUBJECTS_STATEMENTS = 5L;

    /**
     * Active program + ordered subjects (empty) + user; topic and lesson queries are skipped.
     */
    private static final long EXPECTED_EMPTY_GET_SUBJECTS_STATEMENTS = 3L;

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private ProgramService programService;

    @Autowired
    private AggregateCalculationService aggregateCalculationService;

    @Autowired
    private ProgramTargetUserResolver programTargetUserResolver;

    @Autowired
    private TopicQueryService topicQueryService;

    private Long userId;
    private Long educationSystemId;
    private Long subjectTypeId;
    private Long programId;
    private Long gradeLevelId;
    private Long programGradeId;

    private long seq = 0;

    @BeforeEach
    void setUp() {
        userId = insertUser();
        educationSystemId = insertEducationSystem(userId);
        subjectTypeId = insertSubjectType(educationSystemId, userId);
        programId = insertProgram(educationSystemId, userId);
        gradeLevelId = insertGradeLevel(educationSystemId, userId);
        programGradeId = insertProgramGrade(programId, gradeLevelId, userId);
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

    private Long insertSubject(Long subjectTypeId, String name) {
        em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, 'key.subject', :typeId, 1, true, NOW(), NOW())
            """)
            .setParameter("name", name)
            .setParameter("typeId", subjectTypeId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_dictionary WHERE name = :name")
            .setParameter("name", name)
            .getSingleResult()).longValue();
    }

    private Long insertProgram(Long educationSystemId, Long userId) {
        String title = "Program-" + (++seq);
        em.createNativeQuery("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 1, false, false, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("esId", educationSystemId)
            .setParameter("title", title)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_program WHERE title = :title")
            .setParameter("title", title)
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

    private Long insertTopic(Long pgsId, Long userId, boolean isDeleted, Integer targetLessonsCount) {
        String code = "topic-" + (++seq);
        em.createNativeQuery("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at, target_lessons_count)
            VALUES (:pgsId, :code, :title, 1, 'DRAFT', 'PRIVATE', 1, :isDeleted, 0, :userId, :userId, NOW(), NOW(), :targetLessonsCount)
            """)
            .setParameter("pgsId", pgsId)
            .setParameter("code", code)
            .setParameter("title", "Topic " + seq)
            .setParameter("isDeleted", isDeleted)
            .setParameter("userId", userId)
            .setParameter("targetLessonsCount", targetLessonsCount)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
            .setParameter("code", code)
            .getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId, boolean isDeleted, int sortOrder) {
        return insertLesson(topicId, userId, isDeleted, sortOrder, "DRAFT");
    }

    private Long insertLesson(Long topicId, Long userId, boolean isDeleted, int sortOrder, String status) {
        String code = "lesson-" + (++seq);
        em.createNativeQuery("""
            INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (:topicId, :code, 'Lesson', :sortOrder, :status, 1, :isDeleted, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("topicId", topicId)
            .setParameter("code", code)
            .setParameter("sortOrder", sortOrder)
            .setParameter("status", status)
            .setParameter("isDeleted", isDeleted)
            .setParameter("userId", userId)
            .executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code")
            .setParameter("code", code)
            .getSingleResult()).longValue();
    }

    private Statistics statistics() {
        return em.getEntityManagerFactory().unwrap(SessionFactory.class).getStatistics();
    }

    private long countActiveTopics() {
        return ((Number) em.createNativeQuery("""
            SELECT COUNT(*) FROM topic t
            JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
            JOIN program_grade pg ON pg.id = pgs.program_grade_id
            WHERE t.is_deleted = false AND pgs.is_deleted = false AND pg.is_deleted = false
              AND pg.program_id = :programId
            """)
            .setParameter("programId", programId)
            .getSingleResult()).longValue();
    }

    private static void assertNoEntityLoads(Statistics statistics, Class<?> entityClass) {
        org.hibernate.stat.EntityStatistics entityStatistics =
                statistics.getEntityStatistics(entityClass.getName());
        long loadCount = entityStatistics == null
                ? 0L
                : entityStatistics.getLoadCount() + entityStatistics.getFetchCount();
        assertThat(loadCount)
                .as("No %s entities must be loaded when the program has no subjects",
                        entityClass.getSimpleName())
                .isZero();
    }

    // ── Tests ─────────────────────────────────────────────────────────

    /**
     * Ожидаемые 5 SQL-запросов:
     * <ol>
     *   <li>{@code education_program} — {@code getActiveProgram(programId)};</li>
     *   <li>{@code program_grade_subject} — {@code findByProgramIdOrdered(programId)};</li>
     *   <li>{@code users} — {@code resolveUser(userId)};</li>
     *   <li>{@code topic} — batch-загрузка тем (один запрос с {@code @EntityGraph});</li>
     *   <li>{@code lesson} — grouped counts {@code countByTopicIdsGrouped}.</li>
     * </ol>
     * Здесь используется строгий {@code == 5}: набор данных фиксирован, и каждая из
     * пяти обязательных выборок должна выполниться ровно один раз. В N+1-тесте
     * ({@code getSubjects_sqlCountDoesNotGrowWithData}) используется ограничение
     * {@code <= 5}, потому что там проверяется инвариант «число запросов не растёт
     * при увеличении объёма данных», а не конкретный состав запросов на одном наборе.
     */
    @Test
    @DisplayName("getSubjects issues a constant number of statements and aggregates counts across subjects/topics")
    void getSubjects_constantSqlCountAndCorrectAggregates() {
        // Subject 1: default target (5) + override (10), 2 + 1 active lessons, plus deleted records
        Long subject1Id = insertSubject(subjectTypeId, "Math " + seq);
        Long pgs1 = insertProgramGradeSubject(programGradeId, subject1Id, 1, userId);
        Long topic1 = insertTopic(pgs1, userId, false, null);          // planned 5
        Long topic2 = insertTopic(pgs1, userId, false, 10);            // planned 10
        Long deletedTopic = insertTopic(pgs1, userId, true, 20);       // must be excluded

        insertLesson(topic1, userId, false, 1);
        insertLesson(topic1, userId, false, 2);
        insertLesson(topic1, userId, false, 3, "ARCHIVED");            // archived, must be excluded
        insertLesson(topic1, userId, true, 4);                         // deleted, must be excluded
        insertLesson(topic2, userId, false, 1);
        insertLesson(topic2, userId, false, 2, "ARCHIVED");            // archived, must be excluded
        insertLesson(deletedTopic, userId, false, 1);                  // belongs to deleted topic

        // Subject 2: default target (5) + override (3), 1 active lesson + deleted lesson
        Long subject2Id = insertSubject(subjectTypeId, "Physics " + seq);
        Long pgs2 = insertProgramGradeSubject(programGradeId, subject2Id, 2, userId);
        Long topic3 = insertTopic(pgs2, userId, false, null);          // planned 5
        Long topic4 = insertTopic(pgs2, userId, false, 3);             // planned 3

        insertLesson(topic3, userId, false, 1);
        insertLesson(topic3, userId, false, 2, "ARCHIVED");            // archived, must be excluded
        insertLesson(topic3, userId, true, 3);                         // deleted, must be excluded

        em.flush();
        em.clear();

        Statistics statistics = statistics();
        statistics.clear();

        List<ProgramGradeSubjectResponse> responses = programService.getSubjects(programId, userId);

        long statements = statistics.getPrepareStatementCount();

        assertThat(responses).hasSize(2);

        ProgramGradeSubjectResponse first = responses.get(0);
        assertThat(first.getId()).isEqualTo(pgs1);
        assertThat(first.getProgramGradeId()).isEqualTo(programGradeId);
        assertThat(first.getProgramId()).isEqualTo(programId);
        assertThat(first.getGradeLevelId()).isEqualTo(gradeLevelId);
        assertThat(first.getSubjectId()).isEqualTo(subject1Id);
        assertThat(first.getSubjectName()).startsWith("Math");
        assertThat(first.getLessonsActualTotal()).isEqualTo(3); // 2 + 1; archived/deleted lesson/topic ignored
        assertThat(first.getLessonsPlannedTotal()).isEqualTo(15); // 5 + 10; deleted topic ignored

        ProgramGradeSubjectResponse second = responses.get(1);
        assertThat(second.getId()).isEqualTo(pgs2);
        assertThat(second.getProgramId()).isEqualTo(programId);
        assertThat(second.getSubjectId()).isEqualTo(subject2Id);
        assertThat(second.getSubjectName()).startsWith("Physics");
        assertThat(second.getLessonsActualTotal()).isEqualTo(1); // archived/deleted lessons ignored
        assertThat(second.getLessonsPlannedTotal()).isEqualTo(8); // 5 + 3

        assertThat(statements)
                .as("getSubjects(programId, userId) must use the fixed batch query count "
                        + "(program + subjects + user + topics + lesson counts)")
                .isEqualTo(EXPECTED_GET_SUBJECTS_STATEMENTS);
    }

    @Test
    @DisplayName("ProgramService.getSubjects matches AggregateCalculationService aggregates on same fixtures")
    void getSubjects_matchesAggregateCalculationService_includingOverridesAndDeletedRecords() {
        // Subject 1: default target, override target, deleted topic; active + deleted lessons
        Long subject1Id = insertSubject(subjectTypeId, "Consistency Math " + seq);
        Long pgs1 = insertProgramGradeSubject(programGradeId, subject1Id, 1, userId);
        Long topicDefault = insertTopic(pgs1, userId, false, null);      // planned 5
        Long topicOverride = insertTopic(pgs1, userId, false, 10);       // planned 10
        Long deletedTopic = insertTopic(pgs1, userId, true, 20);         // excluded
        insertLesson(topicDefault, userId, false, 1);
        insertLesson(topicDefault, userId, false, 2);
        insertLesson(topicDefault, userId, false, 3, "ARCHIVED");       // archived lesson excluded
        insertLesson(topicDefault, userId, true, 4);                    // deleted lesson excluded
        insertLesson(topicOverride, userId, false, 1);
        insertLesson(topicOverride, userId, false, 2, "ARCHIVED");      // archived lesson excluded
        insertLesson(deletedTopic, userId, false, 1);                    // topic deleted, excluded

        // Subject 2: default target + override target; active + deleted lessons
        Long subject2Id = insertSubject(subjectTypeId, "Consistency Physics " + seq);
        Long pgs2 = insertProgramGradeSubject(programGradeId, subject2Id, 2, userId);
        Long topic3 = insertTopic(pgs2, userId, false, null);            // planned 5
        Long topic4 = insertTopic(pgs2, userId, false, 3);               // planned 3
        insertLesson(topic3, userId, false, 1);
        insertLesson(topic3, userId, false, 2, "ARCHIVED");              // archived lesson excluded
        insertLesson(topic3, userId, true, 3);                           // deleted lesson excluded

        em.flush();
        em.clear();

        List<ProgramGradeSubjectResponse> responses = programService.getSubjects(programId, userId);
        Map<Long, AggregateCalculationService.SubjectAggregate> direct =
                aggregateCalculationService.calculate(
                        List.of(pgs1, pgs2),
                        programTargetUserResolver.resolve(userId)
                );

        assertThat(responses).hasSize(2);
        for (ProgramGradeSubjectResponse response : responses) {
            AggregateCalculationService.SubjectAggregate expected = direct.get(response.getId());
            assertThat(expected).isNotNull();
            assertThat(response.getLessonsActualTotal()).isEqualTo(expected.actual());
            assertThat(response.getLessonsPlannedTotal()).isEqualTo(expected.planned());
        }
        // Explicit shared contract values: deleted topic/lessons excluded, overrides respected
        assertThat(responses.get(0).getLessonsActualTotal()).isEqualTo(3);  // 2 + 1 (draft + published)
        assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(15); // 5 + 10
        assertThat(responses.get(1).getLessonsActualTotal()).isEqualTo(1); // only published active lesson
        assertThat(responses.get(1).getLessonsPlannedTotal()).isEqualTo(8);  // 5 + 3
    }

    @Test
    @DisplayName("topic.lessonCount and subject.lessonsActualTotal return the same value on the same mixed-status fixture")
    void topicLessonCountAndSubjectActualTotal_areEqualOnSameFixture() {
        Long subjectId = insertSubject(subjectTypeId, "Counter Consistency " + seq);
        Long pgsId = insertProgramGradeSubject(programGradeId, subjectId, 1, userId);
        Long topicId = insertTopic(pgsId, userId, false, null);

        // Same topic: DRAFT + PUBLISHED counted; ARCHIVED + deleted must be excluded.
        insertLesson(topicId, userId, false, 1, "DRAFT");
        insertLesson(topicId, userId, false, 2, "PUBLISHED");
        insertLesson(topicId, userId, false, 3, "ARCHIVED");
        insertLesson(topicId, userId, true, 4, "PUBLISHED");

        em.flush();
        em.clear();

        TopicResponse groupedTopicResponse = topicQueryService
                .findTopics(pgsId, null, null, PageRequest.of(0, 20))
                .getContent()
                .get(0);
        TopicResponse singleTopicResponse = topicQueryService.findById(pgsId, topicId);
        ProgramGradeSubjectResponse subjectResponse = programService
                .getSubjects(programId, userId)
                .get(0);

        assertThat(groupedTopicResponse.getId()).isEqualTo(topicId);
        assertThat(groupedTopicResponse.getLessonCount()).isEqualTo(2);
        assertThat(singleTopicResponse.getLessonCount()).isEqualTo(2);
        assertThat(subjectResponse.getLessonsActualTotal())
                .isEqualTo(groupedTopicResponse.getLessonCount());
        assertThat(subjectResponse.getLessonsActualTotal())
                .isEqualTo(singleTopicResponse.getLessonCount());
    }

    @Test
    @DisplayName("getSubjects counts only DRAFT and PUBLISHED lessons; ARCHIVED and deleted excluded")
    void getSubjects_excludesArchivedAndDeletedLessonsFromActualTotal() {
        Long subjectId = insertSubject(subjectTypeId, "Archive Filter " + seq);
        Long pgsId = insertProgramGradeSubject(programGradeId, subjectId, 1, userId);
        Long topic = insertTopic(pgsId, userId, false, null);

        insertLesson(topic, userId, false, 1, "DRAFT");
        insertLesson(topic, userId, false, 2, "PUBLISHED");
        insertLesson(topic, userId, false, 3, "ARCHIVED");     // excluded
        insertLesson(topic, userId, true, 4, "PUBLISHED");     // excluded (deleted)

        em.flush();
        em.clear();

        List<ProgramGradeSubjectResponse> responses = programService.getSubjects(programId, userId);

        assertThat(responses).hasSize(1);
        assertThat(responses.get(0).getId()).isEqualTo(pgsId);
        assertThat(responses.get(0).getLessonsActualTotal()).isEqualTo(2); // DRAFT + PUBLISHED
        assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(5); // default target
    }

    @Test
    @DisplayName("getSubjects SQL count does not grow with more subjects/topics (no N+1)")
    void getSubjects_sqlCountDoesNotGrowWithData() {
        // Scenario 1 (small): 1 subject, 1 topic, 1 lesson
        Long smallSubjectId = insertSubject(subjectTypeId, "Small " + seq);
        Long smallPgs = insertProgramGradeSubject(programGradeId, smallSubjectId, 1, userId);
        Long smallTopic = insertTopic(smallPgs, userId, false, null);
        insertLesson(smallTopic, userId, false, 1);
        em.flush();
        em.clear();

        long smallTopicCount = countActiveTopics();
        Statistics statistics = statistics();
        statistics.clear();
        List<ProgramGradeSubjectResponse> smallResult = programService.getSubjects(programId, userId);
        long smallStatements = statistics.getPrepareStatementCount();
        int smallSubjectCount = smallResult.size();

        assertThat(smallResult).hasSize(1);
        assertThat(smallTopicCount).isEqualTo(1);
        assertThat(smallResult.get(0).getLessonsActualTotal()).isEqualTo(1);
        assertThat(smallResult.get(0).getLessonsPlannedTotal()).isEqualTo(5);

        // Scenario 2 (medium): +3 subjects (4 total), each with 3 active topics
        // (and lessons + deleted noise).
        for (int s = 2; s <= 4; s++) {
            Long subjectId = insertSubject(subjectTypeId, "Grow " + s + "-" + seq);
            Long pgsId = insertProgramGradeSubject(programGradeId, subjectId, s, userId);
            Long deletedTopic = insertTopic(pgsId, userId, true, 7);
            insertLesson(deletedTopic, userId, false, 1);
            for (int t = 1; t <= 3; t++) {
                Long topicId = insertTopic(pgsId, userId, false, t == 1 ? null : t + 2);
                insertLesson(topicId, userId, false, 1);
                insertLesson(topicId, userId, false, 2);
                insertLesson(topicId, userId, true, 3);
            }
        }
        em.flush();
        em.clear();

        long mediumTopicCount = countActiveTopics();
        statistics.clear();
        List<ProgramGradeSubjectResponse> mediumResult = programService.getSubjects(programId, userId);
        long mediumStatements = statistics.getPrepareStatementCount();
        int mediumSubjectCount = mediumResult.size();

        assertThat(mediumResult).hasSize(4);
        assertThat(mediumSubjectCount)
                .as("second scenario must contain strictly more subjects than the first one")
                .isGreaterThan(smallSubjectCount);
        assertThat(mediumTopicCount)
                .as("second scenario must contain strictly more topics than the first one")
                .isGreaterThan(smallTopicCount);
        assertThat(mediumStatements)
                .as("SQL statement count must not grow with more subjects/topics (no N+1)")
                .isLessThanOrEqualTo(EXPECTED_GET_SUBJECTS_STATEMENTS);

        // Scenario 3 (bulk): +10 subjects (14 total), each with 3 active topics.
        for (int s = 5; s <= 14; s++) {
            Long subjectId = insertSubject(subjectTypeId, "Bulk " + s + "-" + seq);
            Long pgsId = insertProgramGradeSubject(programGradeId, subjectId, s, userId);
            Long deletedTopic = insertTopic(pgsId, userId, true, 9);
            insertLesson(deletedTopic, userId, false, 1);
            for (int t = 1; t <= 3; t++) {
                Long topicId = insertTopic(pgsId, userId, false, t == 1 ? null : (t + 1) * 2);
                insertLesson(topicId, userId, false, 1);
                insertLesson(topicId, userId, false, 2);
                insertLesson(topicId, userId, false, 3);
            }
        }
        em.flush();
        em.clear();

        long bulkTopicCount = countActiveTopics();
        statistics.clear();
        List<ProgramGradeSubjectResponse> bulkResult = programService.getSubjects(programId, userId);
        long bulkStatements = statistics.getPrepareStatementCount();

        assertThat(bulkResult).hasSize(14);
        assertThat(bulkResult.size()).isGreaterThan(mediumSubjectCount);
        assertThat(bulkTopicCount).isGreaterThan(mediumTopicCount);
        assertThat(bulkStatements)
                .as("SQL statement count must stay <= 5 with 10+ subjects and multiple topics each (no N+1)")
                .isLessThanOrEqualTo(EXPECTED_GET_SUBJECTS_STATEMENTS);
    }

    @Test
    @DisplayName("getSubjects returns empty list without topic/lesson queries when program has no subjects")
    void getSubjects_emptySubjectList_returnsEmpty() {
        em.flush();
        em.clear();

        Statistics statistics = statistics();
        statistics.clear();

        List<ProgramGradeSubjectResponse> responses = programService.getSubjects(programId, userId);

        long statements = statistics.getPrepareStatementCount();

        assertThat(responses).isEmpty();
        // This is a real Spring context with real repositories (no @MockitoSpyBean/@SpyBean),
        // so instead of verifyNoInteractions(topicRepository, lessonRepository) we verify
        // the fixed query count and zero Hibernate entity loads for Topic/Lesson.
        assertThat(statements)
                .as("empty subjects should only query program, subjects and user; topic/lesson queries skipped")
                .isEqualTo(EXPECTED_EMPTY_GET_SUBJECTS_STATEMENTS);
        assertNoEntityLoads(statistics, Topic.class);
        assertNoEntityLoads(statistics, Lesson.class);
    }
}
