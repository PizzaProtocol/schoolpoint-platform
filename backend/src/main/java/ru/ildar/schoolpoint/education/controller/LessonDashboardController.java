package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.LessonDraftResponse;
import ru.ildar.schoolpoint.education.application.service.LessonService;

@RestController
@RequestMapping("/api/v1/lessons/drafts")
@RequiredArgsConstructor
@Tag(name = "Lesson Drafts", description = "Dashboard API for lesson drafts")
public class LessonDashboardController {

    private final LessonService lessonService;

    @GetMapping
    @Operation(summary = "Get current user's draft lessons",
            description = "Returns paginated list of DRAFT lessons created by the current user, sorted by updatedAt DESC. "
                    + "With unfinishedOnly=true returns only drafts that need work.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public Page<LessonDraftResponse> findDraftLessons(
            @ParameterObject Pageable pageable,
            @RequestParam(defaultValue = "false") boolean unfinishedOnly,
            CurrentUser currentUser
    ) {
        return lessonService.findDraftLessons(currentUser.userId(), pageable, unfinishedOnly);
    }
}
