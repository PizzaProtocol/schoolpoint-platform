package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.LessonCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.LessonService;

@RestController
@RequestMapping("/api/v1/lessons")
@RequiredArgsConstructor
@Tag(name = "Lessons", description = "Lesson management API")
public class LessonController {

    private final LessonService lessonService;

    @GetMapping
    @Operation(summary = "Search lessons", description = "Search and paginate lessons")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public Page<LessonResponse> search(
            @Parameter(description = "Search query") @RequestParam(required = false) String search,
            Pageable pageable
    ) {
        return lessonService.search(search, pageable);
    }

    @GetMapping("/by-topic/{topicId}")
    @Operation(summary = "Get lessons by topic", description = "Get lessons filtered by topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public Page<LessonResponse> findByTopic(
            @PathVariable Long topicId,
            Pageable pageable
    ) {
        return lessonService.findByTopic(topicId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get lesson by ID", description = "Get lesson details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_VIEW)")
    public LessonResponse findById(@PathVariable Long id) {
        return lessonService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create lesson", description = "Create a new lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_CREATE)")
    public LessonResponse create(
            @Valid @RequestBody LessonCreateRequest request,
            CurrentUser currentUser
    ) {
        return lessonService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update lesson", description = "Update an existing lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public LessonResponse update(
            @PathVariable Long id,
            @Valid @RequestBody LessonUpdateRequest request,
            CurrentUser currentUser
    ) {
        return lessonService.update(id, request, currentUser.userId());
    }

    @PostMapping("/{id}/move")
    @Operation(summary = "Move lesson to another topic", description = "Move lesson to a different topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_EDIT)")
    public LessonResponse moveToTopic(
            @PathVariable Long id,
            @RequestParam Long newTopicId,
            CurrentUser currentUser
    ) {
        return lessonService.moveToTopic(id, newTopicId, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete lesson", description = "Soft delete a lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LESSON_DELETE)")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        lessonService.delete(id, currentUser.userId());
    }
}
