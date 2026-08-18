package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.service.LessonService;
import ru.ildar.schoolpoint.support.TestOutboxConfig;
import ru.ildar.schoolpoint.support.TestSupportConfig;
import ru.ildar.schoolpoint.support.TestUserFactory;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Standalone concurrency test for Draft-first lesson creation.
 * <p>
 * Verifies that 5 concurrent create requests produce 5 distinct Lessons
 * with unique codes and sortOrder values 1..5.
 * <p>
 * <b>Why standalone (not extending BaseIntegrationTest)?</b>
 * {@link ru.ildar.schoolpoint.support.BaseIntegrationTest} uses
 * {@code @Transactional} which keeps all data in one uncommitted transaction.
 * Child threads cannot see uncommitted data.
 * <p>
 * <b>Why service-level, not MockMvc?</b>
 * MockMvc is not thread-safe for concurrent requests. Each
 * {@code mockMvc.perform()} runs the full filter chain which depends on
 * thread-local SecurityContext. The production business path is identical:
 * {@code LessonService.create(topicId, userId)} →
 * {@code LessonCommandService.createDraft(topic, userId)} →
 * PESSIMISTIC_WRITE lock on Topic → nextval → MAX(sortOrder)+1 → save.
 * <p>
 * This test explicitly calls the <b>production</b>
 * {@link LessonService#create(Long, Long)} method — not a test copy.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.main.allow-bean-definition-overriding=true")
@Import({TestSupportConfig.class, TestOutboxConfig.class})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class LessonConcurrencyIntegrationTest {

    private static final int CONCURRENT_COUNT = 5;

    @Autowired private JdbcTemplate jdbc;
    @Autowired private LessonService lessonService;
    @Autowired private TestUserFactory testUserFactory;

    private Long userId;
    private Long topicId;

    @BeforeAll
    void setUpFixture() {
        // Ensure lesson_code_seq exists (Flyway is disabled in test profile)
        try {
            jdbc.execute("CREATE SEQUENCE IF NOT EXISTS lesson_code_seq START WITH 1 INCREMENT BY 1");
        } catch (Exception ignored) {
        }

        // Create admin user via TestUserFactory (proper aggregate creation)
        UserEntity admin = testUserFactory.createSystemAdmin("conc-admin@test.com", "admin123");
        userId = admin.getId();

        // EducationSystem
        jdbc.update("""
            INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT 'ES-CONC', 'Conc ES', true, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM education_system WHERE code = 'ES-CONC')
            """, userId, userId);
        Long esId = jdbc.queryForObject(
                "SELECT id FROM education_system WHERE code = 'ES-CONC'", Long.class);

        // Program
        jdbc.update("""
            INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, 'Conc Program', 1, false, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM education_program WHERE title = 'Conc Program')
            """, esId, userId, userId);
        Long programId = jdbc.queryForObject(
                "SELECT id FROM education_program WHERE title = 'Conc Program'", Long.class);

        // GradeLevel
        jdbc.update("""
            INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            SELECT 'GL-CONC', 'Grade Conc', 1, 1, true, false, 0, ?, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM grade_level WHERE code = 'GL-CONC')
            """, esId, userId, userId);
        Long glId = jdbc.queryForObject(
                "SELECT id FROM grade_level WHERE code = 'GL-CONC'", Long.class);

        // SubjectType
        jdbc.update("""
            INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
            SELECT 'ST-CONC', 'Conc Type', 'key.conc', 1, true, false, 0, ?, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM subject_type WHERE code = 'ST-CONC')
            """, esId, userId, userId);
        Long stId = jdbc.queryForObject(
                "SELECT id FROM subject_type WHERE code = 'ST-CONC'", Long.class);

        // Subject
        jdbc.update("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            SELECT 'Conc Subject', 'key.conc.sub', ?, 1, true, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM subject_dictionary WHERE name = 'Conc Subject')
            """, stId);
        Long subjectId = jdbc.queryForObject(
                "SELECT id FROM subject_dictionary WHERE name = 'Conc Subject'", Long.class);

        // ProgramGrade
        jdbc.update("""
            INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, ?, 1, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM program_grade WHERE program_id = ? AND grade_level_id = ?)
            """, programId, glId, userId, userId, programId, glId);
        Long pgId = jdbc.queryForObject(
                "SELECT id FROM program_grade WHERE program_id = ? AND grade_level_id = ?",
                Long.class, programId, glId);

        // ProgramGradeSubject
        jdbc.update("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, ?, 1, true, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM program_grade_subject WHERE program_grade_id = ? AND subject_id = ?)
            """, pgId, subjectId, userId, userId, pgId, subjectId);
        Long pgsId = jdbc.queryForObject(
                "SELECT id FROM program_grade_subject WHERE program_grade_id = ? AND subject_id = ?",
                Long.class, pgId, subjectId);

        // Topic
        jdbc.update("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
            SELECT ?, 'T-CONC-001', 'Concurrency Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, ?, ?, NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM topic WHERE code = 'T-CONC-001')
            """, pgsId, userId, userId);
        topicId = jdbc.queryForObject(
                "SELECT id FROM topic WHERE code = 'T-CONC-001'", Long.class);
    }

    @Test
    @Order(1)
    @DisplayName("5 concurrent creates: 5 IDs, 5 unique codes, sortOrder 1..5, all DRAFT")
    void concurrentCreate_5Lessons_withUniqueCodesAndSortOrders() throws Exception {
        CountDownLatch startGate = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(CONCURRENT_COUNT);
        List<CompletableFuture<LessonResponse>> futures = new ArrayList<>();

        for (int i = 0; i < CONCURRENT_COUNT; i++) {
            futures.add(CompletableFuture.supplyAsync(() -> {
                try {
                    startGate.await();
                    // Production path: LessonService.create(topicId, userId)
                    //   → LessonCommandService.createDraft(topic, userId)
                    //   → PESSIMISTIC_WRITE on Topic row
                    //   → nextval('lesson_code_seq')
                    //   → MAX(sort_order) + 1
                    return lessonService.create(topicId, userId);
                } catch (Exception e) {
                    throw new CompletionException(e);
                }
            }, executor));
        }

        // Release all threads simultaneously
        startGate.countDown();

        // Collect results
        List<LessonResponse> results = new ArrayList<>();
        for (CompletableFuture<LessonResponse> f : futures) {
            results.add(f.get(30, TimeUnit.SECONDS));
        }

        executor.shutdown();
        assertTrue(executor.awaitTermination(10, TimeUnit.SECONDS), "executor must terminate");

        // === Assertions ===
        assertEquals(CONCURRENT_COUNT, results.size(),
                "all " + CONCURRENT_COUNT + " creates must succeed");

        // 5 different IDs
        Set<Long> ids = new java.util.HashSet<>();
        for (LessonResponse r : results) ids.add(r.getId());
        assertEquals(CONCURRENT_COUNT, ids.size(), "all IDs must be unique");

        // 5 unique codes
        Set<String> codes = new java.util.HashSet<>();
        for (LessonResponse r : results) codes.add(r.getCode());
        assertEquals(CONCURRENT_COUNT, codes.size(), "all codes must be unique");

        // All codes match LES-NNNNNN format
        for (LessonResponse r : results) {
            assertTrue(r.getCode().matches("^LES-\\d{6}$"),
                    "code must match LES-NNNNNN format: " + r.getCode());
        }

        // sortOrder values are exactly {1, 2, 3, 4, 5}
        List<Integer> sortOrders = new ArrayList<>();
        for (LessonResponse r : results) sortOrders.add(r.getSortOrder());
        sortOrders.sort(Integer::compareTo);
        assertEquals(List.of(1, 2, 3, 4, 5), sortOrders,
                "sortOrder values must be 1..5");

        // All DRAFT, null title/description/estimatedMinutes
        for (LessonResponse r : results) {
            assertEquals("DRAFT", r.getStatus().name(),
                    "status must be DRAFT: " + r.getCode());
            assertNull(r.getTitle(), "title must be null: " + r.getCode());
            assertNull(r.getDescription(), "description must be null: " + r.getCode());
            assertNull(r.getEstimatedMinutes(), "estimatedMinutes must be null: " + r.getCode());
            assertEquals(topicId, r.getTopicId(), "topicId must match");
        }
    }

    @Test
    @Order(2)
    @DisplayName("Verify committed data in DB: unique codes, unique sortOrders, no constraint violations")
    void verifyCommittedData() {
        long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM lesson WHERE topic_id = ? AND is_deleted = false",
                Long.class, topicId);
        assertEquals(CONCURRENT_COUNT, count,
                "5 concurrent creates must be persisted");

        long distinctCodes = jdbc.queryForObject(
                "SELECT COUNT(DISTINCT code) FROM lesson WHERE topic_id = ? AND is_deleted = false",
                Long.class, topicId);
        assertEquals(CONCURRENT_COUNT, distinctCodes, "all codes unique in DB");

        long distinctSortOrders = jdbc.queryForObject(
                "SELECT COUNT(DISTINCT sort_order) FROM lesson WHERE topic_id = ? AND is_deleted = false",
                Long.class, topicId);
        assertEquals(CONCURRENT_COUNT, distinctSortOrders, "all sort_orders unique in DB");
    }
}
