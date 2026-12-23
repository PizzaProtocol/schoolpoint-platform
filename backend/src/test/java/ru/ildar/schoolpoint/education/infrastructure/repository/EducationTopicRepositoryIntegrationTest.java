package ru.ildar.schoolpoint.education.infrastructure.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Integration test for {@link EducationTopicRepository} batch methods.
 *
 * <p>Covers:
 * <ul>
 *   <li>{@link EducationTopicRepository#findByProgramGradeSubjectIdInAndIsDeletedFalse} —
 *       returns only non-deleted topics for the given subject IDs.</li>
 *   <li>Absence of N+1 when loading topics by a list of subject IDs (single query).</li>
 * </ul>
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
@TestPropertySource(properties = {
        "spring.main.allow-bean-definition-overriding=true",
        "spring.jpa.properties.hibernate.generate_statistics=true",
        "media.deletion.worker.poll-interval-ms=3600000",
        "outbox.load-control.base-poll-interval-ms=3600000"
})
class EducationTopicRepositoryIntegrationTest extends BaseIntegrationTest {

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private EducationTopicRepository topicRepository;

    private Long userId;
    private Long educationSystemId;
    private Long programId;
    private Long gradeLevelId;
    private Long programGradeId;
    private Long subjectTypeId;
    private Long subjectId;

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

    // ── Tests ─────────────────────────────────────────────────────────

    @Test
    @DisplayName("findByProgramGradeSubjectIdInAndIsDeletedFalse returns only non-deleted topics")
    void findByProgramGradeSubjectIdInAndIsDeletedFalse_excludesDeleted() {
        // Given: two active PGS with distinct subjects/sortOrder (production unique indexes)
        Long secondSubjectId = insertSubject(subjectTypeId);
        Long pgs1 = insertProgramGradeSubject(programGradeId, subjectId, 1, userId);
        Long pgs2 = insertProgramGradeSubject(programGradeId, secondSubjectId, 2, userId);

        Long topicActive = insertTopic(pgs1, userId, false);
        Long topicDeleted = insertTopic(pgs1, userId, true);
        Long topicActiveOtherSubject = insertTopic(pgs2, userId, false);
        em.flush();
        em.clear();

        // When: loading topics by both PGS IDs
        List<Topic> result = topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(
                List.of(pgs1, pgs2)
        );

        // Then: only the non-deleted topics are returned
        assertThat(result)
                .extracting(Topic::getId)
                .containsExactlyInAnyOrder(topicActive, topicActiveOtherSubject);
        assertThat(result).allMatch(t -> !t.isDeleted());
    }

    @Test
    @DisplayName("findByProgramGradeSubjectIdInAndIsDeletedFalse returns empty list when no matching subjects")
    void findByProgramGradeSubjectIdInAndIsDeletedFalse_emptyForUnknownIds() {
        // When: loading by non-existent subject IDs
        List<Topic> result = topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(
                List.of(99999L, 88888L)
        );

        // Then: empty list
        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("findByProgramGradeSubjectIdInAndIsDeletedFalse uses a single query (no N+1)")
    void findByProgramGradeSubjectIdInAndIsDeletedFalse_noNPlusOne() {
        // Given: three PGS with distinct subjects and sortOrder (production unique indexes)
        Long subject1 = insertSubject(subjectTypeId);
        Long subject2 = insertSubject(subjectTypeId);
        Long subject3 = insertSubject(subjectTypeId);
        Long pgs1 = insertProgramGradeSubject(programGradeId, subject1, 1, userId);
        Long pgs2 = insertProgramGradeSubject(programGradeId, subject2, 2, userId);
        Long pgs3 = insertProgramGradeSubject(programGradeId, subject3, 3, userId);

        insertTopic(pgs1, userId, false);
        insertTopic(pgs2, userId, false);
        insertTopic(pgs3, userId, false);
        em.flush();
        em.clear();

        Statistics statistics = em.getEntityManagerFactory().unwrap(SessionFactory.class).getStatistics();
        long statementsBefore = statistics.getPrepareStatementCount();

        // When: loading all topics in one batch call
        List<Topic> result = topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(
                List.of(pgs1, pgs2, pgs3)
        );

        // Then: all topics loaded in a single query; accessing programGradeSubject
        // (including a non-id property that forces initialization of a lazy proxy)
        // does not trigger additional queries thanks to @EntityGraph
        assertThat(result).hasSize(3);
        result.forEach(t -> {
            assertThat(t.getProgramGradeSubject()).isNotNull();
            assertThat(t.getProgramGradeSubject().getSortOrder()).isNotNull();
        });
        assertThat(statistics.getPrepareStatementCount() - statementsBefore)
                .as("batch topic loading with programGradeSubject must use exactly one SQL statement")
                .isEqualTo(1);
    }

    @Test
    @DisplayName("findByProgramGradeSubjectIdInAndIsDeletedFalse accepts non-List Collection")
    void findByProgramGradeSubjectIdInAndIsDeletedFalse_acceptsSetCollection() {
        Long pgs = insertProgramGradeSubject(programGradeId, subjectId, 1, userId);
        Long topic = insertTopic(pgs, userId, false);
        em.flush();
        em.clear();

        List<Topic> result = topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(Set.of(pgs));

        assertThat(result).extracting(Topic::getId).containsExactly(topic);
    }
}
