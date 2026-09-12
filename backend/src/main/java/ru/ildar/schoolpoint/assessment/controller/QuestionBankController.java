package ru.ildar.schoolpoint.assessment.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.assessment.application.dto.BulkOperationRequest;
import ru.ildar.schoolpoint.assessment.application.dto.BulkOperationResponse;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionSearchFilter;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.service.QuestionBankService;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/questions")
@RequiredArgsConstructor
public class QuestionBankController {

    private static final Logger log = LoggerFactory.getLogger(QuestionBankController.class);

    private static final int MAX_PAGE_SIZE = 100;

    private final QuestionBankService questionBankService;

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public ResponseEntity<Page<QuestionResponse>> listQuestions(
            @RequestParam(required = false) Long exerciseId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) Long topicId,
            @RequestParam(required = false) Long chapterId,
            @RequestParam(required = false) Integer difficultyMin,
            @RequestParam(required = false) Integer difficultyMax,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        log.info("[DIAGNOSTIC] listQuestions called - page={}, size={}", pageable.getPageNumber(), pageable.getPageSize());
        if (difficultyMin != null && difficultyMax != null && difficultyMin > difficultyMax) {
            throw new BusinessException("difficultyMin must not be greater than difficultyMax");
        }
        Pageable limited = withMaxPageSize(pageable);
        QuestionSearchFilter filter = new QuestionSearchFilter(
                exerciseId, null,
                subjectId, topicId, chapterId,
                null, null, null, null, null,
                parseEnum(type, QuestionType.class),
                parseEnum(status, QuestionStatus.class),
                difficultyMin, difficultyMax, search);
        return ResponseEntity.ok(questionBankService.searchQuestions(filter, limited));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public ResponseEntity<QuestionResponse> getQuestion(@PathVariable UUID id) {
        return ResponseEntity.ok(questionBankService.getQuestion(id));
    }

    @GetMapping("/{id}/versions")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public ResponseEntity<List<QuestionVersionResponse>> getVersionHistory(@PathVariable UUID id) {
        return ResponseEntity.ok(questionBankService.getVersionHistory(id));
    }

    @GetMapping("/{id}/versions/{versionNumber}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public ResponseEntity<QuestionResponse> getQuestionVersion(
            @PathVariable UUID id, @PathVariable int versionNumber) {
        return ResponseEntity.ok(questionBankService.getQuestionVersion(id, versionNumber));
    }

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_CREATE)")
    public ResponseEntity<QuestionResponse> createQuestion(@Valid @RequestBody CreateQuestionRequest request) {
        log.info("[DIAGNOSTIC] createQuestion: questionType={} exerciseId={} contentPresent={}",
                request.questionType(), request.exerciseId(), request.content() != null);
        return ResponseEntity.status(HttpStatus.CREATED).body(questionBankService.createQuestion(request));
    }

    @PutMapping("/{questionId}/versions/{versionId}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_EDIT)")
    public ResponseEntity<QuestionResponse> updateQuestionVersion(
            @PathVariable UUID questionId,
            @PathVariable UUID versionId,
            @Valid @RequestBody UpdateQuestionRequest request) {
        log.info("[DIAGNOSTIC] updateQuestionVersion: questionId={} versionId={} questionType={} contentPresent={}",
                questionId, versionId, request.questionType(), request.content() != null);
        return ResponseEntity.ok(questionBankService.updateQuestionVersion(questionId, versionId, request));
    }

    @PostMapping("/{id}/versions")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_EDIT)")
    public ResponseEntity<QuestionResponse> createNewVersion(@PathVariable UUID id) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(questionBankService.createNewVersion(id));
    }

    @PostMapping("/{questionId}/versions/{versionId}/publish")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_PUBLISH)")
    public ResponseEntity<QuestionResponse> publishVersion(
            @PathVariable UUID questionId,
            @PathVariable UUID versionId) {
        return ResponseEntity.ok(questionBankService.publishVersion(questionId, versionId));
    }

    @PostMapping("/{questionId}/versions/{versionId}/archive")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_PUBLISH)")
    public ResponseEntity<QuestionResponse> archiveVersion(
            @PathVariable UUID questionId,
            @PathVariable UUID versionId) {
        return ResponseEntity.ok(questionBankService.archiveVersion(questionId, versionId));
    }

    @PatchMapping("/{id}/exercise")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_EDIT)")
    public ResponseEntity<QuestionResponse> changeQuestionExercise(
            @PathVariable UUID id,
            @RequestParam Long exerciseId) {
        return ResponseEntity.ok(questionBankService.changeQuestionExercise(id, exerciseId));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_DELETE)")
    public ResponseEntity<Void> deleteQuestion(@PathVariable UUID id) {
        questionBankService.deleteQuestion(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/bulk/publish")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_PUBLISH)")
    public ResponseEntity<BulkOperationResponse> bulkPublish(@Valid @RequestBody BulkOperationRequest request) {
        BulkOperationResponse result = questionBankService.bulkPublish(request.ids());
        return ResponseEntity.ok(result);
    }

    @PostMapping("/bulk/archive")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_PUBLISH)")
    public ResponseEntity<BulkOperationResponse> bulkArchive(@Valid @RequestBody BulkOperationRequest request) {
        BulkOperationResponse result = questionBankService.bulkArchive(request.ids());
        return ResponseEntity.ok(result);
    }

    @PostMapping("/bulk/delete")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_DELETE)")
    public ResponseEntity<BulkOperationResponse> bulkDelete(@Valid @RequestBody BulkOperationRequest request) {
        BulkOperationResponse result = questionBankService.bulkDelete(request.ids());
        return ResponseEntity.ok(result);
    }

    private static Pageable withMaxPageSize(Pageable pageable) {
        if (pageable.getPageSize() > MAX_PAGE_SIZE) {
            return PageRequest.of(pageable.getPageNumber(), MAX_PAGE_SIZE, pageable.getSort());
        }
        return pageable;
    }

    private static <T extends Enum<T>> T parseEnum(String value, Class<T> enumClass) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Enum.valueOf(enumClass, value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new BusinessException("Invalid value for " + enumClass.getSimpleName()
                    + ": '" + value + "'. Allowed values: " + java.util.Arrays.toString(enumClass.getEnumConstants()));
        }
    }
}
