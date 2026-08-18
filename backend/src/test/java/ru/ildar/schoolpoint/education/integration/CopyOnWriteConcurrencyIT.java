package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * ADR-014 Copy-on-Write: конкурентное создание тем в опубликованной программе
 * — ровно один активный Draft на программу.
 *
 * <p>Требует реального PostgreSQL: инвариант "one active draft per program"
 * гарантируется {@code V138__unique_one_active_draft_per_program.sql}
 * (partial unique index), который H2 не умеет моделировать.
 *
 * <p>Тест выполняется вне общей тестовой транзакции
 * ({@code NOT_SUPPORTED}): fixture коммитится через {@link TransactionTemplate},
 * после чего фоновые потоки (каждый в собственной транзакции) видят
 * закоммиченные пользователя/JWT и по-настоящему соревнуются за черновик.
 */
class CopyOnWriteConcurrencyIT extends AbstractPostgresIntegrationTest {

    private static final String ADMIN_EMAIL = "cowc-it@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private static final String LESSONS_ADMIN_EMAIL = "cowcl-it@test.com";
    private static final String LESSONS_ADMIN_PASSWORD = "admin123";

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private TransactionTemplate transactionTemplate;

    private long seq = 0;

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentTopicCreation_singleDraftCreated() throws Exception {
        long[] fixture = transactionTemplate.execute(status -> {
            testUserFactory.createSystemAdmin(ADMIN_EMAIL, ADMIN_PASSWORD);
            Long userId = insertUser();
            Long educationSystemId = insertEducationSystem(userId);
            Long subjectTypeId = insertSubjectType(educationSystemId, userId);
            Long subjectId = insertSubject(subjectTypeId);
            Long programId = insertProgram(educationSystemId, userId);
            Long gradeLevelId = insertGradeLevel(educationSystemId, userId);
            insertProgramGrade(programId, gradeLevelId, userId);
            Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, userId);
            try {
                mockMvc.perform(post("/api/v1/programs/{id}/publish", programId)
                                .header("Authorization", bearer(identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD))))
                        .andExpect(status().isOk());
            } catch (Exception e) {
                throw new IllegalStateException("Failed to publish fixture program", e);
            }
            return new long[]{userId, programId, pgsId};
        });
        assertNotNull(fixture);
        long programId = fixture[1];
        long pgsId = fixture[2];

        String token = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);

        int threadCount = 5;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        List<Integer> statuses = Collections.synchronizedList(new ArrayList<>());
        List<Throwable> failures = Collections.synchronizedList(new ArrayList<>());

        for (int i = 0; i < threadCount; i++) {
            final int idx = i;
            executor.submit(() -> {
                try {
                    startLatch.await();
                    int code = mockMvc.perform(post("/api/v1/program-grade-subjects/{subjectId}/topics", pgsId)
                                    .header("Authorization", bearer(token))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("""
                                            {
                                                "title": "Concurrent Topic %d",
                                                "description": "Test",
                                                "sortOrder": %d,
                                                "estimatedHours": 1
                                            }
                                            """.formatted(idx, (idx + 1) * 100)))
                            .andReturn().getResponse().getStatus();
                    statuses.add(code);
                } catch (Throwable t) {
                    failures.add(t);
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        doneLatch.await();
        executor.shutdown();

        assertTrue(failures.isEmpty(), "Concurrent requests must not fail: " + failures);
        assertTrue(statuses.stream().anyMatch(s -> s == 201),
                "At least one concurrent create must succeed: " + statuses);
        assertTrue(statuses.stream().allMatch(s -> s == 201 || s == 500),
                "Losers of the one-draft race must fail with 500 (DAW unique index, no 409 mapping yet): " + statuses);

        Integer drafts = transactionTemplate.execute(s -> ((Number) em.createNativeQuery("""
                SELECT COUNT(*) FROM education_program
                WHERE copied_from_program_id = :programId
                  AND published_version IS NULL
                  AND is_deleted = FALSE
                  AND is_archived = FALSE
                """).setParameter("programId", programId).getSingleResult()).intValue());
        assertEquals(1, drafts, "Exactly one active draft per published program");

        Integer publishedTopics = transactionTemplate.execute(s -> ((Number) em.createNativeQuery("""
                SELECT COUNT(*) FROM topic t
                JOIN program_grade_subject pgs ON pgs.id = t.program_grade_subject_id
                JOIN program_grade pg ON pg.id = pgs.program_grade_id
                WHERE pg.program_id = :programId AND t.is_deleted = FALSE AND pgs.is_deleted = FALSE
                """).setParameter("programId", programId).getSingleResult()).intValue());
        assertEquals(0, publishedTopics, "Published program must remain unchanged");
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentLessonCreation_uniqueCodesAndSortOrder() throws Exception {
        long[] fixture = transactionTemplate.execute(status -> {
            testUserFactory.createSystemAdmin(LESSONS_ADMIN_EMAIL, LESSONS_ADMIN_PASSWORD);
            Long userId = insertUser(LESSONS_ADMIN_EMAIL);
            Long educationSystemId = insertEducationSystem(userId);
            Long subjectTypeId = insertSubjectType(educationSystemId, userId);
            Long subjectId = insertSubject(subjectTypeId);
            Long programId = insertProgram(educationSystemId, userId);
            Long gradeLevelId = insertGradeLevel(educationSystemId, userId);
            insertProgramGrade(programId, gradeLevelId, userId);
            Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, userId);
            Long topicId = insertTopic(pgsId, userId);
            return new long[]{userId, topicId};
        });
        assertNotNull(fixture);
        long topicId = fixture[1];

        String token = identityTestHelper.loginAndGetToken(LESSONS_ADMIN_EMAIL, LESSONS_ADMIN_PASSWORD);

        int threadCount = 5;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        List<Integer> statuses = Collections.synchronizedList(new ArrayList<>());
        List<Throwable> failures = Collections.synchronizedList(new ArrayList<>());

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    int code = mockMvc.perform(post("/api/v1/topics/{topicId}/lessons", topicId)
                                    .header("Authorization", bearer(token)))
                            .andReturn().getResponse().getStatus();
                    statuses.add(code);
                } catch (Throwable t) {
                    failures.add(t);
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        doneLatch.await();
        executor.shutdown();

        assertTrue(failures.isEmpty(), "Concurrent requests must not fail: " + failures);
        assertEquals(List.of(201, 201, 201, 201, 201), statuses.stream().sorted().toList(),
                "All 5 concurrent creates must succeed (serialized on PESSIMISTIC_WRITE of the topic row): " + statuses);

        @SuppressWarnings("unchecked")
        List<String> codes = transactionTemplate.execute(s -> em.createNativeQuery(
                        "SELECT code FROM lesson WHERE topic_id = :topicId AND is_deleted = FALSE ORDER BY sort_order")
                .setParameter("topicId", topicId).getResultList());
        @SuppressWarnings("unchecked")
        List<Integer> sortOrders = transactionTemplate.execute(s -> em.createNativeQuery(
                        "SELECT sort_order FROM lesson WHERE topic_id = :topicId AND is_deleted = FALSE ORDER BY sort_order")
                .setParameter("topicId", topicId).getResultList());

        assertEquals(5, codes.size(), "Exactly 5 lessons created");
        assertEquals(5, new HashSet<>(codes).size(), "Codes must be globally unique: " + codes);
        assertTrue(codes.stream().allMatch(c -> c.startsWith("LES-")), "Unexpected code format: " + codes);
        assertEquals(List.of(1, 2, 3, 4, 5), sortOrders,
                "sortOrder must be linearized 1..5 by the topic row lock: " + sortOrders);
    }

    // ── HTTP helpers ──────────────────────────────────────────────

    private String bearer(String token) {
        return "Bearer " + token;
    }

    // ── DB helpers (нативный SQL; выполняются внутри TransactionTemplate) ──

    private String uniqueCode() {
        return "it" + (++seq);
    }

    private Long insertUser() {
        return insertUser(ADMIN_EMAIL);
    }

    private Long insertUser(String email) {
        return ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", email).getSingleResult()).longValue();
    }

    private Long insertEducationSystem(Long userId) {
        String code = "ES-" + uniqueCode().toUpperCase();
        em.createNativeQuery("""
                INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'CoW-IT ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "CoW-IT Program " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:esId, :title, 1, false, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("esId", esId).setParameter("title", title).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_program WHERE title = :title AND education_system_id = :esId")
                .setParameter("title", title).setParameter("esId", esId).getSingleResult()).longValue();
    }

    private Long insertGradeLevel(Long esId, Long userId) {
        String code = "g" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Grade ' || :seq, :seq, :seq, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """).setParameter("code", code).setParameter("seq", ++seq)
                .setParameter("esId", esId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long esId, Long userId) {
        String code = "st" + uniqueCode();
        int sort = 100_000 + (int) (++seq % 100_000);
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'CoW-IT Type', 'key.cowit.type', :sort, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """).setParameter("code", code).setParameter("sort", sort)
                .setParameter("esId", esId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "CoW-IT Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.cowit.subject', :typeId, :sort, true, NOW(), NOW())
                """).setParameter("name", name).setParameter("typeId", subjectTypeId)
                .setParameter("sort", 100_000 + (int) (++seq % 100_000)).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_dictionary WHERE name = :name AND subject_type_id = :typeId")
                .setParameter("name", name).setParameter("typeId", subjectTypeId).getSingleResult()).longValue();
    }

    private void insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
                INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId)
                .setParameter("userId", userId).executeUpdate();
    }

    private Long insertProgramGradeSubject(Long programId, Long subjectId, Long gradeLevelId, Long userId) {
        Long pgId = ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId).getSingleResult()).longValue();
        em.createNativeQuery("""
                INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("pgId", pgId).setParameter("subjectId", subjectId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery(
                "SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", pgId).setParameter("subjectId", subjectId).getSingleResult()).longValue();
    }

    private Long insertTopic(Long pgsId, Long userId) {
        String code = "t-" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgsId, :code, 'CoW-IT Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("pgsId", pgsId).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }
}