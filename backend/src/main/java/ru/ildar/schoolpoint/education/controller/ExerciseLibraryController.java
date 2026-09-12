package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.education.application.dto.ExerciseGradesRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseTagsRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseTopicsRequest;
import ru.ildar.schoolpoint.education.application.service.ExerciseLibraryService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/exercises/{exerciseId}")
@RequiredArgsConstructor
@Tag(name = "Exercise Library", description = "Exercise grades, topics, and tags management")
public class ExerciseLibraryController {

    private final ExerciseLibraryService exerciseLibraryService;

    @GetMapping("/grades")
    @Operation(summary = "Get exercise grade IDs")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<Long> getGrades(@PathVariable Long exerciseId) {
        return exerciseLibraryService.getGradeIds(exerciseId);
    }

    @PutMapping("/grades")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Set exercise grades (replace all)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public void setGrades(@PathVariable Long exerciseId,
                          @Valid @RequestBody ExerciseGradesRequest request) {
        exerciseLibraryService.setGrades(exerciseId, request.gradeIds());
    }

    @GetMapping("/topics")
    @Operation(summary = "Get exercise topic IDs")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<Long> getTopics(@PathVariable Long exerciseId) {
        return exerciseLibraryService.getTopicIds(exerciseId);
    }

    @PutMapping("/topics")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Set exercise topics (replace all)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public void setTopics(@PathVariable Long exerciseId,
                          @Valid @RequestBody ExerciseTopicsRequest request) {
        exerciseLibraryService.setTopics(exerciseId, request.topicIds());
    }

    @GetMapping("/tags")
    @Operation(summary = "Get exercise tag IDs")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public List<UUID> getTags(@PathVariable Long exerciseId) {
        return exerciseLibraryService.getTagIds(exerciseId);
    }

    @PutMapping("/tags")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Set exercise tags (replace all)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public void setTags(@PathVariable Long exerciseId,
                        @Valid @RequestBody ExerciseTagsRequest request) {
        exerciseLibraryService.setTags(exerciseId, request.tagIds());
    }
}
