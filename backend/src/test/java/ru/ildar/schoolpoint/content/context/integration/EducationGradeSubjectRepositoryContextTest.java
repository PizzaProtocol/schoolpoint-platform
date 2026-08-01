package ru.ildar.schoolpoint.content.context.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.infrastructure.projection.GradeProjection;
import ru.ildar.schoolpoint.education.infrastructure.projection.SubjectProjection;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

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
class EducationGradeSubjectRepositoryContextTest {

    @Autowired
    private EducationGradeSubjectRepository repository;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long educationSystemId;
    private Long programId;
    private Long subjectId1;
    private Long subjectId2;
    private Long gradeId1;
    private Long gradeId2;

    private long seq = 0;

    private String uniqueCode() {
        return "ct-" + (++seq);
    }

    @BeforeEach
    void setUp() {
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "ctx-test-" + System.nanoTime())
            .getSingleResult()).longValue();

        educationSystemId = ((Number) em.createNativeQuery("""
            INSERT INTO education_system (code, name, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Test ES', :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", "ES-" + uniqueCode().toUpperCase())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        programId = ((Number) em.createNativeQuery("""
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("esId", educationSystemId)
            .setParameter("title", "Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        int nextSortOrder = (int) (System.nanoTime() % 100000 + 100);

        Long subjectTypeId = ((Number) em.createNativeQuery("""
            INSERT INTO subject_type (code, name_key, name, sort_order, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, :nameKey, :name, :sortOrder, :esId, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", "ST-" + uniqueCode())
            .setParameter("nameKey", "general")
            .setParameter("name", "General")
            .setParameter("sortOrder", nextSortOrder++)
            .setParameter("esId", educationSystemId)
            .setParameter("userId", userId)
            .getSingleResult()).longValue();

        String subjCode1 = "SUBJ-" + uniqueCode();
        subjectId1 = ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, :nameKey, :typeId, :sortOrder, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", "Math " + subjCode1)
            .setParameter("nameKey", "math")
            .setParameter("typeId", subjectTypeId)
            .setParameter("sortOrder", nextSortOrder++)
            .getSingleResult()).longValue();

        String subjCode2 = "SUBJ-" + uniqueCode();
        subjectId2 = ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (:name, :nameKey, :typeId, :sortOrder, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", "Physics " + subjCode2)
            .setParameter("nameKey", "physics")
            .setParameter("typeId", subjectTypeId)
            .setParameter("sortOrder", nextSortOrder++)
            .getSingleResult()).longValue();

        int nextGradeLevel = (int) (System.nanoTime() % 1000 + 100);

        String gradeCode1 = "G-" + uniqueCode();
        gradeId1 = ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, is_active, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :level, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", gradeCode1)
            .setParameter("name", "Test Grade " + gradeCode1)
            .setParameter("nameKey", "testgrade")
            .setParameter("level", nextGradeLevel++)
            .getSingleResult()).longValue();

        String gradeCode2 = "G-" + uniqueCode();
        gradeId2 = ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, is_active, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :level, true, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", gradeCode2)
            .setParameter("name", "Test Grade " + gradeCode2)
            .setParameter("nameKey", "testgrade")
            .setParameter("level", nextGradeLevel++)
            .getSingleResult()).longValue();

        String gsCode1 = "GS-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO grade_subject (program_id, subject_id, grade_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :subjectId, :gradeId, :code, :title, 1, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("programId", programId)
            .setParameter("subjectId", subjectId1)
            .setParameter("gradeId", gradeId1)
            .setParameter("code", gsCode1)
            .setParameter("title", "Math 5")
            .setParameter("userId", userId)
            .executeUpdate();

        String gsCode2 = "GS-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO grade_subject (program_id, subject_id, grade_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :subjectId, :gradeId, :code, :title, 2, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("programId", programId)
            .setParameter("subjectId", subjectId1)
            .setParameter("gradeId", gradeId2)
            .setParameter("code", gsCode2)
            .setParameter("title", "Math 6")
            .setParameter("userId", userId)
            .executeUpdate();

        String gsCode3 = "GS-" + uniqueCode();
        em.createNativeQuery("""
            INSERT INTO grade_subject (program_id, subject_id, grade_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :subjectId, :gradeId, :code, :title, 3, 0, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("programId", programId)
            .setParameter("subjectId", subjectId2)
            .setParameter("gradeId", gradeId1)
            .setParameter("code", gsCode3)
            .setParameter("title", "Physics 5")
            .setParameter("userId", userId)
            .executeUpdate();

        em.flush();
        em.clear();
    }

    @Test
    void findDistinctSubjectsByProgramId_ReturnsUniqueSubjects() {
        List<SubjectProjection> subjects = repository.findDistinctSubjectsByProgramId(programId);

        assertThat(subjects)
                .hasSize(2)
                .extracting(SubjectProjection::getId)
                .containsExactlyInAnyOrder(subjectId1, subjectId2);
    }

    @Test
    void findDistinctSubjectsByProgramId_ReturnsEmptyForUnknownProgram() {
        List<SubjectProjection> subjects = repository.findDistinctSubjectsByProgramId(-1L);

        assertThat(subjects).isEmpty();
    }

    @Test
    void findDistinctGradesByProgramIdAndSubjectId_ReturnsGradesForSubject() {
        List<GradeProjection> grades = repository
                .findDistinctGradesByProgramIdAndSubjectId(programId, subjectId1);

        assertThat(grades)
                .hasSize(2)
                .extracting(GradeProjection::getId)
                .containsExactly(gradeId1, gradeId2);
    }

    @Test
    void findDistinctGradesByProgramIdAndSubjectId_ReturnsEmptyForSubjectNotInProgram() {
        List<GradeProjection> grades = repository
                .findDistinctGradesByProgramIdAndSubjectId(programId, -1L);

        assertThat(grades).isEmpty();
    }
}
