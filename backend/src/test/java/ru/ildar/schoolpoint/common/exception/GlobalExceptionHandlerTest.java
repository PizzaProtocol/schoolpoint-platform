package ru.ildar.schoolpoint.common.exception;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.http.MockHttpInputMessage;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.media.domain.model.DeletionJobAlreadyActiveException;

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
    void deletionJobAlreadyActiveException_returns409() {
        DeletionJobAlreadyActiveException ex = new DeletionJobAlreadyActiveException(
                "Active deletion job already exists for media asset 564: job=c341dbff-06a9-4187-aead-9ebd4f622145"
        );

        ResponseEntity<ErrorResponse> response = handler.handleBaseException(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("deletion-job-already-active");
        assertThat(response.getBody().message()).isEqualTo(
                "Active deletion job already exists for media asset 564: job=c341dbff-06a9-4187-aead-9ebd4f622145"
        );
    }

    @Test
    void businessException_returns400WithBusinessErrorCode() {
        BusinessException ex = new BusinessException("field[0] x must be finite");

        ResponseEntity<ErrorResponse> response = handler.handleBaseException(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("BUSINESS_ERROR");
        assertThat(response.getBody().message()).isEqualTo("field[0] x must be finite");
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

    @Test
    void mismatchedInputWithNonIntegerTargetType_returnsFallbackMessage() {
        MismatchedInputException cause = MismatchedInputException.from(
                null,
                String.class,
                "Cannot deserialize value of type `java.lang.String` from Object value"
        );
        cause.prependPath(new JsonMappingException.Reference(null, "title"));
        HttpMessageNotReadableException ex = new HttpMessageNotReadableException(
                "Request body is not readable",
                cause,
                new MockHttpInputMessage(new byte[0])
        );

        ResponseEntity<ErrorResponse> response = handler.handleMessageNotReadable(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("VALIDATION_ERROR");
        assertThat(response.getBody().errors()).hasSize(1);
        ErrorResponse.FieldError error = response.getBody().errors().get(0);
        assertThat(error.field()).isEqualTo("title");
        assertThat(error.rejectedValue()).isNull();
        assertThat(error.message()).isEqualTo("Invalid value for field 'title'");
    }
}
