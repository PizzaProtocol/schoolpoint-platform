package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramService;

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
class ProgramArchiveRestoreIntegrationTest {

    @Autowired
    private ProgramService programService;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long educationSystemId;
    private Long programId;

    private long seq = 0;
    private int nano = 0;

    private String uniqueCode() {
        return "pa-" + (++seq);
    }

    private String shortCode() {
        return "g" + (++nano);
    }

    private int uniqueSort() {
        return (int) ((++seq) + System.nanoTime() & 0x7fffffff);
    }

    @BeforeEach
    void setUp() {
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "pa-test-" + System.nanoTime())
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
            INSERT INTO education_program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:esId, :title, 1, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("esId", educationSystemId)
            .setParameter("title", "Test Program " + uniqueCode())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    private Object programField(String column) {
        return em.createNativeQuery("SELECT " + column + " FROM education_program WHERE id = :id")
            .setParameter("id", programId)
            .getSingleResult();
    }

    private void insertGradeWithSubject() {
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
            VALUES (:code, 'Publish Grade', 'key.grade', :level, true, NOW(), NOW())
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

        em.createNativeQuery("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
            VALUES (:programGradeId, :subjectId, :userId, :userId, NOW(), NOW())
            """)
            .setParameter("programGradeId", programGradeId)
            .setParameter("subjectId", subjectId)
            .setParameter("userId", userId)
            .executeUpdate();
    }

    private Number programIntField(String column) {
        return (Number) programField(column);
    }

    private void assertProgramField(String column, Object expected) {
        Object actual = programField(column);
        assertThat(actual).isEqualTo(expected);
    }

    private void assertProgramBoolean(String column, boolean expected) {
        Object actual = programField(column);
        if (expected) {
            assertThat(actual).isIn(true, 1, "true");
        } else {
            assertThat(actual).isIn(false, 0, "false");
        }
    }

    private boolean programRowExists() {
        return ((Number) em.createNativeQuery("SELECT COUNT(*) FROM education_program WHERE id = :id")
                .setParameter("id", programId)
                .getSingleResult()).longValue() > 0;
    }

    // ========= archive() =========

    @Nested
    class Archive {

        @Test
        void archiveActiveProgram() {
            ProgramResponse response = programService.archive(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);

            em.flush();

            assertProgramBoolean("is_archived", true);
        }

        @Test
        void archiveProgramUnpublishesIt() {
            em.createNativeQuery("""
                UPDATE education_program SET published_version = 1, snapshot_id = gen_random_uuid() WHERE id = :id
                """)
                .setParameter("id", programId)
                .executeUpdate();
            em.flush();

            programService.archive(programId, userId);

            em.flush();

            assertThat(programField("published_version")).isNull();
            assertThat(programField("snapshot_id")).isNull();
        }

        @Test
        void archiveAlreadyArchivedProgram_isIdempotent() {
            programService.archive(programId, userId);
            em.flush();

            ProgramResponse response = programService.archive(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);
        }

        @Test
        void archiveDeletedProgram_throwsBusinessException() {
            em.createNativeQuery("""
                UPDATE education_program SET is_deleted = true, deleted_at = NOW() WHERE id = :id
                """)
                .setParameter("id", programId)
                .executeUpdate();
            em.flush();

            assertThatThrownBy(() -> programService.archive(programId, userId))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("already deleted");
        }

        @Test
        void archiveProgramWithActiveGradeSubjects_throws409() throws Exception {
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
                VALUES (:code, 'Temp Grade', 'key.grade', :level, true, NOW(), NOW())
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

            em.createNativeQuery("""
                INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
                VALUES (:programGradeId, :subjectId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("programGradeId", programGradeId)
                .setParameter("subjectId", subjectId)
                .setParameter("userId", userId)
                .executeUpdate();
            em.flush();

            assertThatThrownBy(() -> programService.archive(programId, userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("program grade subject");
        }

        @Test
        void archiveProgramWithOnlyZombiePublishedContent_succeeds() throws Exception {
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
                VALUES (:code, 'Temp Grade 2', 'key.grade', :level, true, NOW(), NOW())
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

            Long programGradeSubjectId = ((Number) em.createNativeQuery("""
                INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
                VALUES (:programGradeId, :subjectId, :userId, :userId, NOW(), NOW())
                RETURNING id
                """)
                .setParameter("programGradeId", programGradeId)
                .setParameter("subjectId", subjectId)
                .setParameter("userId", userId)
                .getSingleResult()).longValue();

            em.createNativeQuery("""
                INSERT INTO topic (program_grade_subject_id, code, title, sort_order, status, current_version, created_by, updated_by, created_at, updated_at)
                VALUES (:pgsId, :code, 'Zombie Published Topic', :sort, 'PUBLISHED', 1, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("pgsId", programGradeSubjectId)
                .setParameter("code", "t" + uniqueSort())
                .setParameter("sort", uniqueSort())
                .setParameter("userId", userId)
                .executeUpdate();

            em.createNativeQuery("""
                UPDATE program_grade_subject SET is_deleted = true, deleted_at = NOW() WHERE id = :pgsId
                """)
                .setParameter("pgsId", programGradeSubjectId)
                .executeUpdate();
            em.flush();

            ProgramResponse response = programService.archive(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);
            em.flush();
            assertProgramBoolean("is_archived", true);
        }

        @Test
        void archiveNonExistentProgram_throws404() {
            assertThatThrownBy(() -> programService.archive(999999L, userId))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    // ========= restore() =========

    @Nested
    class Restore {

        @Test
        void restoreArchivedProgram() {
            programService.archive(programId, userId);
            em.flush();

            ProgramResponse response = programService.restore(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);

            em.flush();

            assertProgramBoolean("is_archived", false);
        }

        @Test
        void restoreSoftDeletedProgram() {
            em.createNativeQuery("""
                UPDATE education_program SET is_deleted = true, deleted_at = NOW() WHERE id = :id
                """)
                .setParameter("id", programId)
                .executeUpdate();
            em.flush();

            ProgramResponse response = programService.restore(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);

            em.flush();

            assertProgramBoolean("is_deleted", false);
        }

        @Test
        void restoreDeletedAndArchivedProgram() {
            programService.archive(programId, userId);
            em.flush();

            em.createNativeQuery("""
                UPDATE education_program SET is_deleted = true, deleted_at = NOW() WHERE id = :id
                """)
                .setParameter("id", programId)
                .executeUpdate();
            em.flush();

            ProgramResponse response = programService.restore(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);

            em.flush();

            assertProgramBoolean("is_archived", false);
            assertProgramBoolean("is_deleted", false);
        }

        @Test
        void restoreActiveProgram_isIdempotent() {
            ProgramResponse response = programService.restore(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);
        }

        @Test
        void restoreNonExistentProgram_throws404() {
            assertThatThrownBy(() -> programService.restore(999999L, userId))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    // ========= publish() =========

    @Nested
    class Publish {

        @Test
        void publishActiveProgram() {
            insertGradeWithSubject();
            em.flush();

            ProgramResponse response = programService.publish(programId, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);

            em.flush();

            assertThat(programIntField("current_version").intValue()).isEqualTo(1);
            assertThat(programIntField("published_version").intValue()).isEqualTo(1);
            assertThat(programField("snapshot_id")).isNull();
            assertThat(programField("updated_by")).isEqualTo(userId);
        }

        @Test
        void publishArchivedProgram_throwsBusinessException() {
            programService.archive(programId, userId);
            em.flush();

            assertThatThrownBy(() -> programService.publish(programId, userId))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot publish archived program");
        }

        @Test
        void publishNonExistentProgram_throws404() {
            assertThatThrownBy(() -> programService.publish(999999L, userId))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    // ========= update() =========

    @Nested
    class Update {

        @Test
        void updateActiveProgram() {
            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "Updated Title", null, "Updated Desc", "Updated Goals");

            ProgramResponse response = programService.update(programId, request, userId);

            assertThat(response).isNotNull();
            assertThat(response.getId()).isEqualTo(programId);

            em.flush();

            assertThat(programField("title")).isEqualTo("Updated Title");
            assertThat(programField("description")).isEqualTo("Updated Desc");
            assertThat(programField("goals")).isEqualTo("Updated Goals");
            assertThat(programField("updated_by")).isEqualTo(userId);
        }

        @Test
        void updateArchivedProgram_throwsBusinessException() {
            programService.archive(programId, userId);
            em.flush();

            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "Updated Title", null, null, null);

            assertThatThrownBy(() -> programService.update(programId, request, userId))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot update archived program");
        }

        @Test
        void updateNonExistentProgram_throws404() {
            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "Title", null, null, null);

            assertThatThrownBy(() -> programService.update(999999L, request, userId))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    // ========= delete() =========

    @Nested
    class Delete {

        @Test
        void deleteActiveProgram() {
            programService.delete(programId, userId);

            em.flush();

            assertThat(programRowExists()).isFalse();
        }

        @Test
        void deleteArchivedProgram() {
            programService.archive(programId, userId);
            em.flush();

            programService.delete(programId, userId);

            em.flush();

            assertThat(programRowExists()).isFalse();
        }

        @Test
        void deleteNonExistentProgram_throws404() {
            assertThatThrownBy(() -> programService.delete(999999L, userId))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        void deletePublishedProgram_throws409() {
            insertGradeWithSubject();
            em.flush();
            programService.publish(programId, userId);
            em.flush();

            assertThatThrownBy(() -> programService.delete(programId, userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("Published programs cannot be deleted");

            em.flush();

            assertThat(programRowExists()).isTrue();
        }
    }

    // ========= lifecycle transitions =========

    @Nested
    class LifecycleTransitions {

        @Test
        void archiveThenRestoreThenPublish() {
            programService.archive(programId, userId);
            em.flush();
            assertProgramBoolean("is_archived", true);

            programService.restore(programId, userId);
            em.flush();
            assertProgramBoolean("is_archived", false);

            insertGradeWithSubject();
            em.flush();

            ProgramResponse published = programService.publish(programId, userId);

            assertThat(published).isNotNull();
            em.flush();

            assertThat(programIntField("current_version").intValue()).isEqualTo(1);
            assertThat(programIntField("published_version").intValue()).isEqualTo(1);
            assertThat(programField("snapshot_id")).isNull();
        }

        @Test
        void archiveThenRestoreThenUpdate() {
            programService.archive(programId, userId);
            em.flush();
            assertProgramBoolean("is_archived", true);

            programService.restore(programId, userId);
            em.flush();
            assertProgramBoolean("is_archived", false);

            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "Restored Title", null, null, null);
            ProgramResponse updated = programService.update(programId, request, userId);

            assertThat(updated).isNotNull();
            em.flush();

            assertThat(programField("title")).isEqualTo("Restored Title");
        }

        @Test
        void archiveThenDelete() {
            programService.archive(programId, userId);
            em.flush();
            assertProgramBoolean("is_archived", true);

            programService.delete(programId, userId);

            em.flush();

            assertThat(programRowExists()).isFalse();
        }
    }
}
