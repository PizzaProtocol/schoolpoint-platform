package ru.ildar.schoolpoint.common.exception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler handler;

    @BeforeEach
    void setUp() {
        handler = new GlobalExceptionHandler(
                new ErrorCodeHttpStatusResolver(),
                mock(AuthorizationDiagnosticService.class),
                mock(AuditFailureHandler.class)
        );
    }

    @Test
    void resourceHasActiveChildren_returns409WithResourceFields() {
        ResourceHasActiveChildrenException ex =
                new ResourceHasActiveChildrenException("Curriculum", "Topic", "Cannot delete curriculum");

        ResponseEntity<ErrorResponse> response = handler.handleBaseException(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("RESOURCE_HAS_ACTIVE_CHILDREN");
        assertThat(response.getBody().resource()).isEqualTo("Curriculum");
        assertThat(response.getBody().childResource()).isEqualTo("Topic");
        assertThat(response.getBody().message()).isEqualTo("Cannot delete curriculum");
    }

    @Test
    void conflictExceptionWithDomainCode_returns409() {
        ConflictException ex = new ConflictException("Cannot publish curriculum without topics", "CURRICULUM_MUST_HAVE_TOPICS");

        ResponseEntity<ErrorResponse> response = handler.handleBaseException(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("CURRICULUM_MUST_HAVE_TOPICS");
        assertThat(response.getBody().resource()).isNull();
        assertThat(response.getBody().childResource()).isNull();
    }

    @Test
    void conflictExceptionWithoutCode_returns409WithBusinessConflict() {
        ConflictException ex = new ConflictException("Conflict");

        ResponseEntity<ErrorResponse> response = handler.handleBaseException(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("BUSINESS_CONFLICT");
    }

    @Test
    void unknownCode_doesNotLeakAs500WhenRegistered() {
        ErrorCodeHttpStatusResolver resolver = new ErrorCodeHttpStatusResolver();
        assertThat(resolver.resolve("RESOURCE_HAS_ACTIVE_CHILDREN")).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resolver.resolve("PROGRAM_MUST_HAVE_GRADES")).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resolver.resolve("GRADE_MUST_HAVE_SUBJECTS")).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resolver.resolve("CURRICULUM_PUBLISHED_DELETE_FORBIDDEN")).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resolver.resolve("CURRICULUM_MUST_HAVE_TOPICS")).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resolver.resolve("CURRICULUM_RESTORE_CONFLICT")).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resolver.resolve("PROGRAM_EDUCATION_SYSTEM_REQUIRED")).isEqualTo(HttpStatus.CONFLICT);
    }
}
