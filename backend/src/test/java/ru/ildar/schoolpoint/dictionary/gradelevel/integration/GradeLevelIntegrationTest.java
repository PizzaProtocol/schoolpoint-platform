package ru.ildar.schoolpoint.dictionary.gradelevel.integration;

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
import ru.ildar.schoolpoint.common.exception.ConflictException;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelCreateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelUpdateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.service.GradeLevelService;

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
class GradeLevelIntegrationTest {

    @Autowired
    private GradeLevelService gradeLevelService;

    @PersistenceContext
    private EntityManager em;

    private Long userId;
    private Long educationSystemId;

    @BeforeEach
    void setUp() {
        userId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "gl-test-" + System.nanoTime())
            .getSingleResult()).longValue();

        educationSystemId = ((Number) em.createNativeQuery("""
            INSERT INTO education_system (code, name, created_by, updated_by, created_at, updated_at)
            VALUES (:code, 'Test ES', :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", "ES-" + System.nanoTime())
            .setParameter("userId", userId)
            .getSingleResult()).longValue();
    }

    @Nested
    class Create {

        @Test
        void createsGradeLevel() {
            GradeLevelCreateRequest request = new GradeLevelCreateRequest(
                    "Test Grade", "Description", educationSystemId, 1);

            GradeLevelResponse response = gradeLevelService.create(request, userId);

            assertThat(response).isNotNull();
            assertThat(response.code()).isNotNull();
            assertThat(response.code()).isEqualTo("TEST_GRADE");
            assertThat(response.name()).isEqualTo("Test Grade");
            assertThat(response.sortOrder()).isEqualTo(1);
            assertThat(response.isActive()).isTrue();
            assertThat(response.educationSystem().id()).isEqualTo(educationSystemId);
        }

        @Test
        void createsGradeLevelForNumberedClass() {
            GradeLevelCreateRequest request = new GradeLevelCreateRequest(
                    "1 класс", null, educationSystemId, 1);

            GradeLevelResponse response = gradeLevelService.create(request, userId);

            assertThat(response.code()).isEqualTo("GRADE_1");
        }

        @Test
        void generatesUniqueCodeForDuplicateName() {
            GradeLevelCreateRequest request = new GradeLevelCreateRequest(
                    "Same Name", null, educationSystemId, 1);
            GradeLevelResponse first = gradeLevelService.create(request, userId);
            GradeLevelResponse second = gradeLevelService.create(request, userId);

            assertThat(first.code()).isEqualTo("SAME_NAME");
            assertThat(second.code()).isEqualTo("SAME_NAME_2");
        }

        @Test
        void allowsSameNameInDifferentSystems() {
            Long secondSystemId = ((Number) em.createNativeQuery("""
                INSERT INTO education_system (code, name, created_by, updated_by, created_at, updated_at)
                VALUES (:code, 'Second ES', :userId, :userId, NOW(), NOW())
                RETURNING id
                """)
                .setParameter("code", "ES2-" + System.nanoTime())
                .setParameter("userId", userId)
                .getSingleResult()).longValue();

            GradeLevelCreateRequest request = new GradeLevelCreateRequest(
                    "Same Across Systems", null, educationSystemId, 1);
            GradeLevelCreateRequest request2 = new GradeLevelCreateRequest(
                    "Same Across Systems", null, secondSystemId, 1);

            GradeLevelResponse r1 = gradeLevelService.create(request, userId);
            GradeLevelResponse r2 = gradeLevelService.create(request2, userId);

            assertThat(r1.code()).isEqualTo("SAME_ACROSS_SYSTEMS");
            assertThat(r2.code()).isEqualTo("SAME_ACROSS_SYSTEMS");
            assertThat(r1.educationSystem().id()).isEqualTo(educationSystemId);
            assertThat(r2.educationSystem().id()).isEqualTo(secondSystemId);
        }

        @Test
        void throwsOnMissingEducationSystem() {
            GradeLevelCreateRequest request = new GradeLevelCreateRequest(
                    "Test", null, 99999L, 1);

            assertThatThrownBy(() -> gradeLevelService.create(request, userId))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    @Nested
    class Search {

        @Test
        void returnsListAfterCreatingRecords() {
            gradeLevelService.create(
                    new GradeLevelCreateRequest("1 класс", null, educationSystemId, 1), userId);
            gradeLevelService.create(
                    new GradeLevelCreateRequest("2 класс", null, educationSystemId, 2), userId);

            var page = gradeLevelService.search(educationSystemId, null, null, PageRequest.of(0, 10));

            assertThat(page).isNotNull();
            assertThat(page.getContent()).isNotEmpty();
            assertThat(page.getContent()).allSatisfy(g -> assertThat(g.code()).isNotNull());
        }

        @Test
        void filtersByEducationSystemId() {
            gradeLevelService.create(
                    new GradeLevelCreateRequest("Test", null, educationSystemId, 1), userId);

            var page = gradeLevelService.search(educationSystemId, null, null, PageRequest.of(0, 10));

            assertThat(page.getContent()).hasSize(1);
            assertThat(page.getContent().get(0).educationSystem().id()).isEqualTo(educationSystemId);
        }

        @Test
        void returnsEmptyForNonExistentEducationSystem() {
            var page = gradeLevelService.search(99999L, null, null, PageRequest.of(0, 10));

            assertThat(page.getContent()).isEmpty();
        }

        @Test
        void filtersByName() {
            gradeLevelService.create(
                    new GradeLevelCreateRequest("UniqueName", null, educationSystemId, 1), userId);

            var page = gradeLevelService.search(null, "Unique", null, PageRequest.of(0, 10));

            assertThat(page.getContent()).hasSize(1);
            assertThat(page.getContent().get(0).name()).isEqualTo("UniqueName");
        }

        @Test
        void filtersByNameCaseInsensitive() {
            gradeLevelService.create(
                    new GradeLevelCreateRequest("CaseTest", null, educationSystemId, 1), userId);

            var page = gradeLevelService.search(null, "casetest", null, PageRequest.of(0, 10));

            assertThat(page.getContent()).hasSize(1);
            assertThat(page.getContent().get(0).name()).isEqualTo("CaseTest");
        }

        @Test
        void returnsEducationSystemRefWithEachGradeLevel() {
            gradeLevelService.create(
                    new GradeLevelCreateRequest("Test", null, educationSystemId, 1), userId);

            var page = gradeLevelService.search(educationSystemId, null, null, PageRequest.of(0, 10));

            var ref = page.getContent().get(0).educationSystem();
            assertThat(ref).isNotNull();
            assertThat(ref.id()).isEqualTo(educationSystemId);
            assertThat(ref.code()).isNotBlank();
            assertThat(ref.name()).isNotBlank();
        }
    }

    @Nested
    class Update {

        @Test
        void updatesGradeLevel() {
            GradeLevelResponse created = gradeLevelService.create(
                    new GradeLevelCreateRequest("Original", null, educationSystemId, 1), userId);

            GradeLevelUpdateRequest updateRequest = new GradeLevelUpdateRequest(
                    "Updated Name", "Updated Description", 10, false);

            GradeLevelResponse updated = gradeLevelService.update(created.id(), updateRequest, userId);

            assertThat(updated.name()).isEqualTo("Updated Name");
            assertThat(updated.description()).isEqualTo("Updated Description");
            assertThat(updated.sortOrder()).isEqualTo(10);
            assertThat(updated.isActive()).isFalse();
        }

        @Test
        void doesNotChangeCodeOnUpdate() {
            GradeLevelResponse created = gradeLevelService.create(
                    new GradeLevelCreateRequest("1 класс", null, educationSystemId, 1), userId);
            String originalCode = created.code();

            GradeLevelUpdateRequest updateRequest = new GradeLevelUpdateRequest(
                    "Updated Name", null, 5, true);
            GradeLevelResponse updated = gradeLevelService.update(created.id(), updateRequest, userId);

            assertThat(updated.code()).isEqualTo(originalCode);
        }

        @Test
        void throwsOnNotFound() {
            GradeLevelUpdateRequest request = new GradeLevelUpdateRequest("Name", null, 1, true);

            assertThatThrownBy(() -> gradeLevelService.update(99999L, request, userId))
                    .isInstanceOf(NotFoundException.class);
        }
    }

    @Nested
    class Delete {

        @Test
        void softDeletesGradeLevel() {
            GradeLevelResponse created = gradeLevelService.create(
                    new GradeLevelCreateRequest("To Delete", null, educationSystemId, 1), userId);

            gradeLevelService.delete(created.id(), userId);

            assertThatThrownBy(() -> gradeLevelService.getById(created.id()))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        void throwsWhenUsedInProgram() {
            GradeLevelResponse created = gradeLevelService.create(
                    new GradeLevelCreateRequest("Protected", null, educationSystemId, 1), userId);

            Long programId = ((Number) em.createNativeQuery("""
                INSERT INTO education_program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
                VALUES (:esId, 'Test Program', 0, :userId, :userId, NOW(), NOW())
                RETURNING id
                """)
                .setParameter("esId", educationSystemId)
                .setParameter("userId", userId)
                .getSingleResult()).longValue();

            em.createNativeQuery("""
                INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by, created_at, updated_at)
                VALUES (:programId, :gradeLevelId, :userId, :userId, NOW(), NOW())
                """)
                .setParameter("programId", programId)
                .setParameter("gradeLevelId", created.id())
                .setParameter("userId", userId)
                .executeUpdate();
            em.flush();

            assertThatThrownBy(() -> gradeLevelService.delete(created.id(), userId))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("used in programs");
        }
    }

    @Nested
    class ActivateDeactivate {

        @Test
        void deactivatesAndActivates() {
            GradeLevelResponse created = gradeLevelService.create(
                    new GradeLevelCreateRequest("Toggle", null, educationSystemId, 1), userId);

            GradeLevelResponse deactivated = gradeLevelService.deactivate(created.id(), userId);
            assertThat(deactivated.isActive()).isFalse();

            GradeLevelResponse activated = gradeLevelService.activate(created.id(), userId);
            assertThat(activated.isActive()).isTrue();
        }
    }
}
