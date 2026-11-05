package ru.ildar.schoolpoint.media.controller.admin;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.media.domain.model.DeletionJobAlreadyActiveException;
import ru.ildar.schoolpoint.media.domain.model.InvalidJobTransitionException;

import java.util.List;
import java.util.stream.Collectors;

@RestControllerAdvice(basePackageClasses = AdminMediaAssetDeletionController.class)
public class MediaAssetDeletionControllerAdvice {

    @ExceptionHandler(DeletionJobAlreadyActiveException.class)
    public ResponseEntity<ErrorResponse> handleActiveJob(DeletionJobAlreadyActiveException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ErrorResponse(ex.getMessage(), "deletion-job-already-active"));
    }

    /**
     * DB unique partial index (uq_media_asset_active_deletion_job) is the last
     * line of defense against concurrent active deletion jobs. Translate it to 409.
     */
    @ExceptionHandler({DataIntegrityViolationException.class, TransactionSystemException.class})
    public ResponseEntity<ErrorResponse> handleDataIntegrity(Exception ex) {
        Throwable root = ex;
        if (ex instanceof TransactionSystemException && ex.getCause() != null) {
            root = ex.getCause();
            while (root.getCause() != null && !(root instanceof DataIntegrityViolationException)) {
                root = root.getCause();
            }
        }
        DataIntegrityViolationException dive;
        if (root instanceof DataIntegrityViolationException) {
            dive = (DataIntegrityViolationException) root;
        } else {
            throw (RuntimeException) ex;
        }
        if (refersToActiveJobConstraint(dive)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new ErrorResponse("Active deletion job already exists",
                            "deletion-job-already-active"));
        }
        throw (RuntimeException) ex; // Other integrity errors remain 500
    }

    private boolean refersToActiveJobConstraint(DataIntegrityViolationException ex) {
        String needle = "uq_media_asset_active_deletion_job";
        String msg = ex.getMessage();
        if (msg != null && msg.contains(needle)) return true;
        Throwable cause = ex.getCause();
        while (cause != null) {
            if (cause.getMessage() != null && cause.getMessage().contains(needle)) return true;
            cause = cause.getCause();
        }
        return false;
    }

    @ExceptionHandler(InvalidJobTransitionException.class)
    public ResponseEntity<ErrorResponse> handleInvalidTransition(InvalidJobTransitionException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ErrorResponse(ex.getMessage(), "invalid-job-transition"));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        List<ErrorResponse.FieldError> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> new ErrorResponse.FieldError(err.getField(), err.getRejectedValue(), err.getDefaultMessage()))
                .collect(java.util.stream.Collectors.toList());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.validation(errors));
    }
}
