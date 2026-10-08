package ru.ildar.schoolpoint.education.security;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Regression for LazyInitializationException in LessonAccessGuard.requireLessonReadable.
 *
 * <p>Guard accesses LAZY chain: Lesson → Topic → ProgramGradeSubject → ProgramGrade → Program → EducationSystem
 * outside of transaction. With X-School-Id header (school context present) it must not throw
 * LazyInitializationException. Before fix it threw -> 500.</p>
 */
@TestPropertySource(properties = "schoolpoint.media.storage-path=${java.io.tmpdir}/schoolpoint-lazy-media")
@DisplayName("LessonAccessGuard LazyInitialization regression")
class LessonAccessGuardLazyRegressionTest extends BaseIntegrationTest {

    private static final String ADMIN_EMAIL = "lazy-admin@test.com";
    private static final String ADMIN_PASSWORD = "admin123";

    private String adminToken;
    private Long adminUserId;

    private Long topicId;
    private Long lessonId;
    private Long schoolId;
    private Long educationSystemId;

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private ru.ildar.schoolpoint.school.SchoolRepository schoolRepository;

    @BeforeEach
    void setUp() throws Exception {
        testUserFactory.createSystemAdmin(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminToken = identityTestHelper.loginAndGetToken(ADMIN_EMAIL, ADMIN_PASSWORD);
        adminUserId = ((Number) em.createNativeQuery("SELECT id FROM users WHERE email = :email")
                .setParameter("email", ADMIN_EMAIL).getSingleResult()).longValue();

        // Use existing school 1 if exists, otherwise create hierarchy and school
        // Find school with education_system_id = 1 (matches lesson 716's chain in dev DB)
        // For test isolation we create fresh hierarchy rooted in same educationSystem as school
        educationSystemId = insertEducationSystem(adminUserId);
        Long subjectTypeId = insertSubjectType(educationSystemId, adminUserId);
        Long subjectId = insertSubject(subjectTypeId);
        Long programId = insertProgram(educationSystemId, adminUserId);
        Long gradeLevelId = insertGradeLevel(educationSystemId, adminUserId);
        insertProgramGrade(programId, gradeLevelId, adminUserId);
        Long pgsId = insertProgramGradeSubject(programId, subjectId, gradeLevelId, adminUserId);
        topicId = insertTopic(pgsId, adminUserId);
        lessonId = insertLesson(topicId, adminUserId);

        // Create a school linked to this educationSystem
        schoolId = insertSchool(educationSystemId, adminUserId);
    }

    @Test
    @DisplayName("GET document with X-School-Id must not throw LazyInitializationException (expect 200)")
    void getDocument_withSchoolContext_doesNotThrowLazyInitialization() throws Exception {
        // This is the exact request that failed for lesson 716 with 500
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                        String.valueOf(topicId), String.valueOf(lessonId))
                        .header("Authorization", bearer(adminToken))
                        .header("X-School-Id", String.valueOf(schoolId)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET lesson with X-School-Id must not throw LazyInitializationException")
    void getLesson_withSchoolContext_doesNotThrowLazyInitialization() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{id}",
                        String.valueOf(topicId), String.valueOf(lessonId))
                        .header("Authorization", bearer(adminToken))
                        .header("X-School-Id", String.valueOf(schoolId)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET document without school context must succeed (control case)")
    void getDocument_withoutSchoolContext_succeeds() throws Exception {
        mockMvc.perform(get("/api/v1/topics/{topicId}/lessons/{lessonId}/document",
                        String.valueOf(topicId), String.valueOf(lessonId))
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
    }

    // ── helpers ──
    private long seq = System.nanoTime() % 100000;

    private String uniqueCode() { return "lazy" + (++seq); }

    private Long insertEducationSystem(Long userId) {
        String code = "ES-LAZY-" + uniqueCode().toUpperCase();
        em.createNativeQuery("""
                INSERT INTO education_system (code, name, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Lazy Test ES', true, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_system WHERE code = :code")
                .setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertProgram(Long esId, Long userId) {
        String title = "Lazy Program " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO education_program (education_system_id, title, current_version, is_archived, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:esId, :title, 1, false, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("esId", esId).setParameter("title", title).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM education_program WHERE title = :title AND education_system_id = :esId")
                .setParameter("title", title).setParameter("esId", esId).getSingleResult()).longValue();
    }

    private Long insertGradeLevel(Long esId, Long userId) {
        String code = "glLazy" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO grade_level (code, name, level, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Grade ' || :seq, :seq, :seq, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """).setParameter("code", code).setParameter("seq", ++seq).setParameter("esId", esId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM grade_level WHERE code = :code").setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubjectType(Long esId, Long userId) {
        String code = "stLazy" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_type (code, name, name_key, sort_order, is_active, is_deleted, version, education_system_id, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Lazy Type', 'key.lazy.type', 1, true, false, 0, :esId, :userId, :userId, NOW(), NOW())
                """).setParameter("code", code).setParameter("esId", esId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_type WHERE code = :code").setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSubject(Long subjectTypeId) {
        String name = "Lazy Subject " + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
                VALUES (:name, 'key.lazy.subject', :typeId, 1, true, NOW(), NOW())
                """).setParameter("name", name).setParameter("typeId", subjectTypeId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM subject_dictionary WHERE name = :name AND subject_type_id = :typeId")
                .setParameter("name", name).setParameter("typeId", subjectTypeId).getSingleResult()).longValue();
    }

    private void insertProgramGrade(Long programId, Long gradeLevelId, Long userId) {
        em.createNativeQuery("""
                INSERT INTO program_grade (program_id, grade_level_id, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:programId, :gradeLevelId, 1, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId).setParameter("userId", userId).executeUpdate();
    }

    private Long insertProgramGradeSubject(Long programId, Long subjectId, Long gradeLevelId, Long userId) {
        Long pgId = ((Number) em.createNativeQuery("SELECT id FROM program_grade WHERE program_id = :programId AND grade_level_id = :gradeLevelId")
                .setParameter("programId", programId).setParameter("gradeLevelId", gradeLevelId).getSingleResult()).longValue();
        em.createNativeQuery("""
                INSERT INTO program_grade_subject (program_grade_id, subject_id, sort_order, is_active, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgId, :subjectId, 1, true, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("pgId", pgId).setParameter("subjectId", subjectId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM program_grade_subject WHERE program_grade_id = :pgId AND subject_id = :subjectId")
                .setParameter("pgId", pgId).setParameter("subjectId", subjectId).getSingleResult()).longValue();
    }

    private Long insertTopic(Long pgsId, Long userId) {
        String code = "t-lazy-" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, visibility_scope, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgsId, :code, 'Lazy Topic', 1, 'DRAFT', 'PRIVATE', 1, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("pgsId", pgsId).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM topic WHERE code = :code").setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertLesson(Long topicId, Long userId) {
        String code = "l-lazy-" + uniqueCode();
        em.createNativeQuery("""
                INSERT INTO lesson (topic_id, code, title, sort_order, status, current_version, is_deleted, version, created_by, updated_by, created_at, updated_at)
                VALUES (:topicId, :code, 'Lazy Lesson', 1, 'DRAFT', 1, false, 0, :userId, :userId, NOW(), NOW())
                """).setParameter("topicId", topicId).setParameter("code", code).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM lesson WHERE code = :code").setParameter("code", code).getSingleResult()).longValue();
    }

    private Long insertSchool(Long educationSystemId, Long userId) {
        UUID orgId = insertOrganization(userId);
        em.createNativeQuery("""
                INSERT INTO schools (organization_id, education_system_id, name, status, created_at, updated_at, version, created_by, updated_by, is_deleted)
                VALUES (:orgId, :esId, 'Lazy School', 'ACTIVE', NOW(), NOW(), 0, :userId, :userId, false)
                """).setParameter("orgId", orgId).setParameter("esId", educationSystemId).setParameter("userId", userId).executeUpdate();
        return ((Number) em.createNativeQuery("SELECT id FROM schools WHERE organization_id = :orgId ORDER BY id DESC LIMIT 1")
                .setParameter("orgId", orgId).getSingleResult()).longValue();
    }

    private UUID insertOrganization(Long userId) {
        String name = "Lazy Org " + uniqueCode();
        UUID id = UUID.randomUUID();
        em.createNativeQuery("""
                INSERT INTO organizations (id, version, name, is_default, created_at, created_by_id, created_by_username)
                VALUES (:id, 0, :name, false, NOW(), :userId, 'lazy')
                """).setParameter("id", id).setParameter("name", name).setParameter("userId", userId).executeUpdate();
        return id;
    }

    private String bearer(String token) { return identityTestHelper.bearer(token); }
}
