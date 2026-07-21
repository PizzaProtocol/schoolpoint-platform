package ru.ildar.schoolpoint.programs.curriculum.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalFilter;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalRejectRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalResponse;
import ru.ildar.schoolpoint.programs.curriculum.service.CurriculumTopicProposalService;

import java.util.List;

@Tag(name = "Curriculum Topic Proposals")
@RestController
@RequestMapping("/api/v1/curriculum-topic-proposals")
@RequiredArgsConstructor
@Validated
public class CurriculumTopicProposalController {

    private final CurriculumTopicProposalService proposalService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_CREATE)")
    public CurriculumTopicProposalResponse create(
            @RequestBody @Valid CurriculumTopicProposalRequest request,
            CurrentUser currentUser
    ) {
        return proposalService.create(request, currentUser);
    }

    @GetMapping("/my")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_CREATE)")
    public List<CurriculumTopicProposalResponse> getMy(
            CurrentUser currentUser
    ) {
        return proposalService.findMy(currentUser);
    }

    @Operation(summary = "Get all topic proposals",
               description = "Returns paginated proposals. Moderator access.")
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_MODERATE)")
    public Page<CurriculumTopicProposalResponse> getAll(
            @ModelAttribute CurriculumTopicProposalFilter filter,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return proposalService.findAll(filter, pageable);
    }

    @Operation(summary = "Get topic proposal by ID")
    @GetMapping("/{id}")
    public CurriculumTopicProposalResponse getById(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return proposalService.findById(id, currentUser);
    }

    @Operation(summary = "Start review of a topic proposal",
               description = "Changes status to IN_REVIEW. Moderator access.")
    @PostMapping("/{id}/start-review")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_MODERATE)")
    public CurriculumTopicProposalResponse startReview(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return proposalService.startReview(id, currentUser);
    }

    @Operation(summary = "Approve a topic proposal",
               description = "Approves the proposal and creates the topic. Moderator access.")
    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_MODERATE)")
    public CurriculumTopicProposalResponse approve(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return proposalService.approve(id, currentUser);
    }

    @Operation(summary = "Reject a topic proposal",
               description = "Rejects with a reason. Moderator access.")
    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_MODERATE)")
    public CurriculumTopicProposalResponse reject(
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumTopicProposalRejectRequest request,
            CurrentUser currentUser
    ) {
        return proposalService.reject(id, request, currentUser);
    }
}
