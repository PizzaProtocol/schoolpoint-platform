package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.ProgramCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramContentReadinessService;
import ru.ildar.schoolpoint.education.application.service.ProgramService;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.List;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Tag(name = "Programs", description = "Program management API")
public class ProgramController {

    private final ProgramService programService;
    private final ProgramContentReadinessService programContentReadinessService;

    @GetMapping
    @Operation(summary = "Search programs", description = "Searches and paginates non-deleted programs by title")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> search(
            @Parameter(description = "Search query") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable,
            CurrentUser currentUser
    ) {
        return programService.search(search, pageable, currentUser.userId());
    }

    @GetMapping("/by-education-system/{educationSystemId}")
    @Operation(summary = "Get programs by education system", description = "Returns non-deleted programs filtered by education system")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> findByEducationSystem(
            @Parameter(description = "Education system identifier") @PathVariable Long educationSystemId,
            @ParameterObject Pageable pageable,
            CurrentUser currentUser
    ) {
        return programService.findByEducationSystem(educationSystemId, pageable, currentUser.userId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get program by ID", description = "Returns a non-deleted program by its identifier")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramResponse findById(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.findById(id, currentUser.userId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create program", description = "Creates a new education program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CREATE)")
    public ProgramResponse create(
            @Valid @RequestBody ProgramCreateRequest request,
            CurrentUser currentUser
    ) {
        return programService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update program", description = "Updates mutable program properties. Archival status is checked.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramResponse update(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody ProgramUpdateRequest request,
            CurrentUser currentUser
    ) {
        return programService.update(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete program", description = "Soft deletes a non-deleted program. Archived programs can be deleted.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DELETE)")
    public void delete(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        programService.delete(id, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish program", description = "Publishes an active program and creates a new published version. Content readiness (grade levels and subjects) is validated.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_ACTIVATE)")
    public ProgramResponse publish(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        programContentReadinessService.ensurePublishable(id);
        return programService.publish(id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive program", description = "Archives an active program after validating business preconditions.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DEACTIVATE)")
    public ProgramResponse archive(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.archive(id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Restore program", description = "Restores an archived or soft-deleted program to active state.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_RESTORE)")
    public ProgramResponse restore(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.restore(id, currentUser.userId());
    }

    @PostMapping("/{id}/draft")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create working draft", description = "Creates a Copy-on-Write draft of a published program (ADR-014). Returns 409 if source is not published.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramResponse createDraft(
            @Parameter(description = "Published program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.createDraft(id, currentUser.userId());
    }

    @GetMapping("/{programId}/subjects/{subjectId}/topics")
    @Operation(summary = "Get topics by program and subject", description = "Returns topics belonging to the specified program context and subject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public List<TopicResponse> getTopicsByProgramAndSubject(
            @Parameter(description = "Program identifier") @PathVariable Long programId,
            @Parameter(description = "Subject identifier") @PathVariable Long subjectId
    ) {
        return programService.getTopicsByProgramAndSubject(programId, subjectId);
    }

}
