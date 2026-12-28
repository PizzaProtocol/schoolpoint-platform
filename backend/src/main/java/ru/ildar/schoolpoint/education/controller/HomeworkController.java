package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemResponse;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.HomeworkResponse;
import ru.ildar.schoolpoint.education.application.dto.HomeworkUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.service.HomeworkService;
import ru.ildar.schoolpoint.education.application.service.LessonAccessGuard;

@RestController
@RequiredArgsConstructor
@Tag(name = "Homework", description = "Homework management API")
public class HomeworkController {

    private final HomeworkService homeworkService;
    private final LessonAccessGuard lessonAccessGuard;

    @GetMapping("/api/v1/lessons/{lessonId}/homework")
    @Operation(summary = "Get homework by lesson", description = "Get homework for a lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_VIEW)")
    public HomeworkResponse getByLesson(@PathVariable Long lessonId, CurrentUser currentUser) {
        lessonAccessGuard.requireLessonReadableByLessonId(lessonId, currentUser.userId());
        return homeworkService.getByLesson(lessonId);
    }

    @PostMapping("/api/v1/lessons/{lessonId}/homework")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create homework", description = "Create homework for a lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_CREATE)")
    public HomeworkResponse create(
            @PathVariable Long lessonId,
            CurrentUser currentUser
    ) {
        return homeworkService.create(lessonId, currentUser.userId());
    }

    @GetMapping("/api/v1/homework/{homeworkId}")
    @Operation(summary = "Get homework by ID", description = "Get homework details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_VIEW)")
    public HomeworkResponse getById(@PathVariable Long homeworkId) {
        return homeworkService.getById(homeworkId);
    }

    @PatchMapping("/api/v1/homework/{homeworkId}")
    @Operation(summary = "Update homework", description = "Update homework metadata")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_EDIT)")
    public HomeworkResponse update(
            @PathVariable Long homeworkId,
            @Valid @RequestBody HomeworkUpdateRequest request,
            CurrentUser currentUser
    ) {
        return homeworkService.update(homeworkId, request, currentUser.userId());
    }

    @DeleteMapping("/api/v1/homework/{homeworkId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete homework", description = "Soft delete homework")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_DELETE)")
    public void delete(
            @PathVariable Long homeworkId,
            CurrentUser currentUser
    ) {
        homeworkService.delete(homeworkId, currentUser.userId());
    }

    @PostMapping("/api/v1/homework/{homeworkId}/archive")
    @Operation(summary = "Archive homework", description = "Archive homework (DRAFT -> ARCHIVED)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_ARCHIVE)")
    public HomeworkResponse archive(
            @PathVariable Long homeworkId,
            CurrentUser currentUser
    ) {
        return homeworkService.archive(homeworkId, currentUser.userId());
    }

    @PostMapping("/api/v1/homework/{homeworkId}/restore")
    @Operation(summary = "Restore homework", description = "Restore archived homework (ARCHIVED -> DRAFT)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_RESTORE)")
    public HomeworkResponse restore(
            @PathVariable Long homeworkId,
            CurrentUser currentUser
    ) {
        return homeworkService.restore(homeworkId, currentUser.userId());
    }

    @PostMapping("/api/v1/homework/{homeworkId}/items")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add item to homework", description = "Add an Exercise or Test to homework")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_EDIT)")
    public HomeworkItemResponse addItem(
            @PathVariable Long homeworkId,
            @Valid @RequestBody HomeworkItemCreateRequest request,
            CurrentUser currentUser
    ) {
        return homeworkService.addItem(homeworkId, request, currentUser.userId());
    }

    @DeleteMapping("/api/v1/homework/{homeworkId}/items/{itemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove item from homework", description = "Remove an item from homework")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_EDIT)")
    public void removeItem(
            @PathVariable Long homeworkId,
            @PathVariable Long itemId,
            CurrentUser currentUser
    ) {
        homeworkService.removeItem(homeworkId, itemId, currentUser.userId());
    }

    @PutMapping("/api/v1/homework/{homeworkId}/items/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reorder homework items", description = "Reorder items within homework")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).HOMEWORK_EDIT)")
    public void reorderItems(
            @PathVariable Long homeworkId,
            @Valid @RequestBody HomeworkItemReorderRequest request,
            CurrentUser currentUser
    ) {
        homeworkService.reorderItems(homeworkId, new ReorderRequest(request.getItems()), currentUser.userId());
    }
}
