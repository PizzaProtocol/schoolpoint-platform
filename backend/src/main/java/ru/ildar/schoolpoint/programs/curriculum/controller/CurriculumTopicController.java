package ru.ildar.schoolpoint.programs.curriculum.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicOrderItem;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicPatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicResponse;
import ru.ildar.schoolpoint.programs.curriculum.service.CurriculumTopicService;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Validated
public class CurriculumTopicController {

    private final CurriculumTopicService topicService;

    @GetMapping("/api/v1/curriculum-topics/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public CurriculumTopicResponse getById(@PathVariable @Positive Long id) {
        return topicService.findById(id);
    }

    @GetMapping("/api/v1/curriculum-grade-subjects/{parentId}/topics")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public List<CurriculumTopicResponse> getTopicsByParent(
            @PathVariable @Positive Long parentId
    ) {
        return topicService.findByCurriculumGradeSubjectId(parentId);
    }

    @PostMapping("/api/v1/curriculum-grade-subjects/{parentId}/topics")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_CREATE)")
    public CurriculumTopicResponse create(
            @PathVariable @Positive Long parentId,
            @RequestBody @Valid CurriculumTopicRequest request,
            CurrentUser currentUser
    ) {
        return topicService.create(parentId, request, currentUser);
    }

    @PatchMapping("/api/v1/curriculum-grade-subjects/{parentId}/topics/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumTopicResponse patch(
            @PathVariable @Positive Long parentId,
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumTopicPatchRequest request,
            CurrentUser currentUser
    ) {
        return topicService.patch(parentId, id, request, currentUser);
    }

    @PutMapping("/api/v1/curriculum-grade-subjects/{parentId}/topics/reorder")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public List<CurriculumTopicResponse> reorder(
            @PathVariable @Positive Long parentId,
            @RequestBody List<@Valid CurriculumTopicOrderItem> items,
            CurrentUser currentUser
    ) {
        return topicService.reorder(parentId, items, currentUser);
    }

    @PostMapping("/api/v1/curriculum-grade-subjects/{parentId}/topics/{id}/activate")
    @ResponseStatus(HttpStatus.OK)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumTopicResponse activate(
            @PathVariable @Positive Long parentId,
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return topicService.activate(parentId, id, currentUser);
    }

    @PostMapping("/api/v1/curriculum-grade-subjects/{parentId}/topics/{id}/deactivate")
    @ResponseStatus(HttpStatus.OK)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumTopicResponse deactivate(
            @PathVariable @Positive Long parentId,
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return topicService.deactivate(parentId, id, currentUser);
    }
}
