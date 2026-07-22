package ru.ildar.schoolpoint.subjects.controller;

import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.subjects.dto.CreateSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.PatchSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.SubjectResponse;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectActiveRequest;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectRequest;
import ru.ildar.schoolpoint.subjects.service.SubjectService;

import jakarta.validation.Valid;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

@RestController
@RequestMapping("/api/v1/subjects")
@RequiredArgsConstructor
@Validated
public class SubjectController {

    private final SubjectService subjectService;

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_VIEW)")
    public Page<SubjectResponse> getAll(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) @Positive Long learningAreaId,
            @PageableDefault(size = 20, sort = "name") Pageable pageable
    ) {
        if (learningAreaId != null) {
            return subjectService.searchByLearningArea(learningAreaId, pageable);
        }
        return subjectService.search(search, pageable);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_VIEW)")
    public SubjectResponse getById(@PathVariable @Positive Long id) {
        return subjectService.getById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_MANAGE)")
    public SubjectResponse create(
            @RequestBody(required = true) @Valid CreateSubjectRequest request,
            CurrentUser currentUser
    ) {
        return subjectService.create(request, currentUser);
    }

     @PutMapping("/{id}")
     @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_MANAGE)")
     public SubjectResponse update(
             @PathVariable @Positive Long id,
             @RequestBody(required = true) @Valid UpdateSubjectRequest request,
             CurrentUser currentUser
     ) {
         return subjectService.update(id, request, currentUser);
     }

     @PatchMapping("/{id}")
     @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_MANAGE)")
     public SubjectResponse partialUpdate(
             @PathVariable @Positive Long id,
             @RequestBody @Valid PatchSubjectRequest request,
             CurrentUser currentUser
     ) {
         return subjectService.partialUpdate(id, request, currentUser);
     }

     @PatchMapping("/{id}/active")
     @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_MANAGE)")
     public SubjectResponse changeActive(
             @PathVariable @Positive Long id,
             @RequestBody @Valid UpdateSubjectActiveRequest request,
             CurrentUser currentUser
     ) {
         return subjectService.changeActive(id, request, currentUser);
     }

     @DeleteMapping("/{id}")
       @ResponseStatus(HttpStatus.NO_CONTENT)
       @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_MANAGE)")
      public void delete(@PathVariable @Positive Long id, CurrentUser currentUser) {
          subjectService.delete(id, currentUser);
      }
}