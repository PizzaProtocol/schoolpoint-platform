package ru.ildar.schoolpoint.assessment.controller;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.assessment.application.dto.QuizListItemResponse;
import ru.ildar.schoolpoint.assessment.application.service.QuizBuilderService;
import ru.ildar.schoolpoint.assessment.domain.QuizStatus;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.Locale;

@RestController
@RequestMapping("/api/v1/quizzes")
@RequiredArgsConstructor
public class QuizController {

    private static final Logger log = LoggerFactory.getLogger(QuizController.class);

    private static final int MAX_PAGE_SIZE = 100;

    private final QuizBuilderService quizBuilderService;

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUIZ_VIEW)")
    public ResponseEntity<Page<QuizListItemResponse>> listQuizzes(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        log.info("[DIAGNOSTIC] listQuizzes called - page={}, size={}", pageable.getPageNumber(), pageable.getPageSize());
        Pageable limited = withMaxPageSize(pageable);
        QuizStatus quizStatus = parseEnum(status, QuizStatus.class);
        return ResponseEntity.ok(quizBuilderService.listQuizzes(quizStatus, search, limited));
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
